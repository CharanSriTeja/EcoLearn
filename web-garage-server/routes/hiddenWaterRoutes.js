const express = require('express');
const router = express.Router();
const auth = require('../middleware/authMiddleware');
const GameSession = require('../models/GameSession');
const { ITEMS, CROPS, SCENARIOS } = require('../data/hiddenWater/data');
const { localize, shuffle, resolveStartContext } = require('../utils/sessionHelpers');
const { loadLevelData } = require('../utils/levelData');

router.post('/start', auth, async (req, res) => {
  try {
    const ctx = await resolveStartContext(req, res, 'hidden-water');
    if (!ctx) return;

    const levelData = loadLevelData('hidden-water', ctx.band, ctx.level);
    const params = levelData?.params || {};
    const itemCount = Math.min(ITEMS.length, Math.max(1, params.itemCount || 3));
    const pickedItems = shuffle(ITEMS).slice(0, itemCount);

    const baseScenario = SCENARIOS[ctx.band] || SCENARIOS.explorer;
    const scenario = {
      ...baseScenario,
      rainfallBudgetKL: Math.round(baseScenario.rainfallBudgetKL * (params.rainfallMultiplier || 1)),
      calorieTargetKcal: Math.round(baseScenario.calorieTargetKcal * (params.calorieMultiplier || 1)),
      incomeTargetINR: Math.round(baseScenario.incomeTargetINR * (params.incomeMultiplier || 1)),
    };

    const session = await GameSession.create({
      student: ctx.student._id,
      gameId: 'hidden-water',
      band: ctx.band,
      topic: 'water',
      state: {
        level: ctx.level,
        itemIds: pickedItems.map((i) => i.id),
        predictions: [],
        scenarioId: scenario.id,
        scenario,
        phase2Done: false,
        predictionAccuracy: 0,
        waterEfficiency: 0,
        targetsMet: false,
      },
    });

    return res.status(201).json({
      sessionId: session._id,
      band: ctx.band,
      level: ctx.level,
      levelConfig: ctx.levelConfig,
      ruleHint: levelData?.ruleHint || null,
      items: pickedItems.map((i) => ({
        id: i.id,
        name: localize(i.name),
        icon: i.icon,
        minSlider: i.minSlider,
        maxSlider: i.maxSlider,
        step: i.step,
      })),
      scenario,
      crops: CROPS.map((c) => ({
        id: c.id,
        name: localize(c.name),
        icon: c.icon,
        waterKL: c.waterKL,
        caloriesKcal: c.caloriesKcal,
        incomeINR: c.incomeINR,
      })),
    });
  } catch (err) {
    console.error('Error in POST /api/hidden-water/start:', err);
    return res.status(500).json({ error: 'Server error starting Hidden Water.' });
  }
});

router.post('/predict', auth, async (req, res) => {
  try {
    if (!req.user || req.user.role !== 'student') {
      return res.status(403).json({ error: 'Only students can submit predictions.' });
    }
    const { sessionId, itemId, predictedLiters } = req.body || {};
    if (!sessionId || !itemId || typeof predictedLiters !== 'number' || !Number.isFinite(predictedLiters)) {
      return res.status(400).json({ error: 'sessionId, itemId, and numeric predictedLiters are required.' });
    }

    const session = await GameSession.findOne({ _id: sessionId, student: req.user.id, gameId: 'hidden-water' });
    if (!session) return res.status(404).json({ error: 'Session not found.' });
    if (!session.state.itemIds.includes(itemId)) {
      return res.status(404).json({ error: 'Item not in this session.' });
    }
    if (session.state.predictions.some((p) => p.itemId === itemId)) {
      return res.status(409).json({ error: 'Prediction already submitted for this item.' });
    }

    const item = ITEMS.find((i) => i.id === itemId);
    const relError = Math.abs(predictedLiters - item.actualLiters) / item.actualLiters;
    const accuracyPct = Math.max(0, Math.round((1 - Math.min(1, relError)) * 100));

    session.state.predictions.push({
      itemId,
      predictedLiters,
      actualLiters: item.actualLiters,
      accuracyPct,
    });
    const avgPred =
      session.state.predictions.reduce((s, p) => s + p.accuracyPct, 0) /
      session.state.predictions.length;
    session.state.predictionAccuracy = Math.round(avgPred);
    session.markModified('state');
    await session.save();

    return res.json({
      itemId,
      predictedLiters,
      actualLiters: item.actualLiters,
      accuracyPct,
      explanation: localize(item.explanation),
    });
  } catch (err) {
    console.error('Error in POST /api/hidden-water/predict:', err);
    return res.status(500).json({ error: 'Server error saving prediction.' });
  }
});

router.post('/plan', auth, async (req, res) => {
  try {
    if (!req.user || req.user.role !== 'student') {
      return res.status(403).json({ error: 'Only students can submit crop plans.' });
    }
    const { sessionId, cropIds } = req.body || {};
    if (!sessionId || !Array.isArray(cropIds)) {
      return res.status(400).json({ error: 'sessionId and cropIds array are required.' });
    }

    const session = await GameSession.findOne({ _id: sessionId, student: req.user.id, gameId: 'hidden-water' });
    if (!session) return res.status(404).json({ error: 'Session not found.' });
    if (session.completed) return res.status(400).json({ error: 'Session already completed.' });
    if (session.state.predictions.length < session.state.itemIds.length) {
      return res.status(400).json({ error: 'Complete all Phase 1 predictions before planting.' });
    }

    const scenario = session.state.scenario || SCENARIOS[session.band] || SCENARIOS.explorer;
    if (cropIds.length !== scenario.plots) {
      return res.status(400).json({ error: `Select exactly ${scenario.plots} plot crops.` });
    }

    const chosenCrops = cropIds.map((id) => CROPS.find((c) => c.id === id));
    if (chosenCrops.some((c) => !c)) {
      return res.status(400).json({ error: 'Invalid crop selection.' });
    }

    const totals = chosenCrops.reduce(
      (acc, c) => ({
        waterKL: acc.waterKL + c.waterKL,
        caloriesKcal: acc.caloriesKcal + c.caloriesKcal,
        incomeINR: acc.incomeINR + c.incomeINR,
      }),
      { waterKL: 0, caloriesKcal: 0, incomeINR: 0 }
    );

    const withinWater = totals.waterKL <= scenario.rainfallBudgetKL;
    const metCalories = totals.caloriesKcal >= scenario.calorieTargetKcal;
    const metIncome = totals.incomeINR >= scenario.incomeTargetINR;
    const targetsMet = withinWater && metCalories && metIncome;

    const spareRatio = withinWater
      ? Math.min(1, 0.65 + ((scenario.rainfallBudgetKL - totals.waterKL) / scenario.rainfallBudgetKL) * 0.7)
      : Math.max(0.1, 0.5 - ((totals.waterKL - scenario.rainfallBudgetKL) / scenario.rainfallBudgetKL));
    const goalPenalty = (metCalories ? 1 : 0.6) * (metIncome ? 1 : 0.6);
    const waterEfficiency = Math.max(0, Math.min(100, Math.round(spareRatio * goalPenalty * 100)));

    session.state.phase2Done = true;
    session.state.cropIds = cropIds;
    session.state.totals = totals;
    session.state.targetsMet = targetsMet;
    session.state.waterEfficiency = waterEfficiency;
    session.completed = true;
    session.markModified('state');
    await session.save();

    return res.json({
      totals,
      scenario,
      withinWater,
      metCalories,
      metIncome,
      targetsMet,
      predictionAccuracy: session.state.predictionAccuracy,
      waterEfficiency,
    });
  } catch (err) {
    console.error('Error in POST /api/hidden-water/plan:', err);
    return res.status(500).json({ error: 'Server error evaluating village plot plan.' });
  }
});

module.exports = router;
