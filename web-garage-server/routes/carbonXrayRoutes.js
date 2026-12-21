const express = require('express');
const router = express.Router();
const auth = require('../middleware/authMiddleware');
const GameSession = require('../models/GameSession');
const { PRODUCTS } = require('../data/carbonXray/products');
const { localize, shuffle, resolveStartContext } = require('../utils/sessionHelpers');
const { loadLevelData } = require('../utils/levelData');

router.post('/start', auth, async (req, res) => {
  try {
    const ctx = await resolveStartContext(req, res, 'carbon-xray', ['innovator']);
    if (!ctx) return;

    const levelData = loadLevelData('carbon-xray', ctx.band, ctx.level);
    const productIds = levelData?.params?.productIds;
    let picked = Array.isArray(productIds)
      ? productIds.map((id) => PRODUCTS.find((p) => p.id === id)).filter(Boolean)
      : PRODUCTS;
    if (picked.length === 0) picked = PRODUCTS;

    const session = await GameSession.create({
      student: ctx.student._id,
      gameId: 'carbon-xray',
      band: ctx.band,
      topic: 'climate',
      state: {
        level: ctx.level,
        productIds: picked.map((p) => p.id),
        results: [],
      },
    });

    return res.status(201).json({
      sessionId: session._id,
      band: ctx.band,
      level: ctx.level,
      levelConfig: ctx.levelConfig,
      ruleHint: levelData?.ruleHint || null,
      products: picked.map((p) => ({
        id: p.id,
        name: localize(p.name),
        icon: p.icon,
        minSlider: p.minSlider,
        maxSlider: p.maxSlider,
        step: p.step,
        activities: shuffle(p.activities).map((a) => ({
          id: a.id,
          label: localize(a.label),
        })),
      })),
    });
  } catch (err) {
    console.error('Error in POST /api/carbon-xray/start:', err);
    return res.status(500).json({ error: 'Server error starting Carbon X-Ray.' });
  }
});

router.post('/analyze', auth, async (req, res) => {
  try {
    if (!req.user || req.user.role !== 'student') {
      return res.status(403).json({ error: 'Only students can analyze lifecycle emissions.' });
    }
    const { sessionId, productId, predictedKg, scopeAssignments, hotspotId } = req.body || {};
    if (
      !sessionId ||
      !productId ||
      typeof predictedKg !== 'number' ||
      !scopeAssignments ||
      typeof scopeAssignments !== 'object' ||
      !hotspotId
    ) {
      return res.status(400).json({
        error: 'sessionId, productId, predictedKg, scopeAssignments, and hotspotId are required.',
      });
    }

    const session = await GameSession.findOne({ _id: sessionId, student: req.user.id, gameId: 'carbon-xray' });
    if (!session) return res.status(404).json({ error: 'Session not found.' });
    if (!session.state.productIds.includes(productId)) {
      return res.status(404).json({ error: 'Product not in this session.' });
    }
    if (session.state.results.some((r) => r.productId === productId)) {
      return res.status(409).json({ error: 'Product already analyzed.' });
    }

    const product = PRODUCTS.find((p) => p.id === productId);
    const relErr = Math.abs(predictedKg - product.totalKgCo2e) / product.totalKgCo2e;
    const guessAccuracy = Math.max(0, Math.round((1 - Math.min(1, relErr)) * 100));

    let scopeCorrectCount = 0;
    const breakdown = product.activities.map((act) => {
      const ok = scopeAssignments[act.id] === act.scope;
      if (ok) scopeCorrectCount += 1;
      return {
        id: act.id,
        label: localize(act.label),
        scope: act.scope,
        sharePct: act.sharePct,
        userScope: scopeAssignments[act.id] || '',
        correct: ok,
      };
    });
    const scopeAccuracy = Math.round((scopeCorrectCount / product.activities.length) * 100);
    const hotspotCorrect = hotspotId === product.hotspotId;

    session.state.results.push({
      productId,
      predictedKg,
      actualKg: product.totalKgCo2e,
      guessAccuracy,
      scopeAccuracy,
      hotspotCorrect,
    });
    if (session.state.results.length >= session.state.productIds.length) {
      session.completed = true;
    }
    session.markModified('state');
    await session.save();

    return res.json({
      productId,
      actualKg: product.totalKgCo2e,
      guessAccuracy,
      scopeAccuracy,
      hotspotCorrect,
      expectedHotspotId: product.hotspotId,
      breakdown,
      explanation: localize(product.explanation),
      completed: session.completed,
    });
  } catch (err) {
    console.error('Error in POST /api/carbon-xray/analyze:', err);
    return res.status(500).json({ error: 'Server error analyzing product lifecycle.' });
  }
});

module.exports = router;
