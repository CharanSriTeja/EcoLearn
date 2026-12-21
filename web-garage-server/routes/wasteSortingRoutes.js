const express = require('express');
const router = express.Router();
const auth = require('../middleware/authMiddleware');
const GameSession = require('../models/GameSession');
const wasteItems = require('../data/wasteItems.json');
const { shuffle, resolveStartContext } = require('../utils/sessionHelpers');
const { loadLevelData } = require('../utils/levelData');

const wasteItemsById = new Map(wasteItems.map((item) => [item.id, item]));

router.post('/start', auth, async (req, res) => {
  try {
    const ctx = await resolveStartContext(req, res, 'waste-sorting-sprint');
    if (!ctx) return;

    const levelData = loadLevelData('waste-sorting-sprint', ctx.band, ctx.level);
    const params = levelData?.params || ctx.levelConfig?.params || {};
    const roundSize = params.roundSize || 10;

    let candidateItems = Array.isArray(levelData?.itemIds)
      ? levelData.itemIds.map((id) => wasteItemsById.get(id)).filter(Boolean)
      : [];
    if (candidateItems.length === 0) {
      candidateItems = wasteItems.filter((item) => item.bands.includes(ctx.band));
    }

    const picked = shuffle(candidateItems).slice(0, Math.min(roundSize, candidateItems.length));
    const binMode = params.binMode || (ctx.band === 'explorer' && ctx.level === 1 ? 'three-obvious' : 'expanded');
    const checkCondition = Boolean(params.checkCondition || (ctx.band === 'innovator' && ctx.level >= 4));
    const localRules = Boolean(params.localRules);

    const session = await GameSession.create({
      student: ctx.student._id,
      gameId: 'waste-sorting-sprint',
      band: ctx.band,
      topic: 'waste',
      state: {
        level: ctx.level,
        itemIds: picked.map((i) => i.id),
        binMode,
        checkCondition,
        localRules,
      },
    });

    return res.status(201).json({
      sessionId: session._id,
      band: ctx.band,
      level: ctx.level,
      levelConfig: ctx.levelConfig,
      ruleHint: levelData?.ruleHint || null,
      binMode,
      checkCondition,
      localRules,
      items: picked,
    });
  } catch (err) {
    console.error('Error in POST /api/waste-sorting-sprint/start:', err);
    return res.status(500).json({ error: 'Server error starting Waste Sorting Sprint.' });
  }
});

module.exports = router;
