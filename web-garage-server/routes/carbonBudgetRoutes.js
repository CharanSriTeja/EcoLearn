const express = require('express');
const router = express.Router();
const auth = require('../middleware/authMiddleware');
const GameSession = require('../models/GameSession');
const {
  INITIAL_BUDGET_MT,
  TOTAL_YEARS,
  BASE_EMISSIONS,
  POLICIES,
} = require('../data/carbonBudgetCity/config');
const { localize, resolveStartContext } = require('../utils/sessionHelpers');
const { loadLevelData } = require('../utils/levelData');

function sanitizePolicies() {
  const out = {};
  for (const [sector, list] of Object.entries(POLICIES)) {
    out[sector] = list.map((p) => ({
      id: p.id,
      label: localize(p.label),
      insight: localize(p.insight),
    }));
  }
  return out;
}

router.post('/start', auth, async (req, res) => {
  try {
    const ctx = await resolveStartContext(req, res, 'carbon-budget-city', ['innovator']);
    if (!ctx) return;

    const levelData = loadLevelData('carbon-budget-city', ctx.band, ctx.level);
    const params = levelData?.params || ctx.levelConfig?.params || {};
    const totalYears = params.totalYears || TOTAL_YEARS;
    const initialBudgetMt = params.initialBudgetMt || INITIAL_BUDGET_MT;
    const industrialLoadMt = Number(params.industrialLoadMt) || 0;
    const delayBoost = Number(params.delayBoost) || 0;
    const initialRate = BASE_EMISSIONS.power + BASE_EMISSIONS.transport + BASE_EMISSIONS.buildings + industrialLoadMt;

    const session = await GameSession.create({
      student: ctx.student._id,
      gameId: 'carbon-budget-city',
      band: ctx.band,
      topic: 'climate',
      state: {
        level: ctx.level,
        yearIndex: 0,
        totalYears,
        initialBudgetMt,
        budgetRemainingMt: initialBudgetMt,
        annualRateMt: initialRate,
        delayBoost,
        gridReliability: 75,
        delayedQueue: [],
        history: [],
        collapsed: false,
      },
    });

    return res.status(201).json({
      sessionId: session._id,
      band: ctx.band,
      level: ctx.level,
      levelConfig: ctx.levelConfig,
      ruleHint: levelData?.ruleHint || null,
      totalYears,
      initialBudgetMt,
      budgetRemainingMt: initialBudgetMt,
      annualRateMt: initialRate,
      gridReliability: 75,
      policies: sanitizePolicies(),
    });
  } catch (err) {
    console.error('Error in POST /api/carbon-budget-city/start:', err);
    return res.status(500).json({ error: 'Server error starting Carbon Budget City.' });
  }
});

router.post('/step', auth, async (req, res) => {
  try {
    if (!req.user || req.user.role !== 'student') {
      return res.status(403).json({ error: 'Only students can advance simulation.' });
    }
    const { sessionId, powerId, transportId, buildingId } = req.body || {};
    if (!sessionId || !powerId || !transportId || !buildingId) {
      return res.status(400).json({ error: 'sessionId, powerId, transportId, and buildingId are required.' });
    }

    const session = await GameSession.findOne({ _id: sessionId, student: req.user.id, gameId: 'carbon-budget-city' });
    if (!session) return res.status(404).json({ error: 'Session not found.' });
    if (session.completed) return res.status(400).json({ error: 'Run already completed.' });

    const chosen = {
      power: POLICIES.power.find((p) => p.id === powerId),
      transport: POLICIES.transport.find((p) => p.id === transportId),
      buildings: POLICIES.buildings.find((p) => p.id === buildingId),
    };
    if (!chosen.power || !chosen.transport || !chosen.buildings) {
      return res.status(400).json({ error: 'Invalid sector policy ID.' });
    }

    const st = session.state;
    const nextYear = st.yearIndex + 1;

    // Apply arriving delayed effects
    let delayedNetDelta = 0;
    const remainingQueue = [];
    const delayedNotes = [];
    for (const ev of st.delayedQueue || []) {
      if (ev.applyAtYear <= nextYear) {
        delayedNetDelta += ev.delta;
        delayedNotes.push(ev.note);
      } else {
        remainingQueue.push(ev);
      }
    }

    let immediateDelta = 0;
    let relDelta = 0;
    const insights = [];
    for (const [sector, pol] of Object.entries(chosen)) {
      immediateDelta += pol.immediateDelta;
      relDelta += pol.reliabilityDelta;
      insights.push(localize(pol.insight));
      if (pol.delayedDelta !== 0) {
        remainingQueue.push({
          applyAtYear: nextYear + (pol.delayYears || 2) + (Number(st.delayBoost) || 0),
          delta: pol.delayedDelta,
          note: `${sector}: ${pol.label.en} (${pol.delayedDelta > 0 ? '+' : ''}${pol.delayedDelta} Mt/yr)`,
        });
      }
    }

    const annualRateMt = Math.max(8, Math.round(st.annualRateMt + immediateDelta + delayedNetDelta));
    const budgetRemainingMt = Number((st.budgetRemainingMt - annualRateMt).toFixed(1));
    const gridReliability = Math.max(0, Math.min(100, st.gridReliability + relDelta));
    const collapsed = gridReliability <= 10;

    st.yearIndex = nextYear;
    st.annualRateMt = annualRateMt;
    st.budgetRemainingMt = budgetRemainingMt;
    st.gridReliability = gridReliability;
    st.delayedQueue = remainingQueue;
    st.collapsed = collapsed;
    st.history.push({
      year: 2024 + nextYear,
      choices: { powerId, transportId, buildingId },
      annualRateMt,
      budgetRemainingMt,
      gridReliability,
    });

    if (nextYear >= st.totalYears || collapsed) {
      session.completed = true;
    }
    session.markModified('state');
    await session.save();

    return res.json({
      year: 2024 + nextYear,
      yearIndex: nextYear,
      totalYears: st.totalYears,
      annualRateMt,
      budgetRemainingMt,
      gridReliability,
      delayedNotes,
      insights,
      collapsed,
      completed: session.completed,
    });
  } catch (err) {
    console.error('Error in POST /api/carbon-budget-city/step:', err);
    return res.status(500).json({ error: 'Server error advancing city simulation.' });
  }
});

module.exports = router;
