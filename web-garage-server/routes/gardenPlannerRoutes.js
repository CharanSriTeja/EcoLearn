const express = require('express');
const router = express.Router();
const auth = require('../middleware/authMiddleware');
const GameSession = require('../models/GameSession');
const { resolveStartContext } = require('../utils/sessionHelpers');
const { loadLevelData } = require('../utils/levelData');

router.post('/start', auth, async (req, res) => {
  try {
    const ctx = await resolveStartContext(req, res, 'garden-planner', ['explorer']);
    if (!ctx) return;

    const levelData = loadLevelData('garden-planner', ctx.band, ctx.level);
    const params = levelData?.params || {};
    const allowedSeasons = Array.isArray(params.allowedSeasons) ? params.allowedSeasons : ['spring', 'monsoon', 'winter'];
    const maxWaterUnits = Number(params.maxWaterUnits) || 0;
    const requireVariety = Boolean(params.requireVariety);
    const weatherShift = params.weatherShift || null;

    const session = await GameSession.create({
      student: ctx.student._id,
      gameId: 'garden-planner',
      band: ctx.band,
      topic: 'biodiversity',
      state: {
        level: ctx.level,
        allowedSeasons,
        maxWaterUnits,
        requireVariety,
        weatherShift,
      },
    });

    return res.status(201).json({
      sessionId: session._id,
      band: ctx.band,
      level: ctx.level,
      levelConfig: ctx.levelConfig,
      ruleHint: levelData?.ruleHint || null,
      allowedSeasons,
      maxWaterUnits,
      requireVariety,
      weatherShift,
    });
  } catch (err) {
    console.error('Error in POST /api/garden-planner/start:', err);
    return res.status(500).json({ error: 'Server error starting Garden Planner.' });
  }
});

module.exports = router;
