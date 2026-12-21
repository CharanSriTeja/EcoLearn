const express = require('express');
const router = express.Router();
const auth = require('../middleware/authMiddleware');
const GameSession = require('../models/GameSession');
const AQUIFER_CONFIG = require('../data/monsoonAquifer/config');
const { localize, resolveStartContext } = require('../utils/sessionHelpers');
const { loadLevelData } = require('../utils/levelData');

function sanitizeLevers() {
  const out = {};
  for (const [group, opts] of Object.entries(AQUIFER_CONFIG.levers)) {
    out[group] = Object.entries(opts).map(([id, cfg]) => ({
      id,
      label: localize(cfg.label),
    }));
  }
  return out;
}

router.post('/start', auth, async (req, res) => {
  try {
    const ctx = await resolveStartContext(req, res, 'monsoon-aquifer', ['innovator']);
    if (!ctx) return;

    const levelData = loadLevelData('monsoon-aquifer', ctx.band, ctx.level);
    const params = levelData?.params || ctx.levelConfig?.params || {};
    const totalYears = params.totalYears || AQUIFER_CONFIG.totalYears;
    const midGamePredictYear = params.midGamePredictYear || AQUIFER_CONFIG.midGamePredictYear;
    const monsoonOffset = Number(params.monsoonOffset) || 0;
    const extraDraw = Number(params.extraDraw) || 0;

    const session = await GameSession.create({
      student: ctx.student._id,
      gameId: 'monsoon-aquifer',
      band: ctx.band,
      topic: 'water',
      state: {
        level: ctx.level,
        yearIndex: 0,
        totalYears,
        midPredictYear: midGamePredictYear,
        monsoonOffset,
        extraDraw,
        storageGL: AQUIFER_CONFIG.initialStorageGL,
        farmerResilience: 60,
        rechargeQueue: [12, 12], // initial lagged percolation arriving years 1-2
        midPredictRequired: false,
        predictionAccuracy: 0,
        collapsed: false,
        history: [],
      },
    });

    return res.status(201).json({
      sessionId: session._id,
      band: ctx.band,
      level: ctx.level,
      levelConfig: ctx.levelConfig,
      ruleHint: levelData?.ruleHint || null,
      totalYears,
      midGamePredictYear,
      storageGL: AQUIFER_CONFIG.initialStorageGL,
      minSafeStorageGL: AQUIFER_CONFIG.minSafeStorageGL,
      farmerResilience: 60,
      levers: sanitizeLevers(),
    });
  } catch (err) {
    console.error('Error in POST /api/monsoon-aquifer/start:', err);
    return res.status(500).json({ error: 'Server error starting Monsoon Aquifer.' });
  }
});

router.post('/step', auth, async (req, res) => {
  try {
    if (!req.user || req.user.role !== 'student') {
      return res.status(403).json({ error: 'Only students can advance aquifer simulation.' });
    }
    const { sessionId, extractionLimit, checkDamUpkeep, cropDemand } = req.body || {};
    if (!sessionId || !extractionLimit || !checkDamUpkeep || !cropDemand) {
      return res.status(400).json({ error: 'sessionId and all 3 lever choices are required.' });
    }

    const session = await GameSession.findOne({ _id: sessionId, student: req.user.id, gameId: 'monsoon-aquifer' });
    if (!session) return res.status(404).json({ error: 'Session not found.' });
    if (session.completed) return res.status(400).json({ error: 'Simulation already completed.' });

    const st = session.state;
    if (st.midPredictRequired && !st.midPrediction) {
      return res.status(400).json({ error: 'Submit the mid-game drought stress-test prediction before continuing.' });
    }

    const extCfg = AQUIFER_CONFIG.levers.extractionLimit[extractionLimit];
    const damCfg = AQUIFER_CONFIG.levers.checkDamUpkeep[checkDamUpkeep];
    const cropCfg = AQUIFER_CONFIG.levers.cropDemand[cropDemand];
    if (!extCfg || !damCfg || !cropCfg) {
      return res.status(400).json({ error: 'Invalid aquifer lever value.' });
    }

    const nextYear = st.yearIndex + 1;
    const baseMonsoon = AQUIFER_CONFIG.monsoonSeries[nextYear - 1] ?? 1.0;
    const monsoonIdx = Math.max(0.4, Number((baseMonsoon + (Number(st.monsoonOffset) || 0)).toFixed(2)));

    // Queue delayed percolation arriving after rechargeLagYears
    const newPercolation = Math.round(damCfg.percolationRate * monsoonIdx);
    st.rechargeQueue.push(newPercolation);
    const arrivingRecharge = st.rechargeQueue.shift() || 0;

    const totalDraw = extCfg.extraction + cropCfg.demandDelta + (Number(st.extraDraw) || 0);
    const storageGL = Math.max(
      0,
      Math.min(AQUIFER_CONFIG.maxStorageGL, Math.round(st.storageGL + arrivingRecharge - totalDraw))
    );
    const farmerResilience = Math.max(
      0,
      Math.min(
        100,
        st.farmerResilience +
          extCfg.farmerResilienceDelta +
          damCfg.farmerResilienceDelta +
          cropCfg.farmerResilienceDelta -
          (storageGL < AQUIFER_CONFIG.minSafeStorageGL ? 10 : 0)
      )
    );

    const collapsed = storageGL <= 5;
    st.yearIndex = nextYear;
    st.storageGL = storageGL;
    st.farmerResilience = farmerResilience;
    st.collapsed = collapsed;
    st.history.push({
      yearIndex: nextYear,
      monsoonIdx,
      arrivingRecharge,
      totalDraw,
      storageGL,
      farmerResilience,
    });

    const midYear = st.midPredictYear || AQUIFER_CONFIG.midGamePredictYear;
    if (nextYear === midYear && !st.midPrediction && !collapsed) {
      st.midPredictRequired = true;
    }

    if (st.midPrediction && nextYear === midYear + 2) {
      const actual = storageGL;
      const err = Math.abs(st.midPrediction.predictedStorage - actual);
      st.predictionAccuracy = Math.max(0, Math.round(100 - (err / Math.max(30, actual)) * 100));
    }

    if (nextYear >= st.totalYears || collapsed) {
      session.completed = true;
    }
    session.markModified('state');
    await session.save();

    return res.json({
      yearIndex: nextYear,
      totalYears: st.totalYears,
      monsoonIdx,
      arrivingRecharge,
      totalDraw,
      storageGL,
      farmerResilience,
      needMidPrediction: st.midPredictRequired && !st.midPrediction,
      predictionAccuracy: st.predictionAccuracy,
      collapsed,
      completed: session.completed,
    });
  } catch (err) {
    console.error('Error in POST /api/monsoon-aquifer/step:', err);
    return res.status(500).json({ error: 'Server error stepping aquifer simulation.' });
  }
});

router.post('/predict', auth, async (req, res) => {
  try {
    if (!req.user || req.user.role !== 'student') {
      return res.status(403).json({ error: 'Only students can predict drought stress test.' });
    }
    const { sessionId, predictedStorage } = req.body || {};
    if (!sessionId || typeof predictedStorage !== 'number' || !Number.isFinite(predictedStorage)) {
      return res.status(400).json({ error: 'sessionId and numeric predictedStorage are required.' });
    }

    const session = await GameSession.findOne({ _id: sessionId, student: req.user.id, gameId: 'monsoon-aquifer' });
    if (!session) return res.status(404).json({ error: 'Session not found.' });
    if (session.state.midPrediction) {
      return res.status(409).json({ error: 'Stress-test prediction already locked.' });
    }

    session.state.midPrediction = { predictedStorage };
    session.state.midPredictRequired = false;
    session.markModified('state');
    await session.save();

    return res.json({ locked: true, predictedStorage });
  } catch (err) {
    console.error('Error in POST /api/monsoon-aquifer/predict:', err);
    return res.status(500).json({ error: 'Server error recording drought prediction.' });
  }
});

module.exports = router;
