const express = require('express');
const router = express.Router();
const auth = require('../middleware/authMiddleware');
const GameSession = require('../models/GameSession');
const cases = require('../data/riverForensic/cases.json');
const { localize, resolveStartContext } = require('../utils/sessionHelpers');
const { loadLevelData } = require('../utils/levelData');

const PARAMS = [
  { id: 'ph', label: 'pH', unit: '' },
  { id: 'do', label: 'Dissolved Oxygen (DO)', unit: 'mg/L' },
  { id: 'bod', label: 'BOD (Organic Load)', unit: 'mg/L' },
  { id: 'nitrates', label: 'Nitrates', unit: 'mg/L' },
  { id: 'metals', label: 'Heavy Metals', unit: 'mg/L' },
];

const MECHANISMS = [
  {
    id: 'bod-deoxygenation',
    label: {
      en: 'High organic load (BOD) caused bacterial oxygen depletion downstream',
      te: 'సేంద్రీయ వ్యర్థాలు (BOD) బ్యాక్టీరియా ద్వారా కరిగిన ఆక్సిజన్‌ను తగ్గించాయి',
      hi: 'उच्च जैविक भार (BOD) के कारण बैक्टीरिया ने घुलित ऑक्सीजन खत्म कर दी',
    },
  },
  {
    id: 'acid-heavy-metal-toxicity',
    label: {
      en: 'Acidic effluent mobilized toxic heavy metals harming fish gills',
      te: 'ఆమ్ల వ్యర్థాలు విషపూరిత భారలోహాలను పెంచి చేపలకు హాని చేశాయి',
      hi: 'अम्लीय अपशिष्ट ने विषैली भारी धातुओं को सक्रिय कर मछलियों को नुकसान पहुंचाया',
    },
  },
  {
    id: 'eutrophication-night-crash',
    label: {
      en: 'Excess nitrates fueled algal blooms that crashed oxygen overnight',
      te: 'నైట్రేట్లు ఆల్గల్ బ్లూమ్‌కు కారణమై రాత్రిపూట ఆక్సిజన్‌ను తగ్గించాయి',
      hi: 'अधिक नाइट्रेट्स से शैवाल प्रस्फुटन हुआ और रात में ऑक्सीजन गिर गई',
    },
  },
];

function evaluateParamAlert(param, value) {
  if (param === 'ph') return value < 6.0 || value > 8.5;
  if (param === 'do') return value < 4.5;
  if (param === 'bod') return value > 8.0;
  if (param === 'nitrates') return value > 10.0;
  if (param === 'metals') return value > 0.2;
  return false;
}

router.post('/start', auth, async (req, res) => {
  try {
    const ctx = await resolveStartContext(req, res, 'river-forensic');
    if (!ctx) return;

    const levelData = loadLevelData('river-forensic', ctx.band, ctx.level);
    const params = levelData?.params || ctx.levelConfig?.params || {};
    const candidateCases = Array.isArray(params.caseIds)
      ? params.caseIds.map((id) => cases.find((c) => c.id === id)).filter(Boolean)
      : cases;
    const pool = candidateCases.length > 0 ? candidateCases : cases;
    const chosen = pool[Math.floor(Math.random() * pool.length)];

    const maxBudget = params.maxBudget || chosen.maxBudget?.[ctx.band] || 4;
    const dilutionFactor =
      ctx.band === 'innovator' || params.forceDilution
        ? Math.random() < 0.5
          ? 'dry-summer (low flow)'
          : 'post-monsoon (higher flow)'
        : null;

    const guiltySuspect = chosen.suspects.find((s) => s.id === chosen.guiltySourceId);
    const others = chosen.suspects.filter((s) => s.id !== chosen.guiltySourceId);
    const suspectLimit = Math.max(2, params.suspectLimit || chosen.suspects.length);
    const shownSuspects = guiltySuspect
      ? [guiltySuspect, ...others].slice(0, suspectLimit)
      : chosen.suspects.slice(0, suspectLimit);

    const session = await GameSession.create({
      student: ctx.student._id,
      gameId: 'river-forensic',
      band: ctx.band,
      topic: 'water',
      state: {
        level: ctx.level,
        caseId: chosen.id,
        maxBudget,
        budgetRemaining: maxBudget,
        testsUsed: [],
        wrongIndictments: 0,
        solved: false,
        locked: false,
        dilutionFactor,
      },
    });

    return res.status(201).json({
      sessionId: session._id,
      band: ctx.band,
      level: ctx.level,
      levelConfig: ctx.levelConfig,
      ruleHint: levelData?.ruleHint || null,
      riverName: localize(chosen.riverName),
      budget: maxBudget,
      dilutionNote: dilutionFactor,
      nodes: chosen.nodes.map((n) => ({
        id: n.id,
        label: n.label,
        order: n.order,
        hasFishKill: Boolean(n.hasFishKill),
      })),
      suspects: shownSuspects.map((s) => ({
        id: s.id,
        name: localize(s.name),
        nodeId: s.nodeId,
      })),
      parameters: PARAMS,
      mechanisms: MECHANISMS.map((m) => ({ id: m.id, label: localize(m.label) })),
    });
  } catch (err) {
    console.error('Error in POST /api/river-forensic/start:', err);
    return res.status(500).json({ error: 'Server error starting River Forensic.' });
  }
});

router.post('/test', auth, async (req, res) => {
  try {
    if (!req.user || req.user.role !== 'student') {
      return res.status(403).json({ error: 'Only students can run diagnostics.' });
    }
    const { sessionId, nodeId, param } = req.body || {};
    if (!sessionId || !nodeId || !param) {
      return res.status(400).json({ error: 'sessionId, nodeId, and param are required.' });
    }
    if (!PARAMS.some((p) => p.id === param)) {
      return res.status(400).json({ error: 'Invalid test parameter.' });
    }

    const session = await GameSession.findOne({ _id: sessionId, student: req.user.id, gameId: 'river-forensic' });
    if (!session) return res.status(404).json({ error: 'Session not found.' });
    if (session.completed) return res.status(400).json({ error: 'Case is already closed.' });

    const caseData = cases.find((c) => c.id === session.state.caseId);
    const node = caseData?.nodes.find((n) => n.id === nodeId);
    if (!caseData || !node) return res.status(404).json({ error: 'River node not found.' });

    const existing = session.state.testsUsed.find((t) => t.nodeId === nodeId && t.param === param);
    if (!existing) {
      if (session.state.budgetRemaining <= 0) {
        return res.status(400).json({ error: 'No diagnostic test budget remaining.' });
      }
      session.state.budgetRemaining -= 1;
      session.state.testsUsed.push({ nodeId, param });
      session.markModified('state');
      await session.save();
    }

    const rawVal = node.readings[param];
    const isAlert = evaluateParamAlert(param, rawVal);
    const clueObj = caseData.visualClues?.[param];
    const paramMeta = PARAMS.find((p) => p.id === param);

    return res.json({
      nodeId,
      param,
      label: paramMeta.label,
      unit: paramMeta.unit,
      isAlert,
      budgetRemaining: session.state.budgetRemaining,
      visualClue: isAlert ? clueObj?.alert : clueObj?.normal,
      reading: session.band === 'explorer' ? null : rawVal,
      sagCurve:
        session.band === 'innovator' && (param === 'do' || param === 'bod')
          ? caseData.nodes.map((n) => ({ nodeId: n.id, label: n.label, value: n.readings[param] }))
          : null,
    });
  } catch (err) {
    console.error('Error in POST /api/river-forensic/test:', err);
    return res.status(500).json({ error: 'Server error running river test.' });
  }
});

router.post('/indict', auth, async (req, res) => {
  try {
    if (!req.user || req.user.role !== 'student') {
      return res.status(403).json({ error: 'Only students can submit indictments.' });
    }
    const { sessionId, sourceId, mechanism } = req.body || {};
    if (!sessionId || !sourceId || !mechanism) {
      return res.status(400).json({ error: 'sessionId, sourceId, and mechanism are required.' });
    }

    const session = await GameSession.findOne({ _id: sessionId, student: req.user.id, gameId: 'river-forensic' });
    if (!session) return res.status(404).json({ error: 'Session not found.' });
    if (session.completed) return res.status(400).json({ error: 'Case is already closed.' });

    const caseData = cases.find((c) => c.id === session.state.caseId);
    const sourceMatch = sourceId === caseData.guiltySourceId;
    const mechanismMatch = mechanism === caseData.guiltyMechanism;
    const solved = sourceMatch && mechanismMatch;

    if (solved) {
      session.state.solved = true;
      session.completed = true;
    } else {
      session.state.wrongIndictments += 1;
      if (session.state.wrongIndictments >= 2) {
        session.state.locked = true;
        session.completed = true;
      }
    }
    session.markModified('state');
    await session.save();

    return res.json({
      solved,
      locked: session.state.locked,
      wrongIndictments: session.state.wrongIndictments,
      attemptsRemaining: Math.max(0, 2 - session.state.wrongIndictments),
      sourceMatch,
      mechanismMatch,
      ...(session.completed
        ? {
            guiltySourceId: caseData.guiltySourceId,
            guiltyMechanism: caseData.guiltyMechanism,
            explanation: localize(caseData.explanation),
          }
        : {}),
    });
  } catch (err) {
    console.error('Error in POST /api/river-forensic/indict:', err);
    return res.status(500).json({ error: 'Server error evaluating indictment.' });
  }
});

module.exports = router;
