const express = require('express');
const crypto = require('crypto');
const router = express.Router();
const auth = require('../middleware/authMiddleware');
const Student = require('../models/Student');
const HeadlineSession = require('../models/HeadlineSession');
const { deriveBand } = require('../utils/studentBand');
const { assertLevelUnlocked } = require('../utils/levelProgress');
const { loadLevelData } = require('../utils/levelData');
const games = require('../config/games');

const DECKS = {
  explorer: require('../data/headline2050/explorer.json'),
  achiever: require('../data/headline2050/achiever.json'),
  innovator: require('../data/headline2050/innovator.json'),
};

const METER_KEYS = ['carbon', 'livelihoods', 'water', 'trust'];
const RUN_LENGTH = 25;
const START_YEAR = 2025;

function localize(obj) {
  const en = obj?.en || '';
  return {
    en,
    te: obj?.te || en,
    hi: obj?.hi || en,
  };
}

function hashString(str) {
  let hash = 2166136261;
  for (let i = 0; i < str.length; i += 1) {
    hash ^= str.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function seededShuffle(items, seedStr) {
  const arr = [...items];
  let seed = hashString(seedStr) || 1;
  for (let i = arr.length - 1; i > 0; i -= 1) {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    const j = seed % (i + 1);
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function sanitizeCard(card) {
  return {
    id: card.id,
    scale: card.scale,
    icon: card.icon || '🌍',
    text: localize(card.text),
    choices: (card.choices || []).map((c) => ({
      id: c.id,
      label: localize(c.label),
    })),
  };
}

function clampMeter(val) {
  return Math.max(0, Math.min(100, val));
}

function sumNegativeEffects(effects = {}) {
  let neg = 0;
  for (const key of METER_KEYS) {
    const val = Number(effects[key]) || 0;
    if (val < 0) neg += Math.abs(val);
  }
  return neg;
}

function buildReflectionQuestion(history, deck, seed) {
  // Score each historical choice by delayed negative effects + immediate trade-off negatives
  const ranked = history.map((entry, idx) => {
    const immediateNeg = sumNegativeEffects(entry.effects);
    const delayedNeg = entry.delayedNegativeTotal || 0;
    const consequenceScore = delayedNeg * 1.5 + immediateNeg;
    return {
      idx,
      optionId: `${entry.cardId}::${entry.choiceId}`,
      label: entry.choiceLabel,
      year: entry.year,
      consequenceScore,
    };
  });

  ranked.sort((a, b) => b.consequenceScore - a.consequenceScore);
  const correct = ranked[0];

  const distractors = [];
  const usedIds = new Set([correct.optionId]);

  // Prefer other real choices from the run history, lowest consequence first
  const otherHistory = ranked.slice(1).reverse();
  for (const item of otherHistory) {
    if (distractors.length >= 3) break;
    if (!usedIds.has(item.optionId)) {
      usedIds.add(item.optionId);
      distractors.push({
        id: item.optionId,
        label: item.label,
        year: item.year,
      });
    }
  }

  // Fallback if run collapsed on card 1-2
  if (distractors.length < 2) {
    for (const card of deck) {
      if (distractors.length >= 2) break;
      for (const ch of card.choices || []) {
        const optId = `${card.id}::${ch.id}`;
        if (!usedIds.has(optId)) {
          usedIds.add(optId);
          distractors.push({ id: optId, label: localize(ch.label), year: null });
          break;
        }
      }
    }
  }

  const options = seededShuffle(
    [{ id: correct.optionId, label: correct.label, year: correct.year }, ...distractors],
    `${seed}:reflect`
  );

  return {
    prompt: {
      en: 'Which of your choices caused the biggest unintended consequence or trade-off?',
      te: 'మీ నిర్ణయాలలో ఏది అత్యంత పెద్ద అనుకోని పరిణామాన్ని లేదా రాజీని కలిగించింది?',
      hi: 'आपके किस फैसले से सबसे बड़ा अनपेक्षित परिणाम या नुकसान हुआ?',
    },
    options,
    correctOptionId: correct.optionId,
  };
}

// @route   POST /api/headline2050/start
// @desc    Start a Headline 2050 session for the student's band without leaking effects or insights
// @access  Private (Student only)
router.post('/start', auth, async (req, res) => {
  try {
    if (!req.user || req.user.role !== 'student') {
      return res.status(403).json({ error: 'Only students can play Headline 2050.' });
    }

    const student = await Student.findById(req.user.id);
    if (!student) {
      return res.status(404).json({ error: 'Student not found.' });
    }

    const band = student.band || deriveBand(student.educationType, student.grade) || 'explorer';
    let level = 1;
    try {
      const check = await assertLevelUnlocked(student._id, 'headline-2050', band, req.body?.level);
      level = check.level;
    } catch (lvlErr) {
      return res.status(lvlErr.statusCode || 400).json({ error: lvlErr.message });
    }
    const levelConfig = games.getLevelConfig('headline-2050', band, level);
    const levelData = loadLevelData('headline-2050', band, level);
    const levelParams = levelData?.params || levelConfig?.params || {};
    const deck = DECKS[band];
    if (!Array.isArray(deck) || deck.length === 0) {
      return res.status(500).json({ error: 'No deck available for this band.' });
    }

    const deckById = new Map(deck.map((c) => [c.id, c]));
    let levelPool = Array.isArray(levelData?.cardIds)
      ? levelData.cardIds.map((id) => deckById.get(id)).filter(Boolean)
      : deck;
    if (levelPool.length === 0) levelPool = deck;

    const cardCount = Math.min(levelParams.cardCount || RUN_LENGTH, levelPool.length);
    const seed =
      typeof req.body?.seed === 'string' && req.body.seed.trim()
        ? req.body.seed.trim()
        : crypto.randomUUID();
    const chosenCards = seededShuffle(levelPool, seed).slice(0, cardCount);

    const session = await HeadlineSession.create({
      student: student._id,
      band,
      level,
      seed,
      cardIds: chosenCards.map((c) => c.id),
      currentIndex: 0,
      meters: { carbon: 50, livelihoods: 50, water: 50, trust: 50 },
    });

    return res.status(201).json({
      sessionId: session._id,
      band,
      level,
      levelConfig,
      ruleHint: levelData?.ruleHint || null,
      healthyRange: {
        min: levelParams.healthyMin ?? 35,
        max: levelParams.healthyMax ?? 75,
      },
      startYear: START_YEAR,
      totalCards: chosenCards.length,
      meters: session.meters,
      cards: chosenCards.map(sanitizeCard),
    });
  } catch (err) {
    console.error('Error in POST /api/headline2050/start:', err);
    return res.status(500).json({ error: 'Server error starting Headline 2050.' });
  }
});

// @route   POST /api/headline2050/choose
// @desc    Apply choice effects & due delayed effects server-side for the current card
// @access  Private (Student only)
router.post('/choose', auth, async (req, res) => {
  try {
    if (!req.user || req.user.role !== 'student') {
      return res.status(403).json({ error: 'Only students can submit Headline 2050 choices.' });
    }

    const { sessionId, cardId, choiceId } = req.body || {};
    if (!sessionId || !cardId || !choiceId) {
      return res.status(400).json({ error: 'sessionId, cardId, and choiceId are required.' });
    }

    const session = await HeadlineSession.findOne({ _id: sessionId, student: req.user.id });
    if (!session) {
      return res.status(404).json({ error: 'Headline 2050 session not found.' });
    }
    if (session.finished || session.collapsed || session.reflectionQuestion) {
      return res.status(400).json({ error: 'This run has already reached the reflection or end stage.' });
    }

    const expectedCardId = session.cardIds[session.currentIndex];
    if (expectedCardId !== cardId) {
      return res.status(400).json({ error: 'Out-of-order card submission.' });
    }

    const deck = DECKS[session.band] || [];
    const card = deck.find((c) => c.id === cardId);
    if (!card) {
      return res.status(404).json({ error: 'Card not found in deck.' });
    }

    const choice = (card.choices || []).find((c) => c.id === choiceId);
    if (!choice) {
      return res.status(400).json({ error: 'Invalid choiceId for this card.' });
    }

    const prevMeters = { ...session.meters.toObject() };
    const workingMeters = { ...prevMeters };

    // 1. Apply immediate choice effects
    for (const key of METER_KEYS) {
      workingMeters[key] += Number(choice.effects?.[key]) || 0;
    }

    // 2. Apply due delayed effects scheduled for this card index
    const triggeredEvents = [];
    const remainingDelayed = [];
    for (const delayed of session.pendingDelayed || []) {
      if (delayed.triggerAtIndex === session.currentIndex) {
        for (const key of METER_KEYS) {
          workingMeters[key] += Number(delayed.effects?.[key]) || 0;
        }
        triggeredEvents.push({
          sourceCardId: delayed.sourceCardId,
          sourceChoiceLabel: delayed.sourceChoiceLabel,
          effects: delayed.effects,
        });
      } else {
        remainingDelayed.push(delayed);
      }
    }

    // 3. Schedule any new delayed effects from this choice
    const lvlData = loadLevelData('headline-2050', session.band, session.level || 1);
    const delayedBoost = Number(lvlData?.params?.delayedBoost) || 0;
    let scheduledDelayedNeg = 0;
    for (const d of choice.delayed || []) {
      const offset = (Number(d.afterCards) || 2) + delayedBoost;
      scheduledDelayedNeg += sumNegativeEffects(d.effects);
      remainingDelayed.push({
        triggerAtIndex: session.currentIndex + offset,
        sourceCardId: card.id,
        sourceChoiceId: choice.id,
        sourceChoiceLabel: localize(choice.label),
        effects: d.effects || {},
      });
    }
    session.pendingDelayed = remainingDelayed;

    // 4. Clamp meters to 0..100 and compute deltas
    const deltas = {};
    for (const key of METER_KEYS) {
      workingMeters[key] = clampMeter(workingMeters[key]);
      deltas[key] = workingMeters[key] - prevMeters[key];
    }
    session.meters = workingMeters;

    // Track flags if any
    if (Array.isArray(card.sets)) {
      const mergedFlags = new Set([...(session.flags || []), ...card.sets]);
      session.flags = [...mergedFlags];
    }

    // Multisolving check: improved >= 2 meters in choice.effects and no meter dropped below 25
    const improvedCount = METER_KEYS.filter((k) => (Number(choice.effects?.[k]) || 0) > 0).length;
    const allAbove25 = METER_KEYS.every((k) => workingMeters[k] >= 25);
    const isMultisolve = improvedCount >= 2 && allAbove25;

    const year = START_YEAR + session.currentIndex;
    session.history.push({
      stepIndex: session.currentIndex,
      year,
      cardId: card.id,
      cardText: localize(card.text),
      choiceId: choice.id,
      choiceLabel: localize(choice.label),
      effects: choice.effects,
      insight: localize(choice.insight),
      metersAfter: { ...workingMeters },
      isMultisolve,
      delayedNegativeTotal: scheduledDelayedNeg,
      triggeredEvents,
    });

    // 5. Check collapse (any meter hits 0 or 100)
    for (const key of METER_KEYS) {
      if (workingMeters[key] <= 0 || workingMeters[key] >= 100) {
        session.collapsed = true;
        session.collapsedMeter = key;
        session.collapseType = workingMeters[key] <= 0 ? 'depleted' : 'backlash';
        break;
      }
    }

    const reachedEnd = session.currentIndex >= session.cardIds.length - 1;
    if (!session.collapsed && !reachedEnd) {
      session.currentIndex += 1;
    } else {
      session.reflectionQuestion = buildReflectionQuestion(session.history, deck, session.seed);
    }

    await session.save();

    return res.status(200).json({
      meters: session.meters,
      deltas,
      appliedEffects: choice.effects,
      insight: localize(choice.insight),
      triggeredEvents,
      collapsed: session.collapsed,
      collapsedMeter: session.collapsedMeter,
      collapseType: session.collapseType,
      readyForReflection: Boolean(session.reflectionQuestion),
      reflectionQuestion: session.reflectionQuestion
        ? {
            prompt: session.reflectionQuestion.prompt,
            options: session.reflectionQuestion.options,
          }
        : null,
      currentIndex: session.currentIndex,
    });
  } catch (err) {
    console.error('Error in POST /api/headline2050/choose:', err);
    return res.status(500).json({ error: 'Server error processing Headline 2050 choice.' });
  }
});

// @route   POST /api/headline2050/reflect
// @desc    Grade the reflection question at the end of a Headline 2050 run
// @access  Private (Student only)
router.post('/reflect', auth, async (req, res) => {
  try {
    if (!req.user || req.user.role !== 'student') {
      return res.status(403).json({ error: 'Only students can reflect on Headline 2050.' });
    }

    const { sessionId, optionId } = req.body || {};
    if (!sessionId || !optionId) {
      return res.status(400).json({ error: 'sessionId and optionId are required.' });
    }

    const session = await HeadlineSession.findOne({ _id: sessionId, student: req.user.id });
    if (!session) {
      return res.status(404).json({ error: 'Headline 2050 session not found.' });
    }
    if (!session.reflectionQuestion) {
      return res.status(400).json({ error: 'Run is not ready for reflection yet.' });
    }
    if (session.reflectionSelectedId !== null) {
      return res.status(409).json({ error: 'Reflection already submitted for this session.' });
    }

    const validOption = (session.reflectionQuestion.options || []).some((o) => o.id === optionId);
    if (!validOption) {
      return res.status(400).json({ error: 'Invalid reflection optionId.' });
    }

    const isCorrect = optionId === session.reflectionQuestion.correctOptionId;
    session.reflectionSelectedId = optionId;
    session.reflectionCorrect = isCorrect;
    session.finished = true;
    session.completedAt = new Date();

    await session.save();

    return res.status(200).json({
      correct: isCorrect,
      correctOptionId: session.reflectionQuestion.correctOptionId,
      meters: session.meters,
      collapsed: session.collapsed,
      collapsedMeter: session.collapsedMeter,
      collapseType: session.collapseType,
      history: session.history,
    });
  } catch (err) {
    console.error('Error in POST /api/headline2050/reflect:', err);
    return res.status(500).json({ error: 'Server error processing reflection.' });
  }
});

module.exports = router;
