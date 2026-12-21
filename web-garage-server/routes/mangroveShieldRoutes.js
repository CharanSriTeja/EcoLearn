const express = require('express');
const router = express.Router();
const auth = require('../middleware/authMiddleware');
const GameSession = require('../models/GameSession');
const scenarios = require('../data/mangroveShield/scenarios.json');
const { localize, shuffle, resolveStartContext } = require('../utils/sessionHelpers');
const { loadLevelData } = require('../utils/levelData');

router.post('/start', auth, async (req, res) => {
  try {
    const ctx = await resolveStartContext(req, res, 'mangrove-shield', ['achiever']);
    if (!ctx) return;

    const levelData = loadLevelData('mangrove-shield', ctx.band, ctx.level);
    const params = levelData?.params || {};
    const sc = scenarios.find((item) => item.id === levelData?.scenarioId) || scenarios[0];
    const sortedSteps = [...sc.steps].sort((a, b) => a.order - b.order);
    const stepLimit = Math.min(sc.steps.length, Math.max(3, params.stepCount || sc.steps.length));
    const activeSteps = sortedSteps.slice(0, stepLimit);
    const shuffledSteps = shuffle(activeSteps);

    const session = await GameSession.create({
      student: ctx.student._id,
      gameId: 'mangrove-shield',
      band: ctx.band,
      topic: 'biodiversity',
      state: {
        level: ctx.level,
        scenarioId: sc.id,
        activeStepIds: activeSteps.map((s) => s.id),
        waveHeightBefore: params.waveHeightBefore || 3.2,
        orderScore: 0,
        survivalPct: 0,
      },
    });

    return res.status(201).json({
      sessionId: session._id,
      band: ctx.band,
      level: ctx.level,
      levelConfig: ctx.levelConfig,
      ruleHint: levelData?.ruleHint || null,
      title: localize(sc.title),
      cycloneContext: localize(sc.cycloneContext),
      steps: shuffledSteps.map((s) => ({
        id: s.id,
        title: localize(s.title),
        icon: s.icon,
      })),
    });
  } catch (err) {
    console.error('Error in POST /api/mangrove-shield/start:', err);
    return res.status(500).json({ error: 'Server error starting Mangrove Shield.' });
  }
});

router.post('/test-wave', auth, async (req, res) => {
  try {
    if (!req.user || req.user.role !== 'student') {
      return res.status(403).json({ error: 'Only students can run the wave test.' });
    }
    const { sessionId, stepOrder } = req.body || {};
    if (!sessionId || !Array.isArray(stepOrder)) {
      return res.status(400).json({ error: 'sessionId and stepOrder array are required.' });
    }

    const session = await GameSession.findOne({ _id: sessionId, student: req.user.id, gameId: 'mangrove-shield' });
    if (!session) return res.status(404).json({ error: 'Session not found.' });
    if (session.completed) return res.status(409).json({ error: 'Wave test already completed.' });

    const sc = scenarios.find((item) => item.id === session.state.scenarioId);
    const activeIds = Array.isArray(session.state.activeStepIds) ? session.state.activeStepIds : sc.steps.map((s) => s.id);
    const activeSteps = sc.steps.filter((s) => activeIds.includes(s.id)).sort((a, b) => a.order - b.order);
    const validIds = activeSteps.map((s) => s.id);
    if (stepOrder.length !== validIds.length || new Set(stepOrder).size !== validIds.length || stepOrder.some((id) => !validIds.includes(id))) {
      return res.status(400).json({ error: 'stepOrder must contain every restoration step once.' });
    }

    const pos = Object.fromEntries(stepOrder.map((id, idx) => [id, idx + 1]));
    let pairCorrect = 0;
    let totalPairs = 0;
    for (let i = 0; i < activeSteps.length; i += 1) {
      for (let j = i + 1; j < activeSteps.length; j += 1) {
        totalPairs += 1;
        const earlier = activeSteps[i];
        const later = activeSteps[j];
        if (pos[earlier.id] < pos[later.id]) {
          pairCorrect += 1;
        }
      }
    }

    const orderScore = totalPairs > 0 ? Math.round((pairCorrect / totalPairs) * 100) : 100;
    const survivalPct = Math.max(15, Math.min(95, Math.round(15 + (orderScore / 100) * 80)));
    const waveHeightBefore = session.state.waveHeightBefore || 3.2; // illustrative surge height in m
    const waveHeightAfter = Number((waveHeightBefore * (1 - (survivalPct / 100) * 0.65)).toFixed(2));

    const stepOutcomes = stepOrder.map((id, idx) => {
      const step = sc.steps.find((s) => s.id === id);
      const exactPosition = step.order === idx + 1;
      const dependencyOk =
        id === 'plant-by-tide-zone'
          ? pos['reopen-tidal-creeks'] < pos[id] && pos['trap-mudflat-silt'] < pos[id]
          : id === 'trap-mudflat-silt'
            ? pos['reopen-tidal-creeks'] < pos[id]
            : exactPosition;
      return {
        id: step.id,
        title: localize(step.title),
        icon: step.icon,
        placedPosition: idx + 1,
        idealOrder: step.order,
        status: exactPosition ? 'optimal' : dependencyOk ? 'partial' : 'washed-out',
        why: localize(step.why),
      };
    });

    session.state.stepOrder = stepOrder;
    session.state.orderScore = orderScore;
    session.state.survivalPct = survivalPct;
    session.completed = true;
    session.markModified('state');
    await session.save();

    return res.json({
      orderScore,
      survivalPct,
      waveHeightBefore,
      waveHeightAfter,
      stepOutcomes,
    });
  } catch (err) {
    console.error('Error in POST /api/mangrove-shield/test-wave:', err);
    return res.status(500).json({ error: 'Server error running wave simulation.' });
  }
});

module.exports = router;
