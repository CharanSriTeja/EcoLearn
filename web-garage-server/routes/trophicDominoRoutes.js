const express = require('express');
const router = express.Router();
const auth = require('../middleware/authMiddleware');
const GameSession = require('../models/GameSession');
const webs = require('../data/trophicDomino/webs.json');
const { localize, resolveStartContext } = require('../utils/sessionHelpers');
const { loadLevelData } = require('../utils/levelData');

function clampPop(v) {
  return Math.max(0, Math.min(100, Math.round(v)));
}

function stepCascade(pops, edges, extraDeltas = {}) {
  const next = { ...pops };
  for (const [sp, delta] of Object.entries(extraDeltas)) {
    if (next[sp] !== undefined) next[sp] = clampPop(next[sp] + delta);
  }
  const snapshot = { ...next };
  for (const edge of edges) {
    const preyVal = snapshot[edge.from] ?? 50;
    const predVal = snapshot[edge.to] ?? 50;
    // Bottom-up food scarcity/surplus + top-down grazing pressure
    if (preyVal < 35) {
      next[edge.to] = clampPop(next[edge.to] - 12);
    } else if (preyVal > 72) {
      next[edge.to] = clampPop(next[edge.to] + 6);
    }
    if (predVal < 30) {
      next[edge.from] = clampPop(next[edge.from] + 10);
    }
  }
  return next;
}

function classifyDirection(before, after) {
  const diff = after - before;
  if (diff >= 8) return 'boom';
  if (diff <= -8) return 'crash';
  return 'stable';
}

router.post('/start', auth, async (req, res) => {
  try {
    const ctx = await resolveStartContext(req, res, 'trophic-domino');
    if (!ctx) return;

    const levelData = loadLevelData('trophic-domino', ctx.band, ctx.level);
    const params = levelData?.params || {};
    const web =
      webs.find((w) => w.id === params.webId) ||
      webs.find((w) => w.band === ctx.band) ||
      webs[0];

    let activeSpecies = web.species;
    if (params.nodeLimit && params.nodeLimit < web.species.length) {
      const shockNode = web.species.find((s) => s.id === web.shock.speciesId);
      const others = web.species.filter((s) => s.id !== web.shock.speciesId);
      activeSpecies = shockNode
        ? [shockNode, ...others.slice(0, params.nodeLimit - 1)]
        : web.species.slice(0, params.nodeLimit);
    }
    const activeSpeciesIds = activeSpecies.map((s) => s.id);
    const activeSet = new Set(activeSpeciesIds);
    const activeEdges = web.edges.filter((e) => activeSet.has(e.from) && activeSet.has(e.to));
    const maxInterventions = params.maxInterventions || 2;
    const initialPopulations = Object.fromEntries(activeSpecies.map((s) => [s.id, s.pop]));

    const session = await GameSession.create({
      student: ctx.student._id,
      gameId: 'trophic-domino',
      band: ctx.band,
      topic: 'biodiversity',
      state: {
        level: ctx.level,
        webId: web.id,
        activeSpeciesIds,
        activeEdges,
        maxInterventions,
        initialPopulations,
        currentPopulations: initialPopulations,
        predictionsSubmitted: false,
        predictionAccuracy: 0,
        stabilityPct: 0,
      },
    });

    return res.status(201).json({
      sessionId: session._id,
      band: ctx.band,
      level: ctx.level,
      levelConfig: ctx.levelConfig,
      ruleHint: levelData?.ruleHint || null,
      maxInterventions,
      title: localize(web.title),
      shock: {
        speciesId: web.shock.speciesId,
        description: localize(web.shock.description),
      },
      species: activeSpecies.map((s) => ({
        id: s.id,
        name: localize(s.name),
        icon: s.icon,
        pop: s.pop,
        x: s.x,
        y: s.y,
      })),
      edges: activeEdges,
      interventions: web.interventions.map((iv) => ({
        id: iv.id,
        label: localize(iv.label),
      })),
    });
  } catch (err) {
    console.error('Error in POST /api/trophic-domino/start:', err);
    return res.status(500).json({ error: 'Server error starting Trophic Domino.' });
  }
});

router.post('/predict', auth, async (req, res) => {
  try {
    if (!req.user || req.user.role !== 'student') {
      return res.status(403).json({ error: 'Only students can predict trophic shifts.' });
    }
    const { sessionId, predictions } = req.body || {};
    if (!sessionId || !predictions || typeof predictions !== 'object') {
      return res.status(400).json({ error: 'sessionId and predictions map are required.' });
    }

    const session = await GameSession.findOne({ _id: sessionId, student: req.user.id, gameId: 'trophic-domino' });
    if (!session) return res.status(404).json({ error: 'Session not found.' });
    if (session.state.predictionsSubmitted) {
      return res.status(409).json({ error: 'Predictions already locked for this session.' });
    }

    const web = webs.find((w) => w.id === session.state.webId);
    const activeSpecies = Array.isArray(session.state.activeSpeciesIds)
      ? web.species.filter((s) => session.state.activeSpeciesIds.includes(s.id))
      : web.species;
    const activeEdges = Array.isArray(session.state.activeEdges) ? session.state.activeEdges : web.edges;
    const nonShockSpecies = activeSpecies.filter((s) => s.id !== web.shock.speciesId);

    for (const sp of nonShockSpecies) {
      if (!['boom', 'stable', 'crash'].includes(predictions[sp.id])) {
        return res.status(400).json({ error: `Invalid or missing prediction for "${sp.id}".` });
      }
    }

    // Simulate baseline 2-cycle shock propagation
    const shockDelta = { [web.shock.speciesId]: Math.round((session.state.initialPopulations[web.shock.speciesId] * web.shock.deltaPct) / 100) };
    const cycle1 = stepCascade(session.state.initialPopulations, activeEdges, shockDelta);
    const cycle2 = stepCascade(cycle1, activeEdges, {});

    const actualDirections = {};
    let hits = 0;
    for (const sp of nonShockSpecies) {
      const dir = classifyDirection(session.state.initialPopulations[sp.id], cycle2[sp.id]);
      actualDirections[sp.id] = dir;
      if (predictions[sp.id] === dir) hits += 1;
    }

    const predictionAccuracy = Math.round((hits / nonShockSpecies.length) * 100);
    session.state.predictionsSubmitted = true;
    session.state.predictions = predictions;
    session.state.actualDirections = actualDirections;
    session.state.predictionAccuracy = predictionAccuracy;
    session.state.currentPopulations = cycle2;
    session.markModified('state');
    await session.save();

    return res.json({
      predictionAccuracy,
      hits,
      totalPredicted: nonShockSpecies.length,
      actualDirections,
      cycleTrace: [session.state.initialPopulations, cycle1, cycle2],
      currentPopulations: cycle2,
    });
  } catch (err) {
    console.error('Error in POST /api/trophic-domino/predict:', err);
    return res.status(500).json({ error: 'Server error running shock prediction.' });
  }
});

router.post('/intervene', auth, async (req, res) => {
  try {
    if (!req.user || req.user.role !== 'student') {
      return res.status(403).json({ error: 'Only students can apply interventions.' });
    }
    const { sessionId, interventionIds } = req.body || {};
    if (!sessionId || !Array.isArray(interventionIds) || interventionIds.length < 1) {
      return res.status(400).json({ error: 'Select at least 1 intervention.' });
    }

    const session = await GameSession.findOne({ _id: sessionId, student: req.user.id, gameId: 'trophic-domino' });
    if (!session) return res.status(404).json({ error: 'Session not found.' });
    const maxInterventions = session.state.maxInterventions || 2;
    if (interventionIds.length > maxInterventions) {
      return res.status(400).json({ error: `Select at most ${maxInterventions} intervention(s) on this level.` });
    }
    if (!session.state.predictionsSubmitted) {
      return res.status(400).json({ error: 'Lock in predictions before running interventions.' });
    }
    if (session.completed) return res.status(400).json({ error: 'Session already completed.' });

    const web = webs.find((w) => w.id === session.state.webId);
    const activeSpecies = Array.isArray(session.state.activeSpeciesIds)
      ? web.species.filter((s) => session.state.activeSpeciesIds.includes(s.id))
      : web.species;
    const activeEdges = Array.isArray(session.state.activeEdges) ? session.state.activeEdges : web.edges;
    const uniqueIds = [...new Set(interventionIds)];
    const chosen = uniqueIds.map((id) => web.interventions.find((iv) => iv.id === id));
    if (chosen.some((iv) => !iv)) {
      return res.status(400).json({ error: 'Invalid intervention selection.' });
    }

    let pops = { ...session.state.currentPopulations };
    const trace = [pops];
    for (let c = 0; c < 3; c += 1) {
      const ivEffects = c < chosen.length ? chosen[c].effects : {};
      pops = stepCascade(pops, activeEdges, ivEffects);
      trace.push(pops);
    }

    const healthyCount = activeSpecies.filter((s) => pops[s.id] >= 25 && pops[s.id] <= 90).length;
    const stabilityPct = Math.round((healthyCount / activeSpecies.length) * 100);

    session.state.interventionIds = uniqueIds;
    session.state.finalPopulations = pops;
    session.state.healthyCount = healthyCount;
    session.state.stabilityPct = stabilityPct;
    session.completed = true;
    session.markModified('state');
    await session.save();

    return res.json({
      cycleTrace: trace,
      finalPopulations: pops,
      healthyCount,
      totalSpecies: activeSpecies.length,
      stabilityPct,
      predictionAccuracy: session.state.predictionAccuracy,
    });
  } catch (err) {
    console.error('Error in POST /api/trophic-domino/intervene:', err);
    return res.status(500).json({ error: 'Server error simulating interventions.' });
  }
});

module.exports = router;
