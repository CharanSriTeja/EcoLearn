const express = require('express');
const router = express.Router();
const auth = require('../middleware/authMiddleware');
const GameSession = require('../models/GameSession');
const { resolveStartContext } = require('../utils/sessionHelpers');
const { loadLevelData } = require('../utils/levelData');

router.post('/start', auth, async (req, res) => {
  try {
    const ctx = await resolveStartContext(req, res, 'ocean-cleanup', ['explorer']);
    if (!ctx) return;

    const levelData = loadLevelData('ocean-cleanup', ctx.band, ctx.level);
    const params = levelData?.params || ctx.levelConfig?.params || {};
    const trashCount = params.trashCount || 6 + (ctx.level - 1) * 2;
    const lifeCount = params.lifeCount || 4 + (ctx.level - 1);
    const driftEnabled = Boolean(params.driftEnabled);
    const capacityLimit = Number(params.capacityLimit) || 0;
    const oilSpillFocus = Boolean(params.oilSpillFocus);

    const session = await GameSession.create({
      student: ctx.student._id,
      gameId: 'ocean-cleanup',
      band: ctx.band,
      topic: 'water',
      state: {
        level: ctx.level,
        trashCount,
        lifeCount,
        driftEnabled,
        capacityLimit,
        oilSpillFocus,
      },
    });

    return res.status(201).json({
      sessionId: session._id,
      band: ctx.band,
      level: ctx.level,
      levelConfig: ctx.levelConfig,
      ruleHint: levelData?.ruleHint || null,
      trashCount,
      lifeCount,
      driftEnabled,
      capacityLimit,
      oilSpillFocus,
    });
  } catch (err) {
    console.error('Error in POST /api/ocean-cleanup/start:', err);
    return res.status(500).json({ error: 'Server error starting Ocean Cleanup.' });
  }
});

module.exports = router;
