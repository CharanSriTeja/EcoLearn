const express = require('express');
const router = express.Router();
const auth = require('../middleware/authMiddleware');
const Student = require('../models/Student');
const MatchSession = require('../models/MatchSession');
const packs = require('../data/ecoMatch/packs.json');
const { deriveBand } = require('../utils/studentBand');
const { assertLevelUnlocked } = require('../utils/levelProgress');
const { loadLevelData } = require('../utils/levelData');
const games = require('../config/games');

const packsById = new Map(packs.map((p) => [p.id, p]));
const allPairsById = new Map(packs.flatMap((p) => p.pairs).map((pair) => [pair.id, pair]));

function localize(obj) {
  const en = obj?.en || '';
  return {
    en,
    te: obj?.te || en,
    hi: obj?.hi || en,
  };
}

function shuffle(items) {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

// @route   GET /api/eco-match/packs
// @desc    List available content packs for Eco Match (no pair answers leaked)
// @access  Private (Student only)
router.get('/packs', auth, (req, res) => {
  if (!req.user || req.user.role !== 'student') {
    return res.status(403).json({ error: 'Only students can access Eco Match.' });
  }
  return res.json({
    packs: packs.map((p) => ({
      id: p.id,
      title: localize(p.title),
      description: localize(p.description),
      topic: p.topic,
      pairCount: p.pairs.length,
    })),
  });
});

// @route   POST /api/eco-match/start
// @desc    Create a server-tracked Eco Match session with opaque left/right item IDs
// @access  Private (Student only, explorer band)
router.post('/start', auth, async (req, res) => {
  try {
    if (!req.user || req.user.role !== 'student') {
      return res.status(403).json({ error: 'Only students can play Eco Match.' });
    }

    const student = await Student.findById(req.user.id);
    if (!student) {
      return res.status(404).json({ error: 'Student not found.' });
    }

    const band = student.band || deriveBand(student.educationType, student.grade) || 'explorer';
    if (band !== 'explorer') {
      return res.status(403).json({
        error: `Eco Match is only available for the explorer band (current: ${band}).`,
      });
    }

    let level = 1;
    try {
      const check = await assertLevelUnlocked(student._id, 'eco-match', band, req.body?.level);
      level = check.level;
    } catch (lvlErr) {
      return res.status(lvlErr.statusCode || 400).json({ error: lvlErr.message });
    }
    const levelConfig = games.getLevelConfig('eco-match', band, level);
    const levelData = loadLevelData('eco-match', band, level);
    const allowPackSelect = levelData?.params?.allowPackSelect !== false && level === 1;

    const requestedPackId = typeof req.body?.packId === 'string' ? req.body.packId.trim() : '';
    let pack = null;
    let selectedPairs = [];
    let distractorPairs = [];

    if (allowPackSelect) {
      pack = requestedPackId ? packsById.get(requestedPackId) : packs[0];
      if (!pack) {
        return res.status(404).json({ error: 'Unknown Eco Match pack.' });
      }
      selectedPairs = pack.pairs.slice(0, levelData?.params?.pairLimit || pack.pairs.length);
    } else {
      selectedPairs = (levelData?.pairIds || [])
        .map((id) => allPairsById.get(id))
        .filter(Boolean);
      distractorPairs = (levelData?.distractorPairIds || [])
        .map((id) => allPairsById.get(id))
        .filter(Boolean);
      if (selectedPairs.length === 0) {
        selectedPairs = packs[0].pairs;
      }
      pack = {
        id: `level-${level}`,
        title: levelData?.title || { en: levelConfig?.title || `Level ${level}` },
        description: levelData?.ruleHint || { en: levelConfig?.summary || '' },
        topic: 'biodiversity',
        pairs: selectedPairs,
      };
    }

    const shuffledLeft = shuffle(selectedPairs);
    const shuffledRight = shuffle([...selectedPairs, ...distractorPairs]);
    const leftMap = {};
    const rightMap = {};

    const leftItems = shuffledLeft.map((pair, idx) => {
      const itemId = `L-${idx}`;
      leftMap[itemId] = pair.id;
      return {
        itemId,
        icon: pair.icon || '🌿',
        label: localize(pair.left),
      };
    });

    const rightItems = shuffledRight.map((pair, idx) => {
      const itemId = `R-${idx}`;
      rightMap[itemId] = pair.id;
      return {
        itemId,
        label: localize(pair.right),
      };
    });

    const session = await MatchSession.create({
      student: student._id,
      band,
      level,
      packId: pack.id,
      topic: pack.topic,
      totalPairs: selectedPairs.length,
      leftMap,
      rightMap,
    });

    return res.status(201).json({
      sessionId: session._id,
      level,
      levelConfig,
      ruleHint: levelData?.ruleHint || null,
      allowPackSelect,
      distractorCount: distractorPairs.length,
      pack: {
        id: pack.id,
        title: localize(pack.title),
        description: localize(pack.description),
        topic: pack.topic,
      },
      totalPairs: selectedPairs.length,
      leftItems,
      rightItems,
    });
  } catch (err) {
    console.error('Error in POST /api/eco-match/start:', err);
    return res.status(500).json({ error: 'Server error starting Eco Match.' });
  }
});

// @route   POST /api/eco-match/attempt
// @desc    Validate a pair attempt server-side and record attempt efficiency
// @access  Private (Student only)
router.post('/attempt', auth, async (req, res) => {
  try {
    if (!req.user || req.user.role !== 'student') {
      return res.status(403).json({ error: 'Only students can submit match attempts.' });
    }

    const { sessionId, leftItemId, rightItemId } = req.body || {};
    if (!sessionId || !leftItemId || !rightItemId) {
      return res.status(400).json({ error: 'sessionId, leftItemId, and rightItemId are required.' });
    }

    const session = await MatchSession.findOne({ _id: sessionId, student: req.user.id });
    if (!session) {
      return res.status(404).json({ error: 'Eco Match session not found.' });
    }
    if (session.completed) {
      return res.status(400).json({ error: 'Eco Match session is already completed.' });
    }

    const leftPairId = session.leftMap.get(String(leftItemId));
    const rightPairId = session.rightMap.get(String(rightItemId));
    if (!leftPairId || !rightPairId) {
      return res.status(400).json({ error: 'Invalid item reference for this session.' });
    }

    if (session.matchedPairIds.includes(leftPairId) || session.matchedPairIds.includes(rightPairId)) {
      return res.status(409).json({ error: 'One or both items are already matched.' });
    }

    session.attempts += 1;
    const isMatch = leftPairId === rightPairId;
    const matchedPair = allPairsById.get(leftPairId);
    const chosenRightPair = allPairsById.get(rightPairId);

    if (isMatch) {
      session.matchedPairIds.push(leftPairId);
      if (session.matchedPairIds.length >= session.totalPairs) {
        session.completed = true;
      }
    }

    await session.save();

    return res.status(200).json({
      matched: isMatch,
      attempts: session.attempts,
      matchedCount: session.matchedPairIds.length,
      totalPairs: session.totalPairs,
      completed: session.completed,
      leftItemId,
      rightItemId,
      explanation: isMatch ? localize(matchedPair?.explanation) : null,
      mismatchNote: !isMatch
        ? {
            en: `"${matchedPair?.left?.en}" does not pair with "${chosenRightPair?.right?.en}". Try another match.`,
            te: `"${matchedPair?.left?.te || matchedPair?.left?.en}" మరియు "${chosenRightPair?.right?.te || chosenRightPair?.right?.en}" సరిపోలవు.`,
            hi: `"${matchedPair?.left?.hi || matchedPair?.left?.en}" और "${chosenRightPair?.right?.hi || chosenRightPair?.right?.en}" का मेल नहीं है।`,
          }
        : null,
    });
  } catch (err) {
    console.error('Error in POST /api/eco-match/attempt:', err);
    return res.status(500).json({ error: 'Server error checking Eco Match pair.' });
  }
});

module.exports = router;
