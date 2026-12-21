const express = require('express');
const router = express.Router();
const auth = require('../middleware/authMiddleware');
const GameSession = require('../models/GameSession');
const scenarios = require('../data/smogSleuth/scenarios.json');
const { localize, shuffle, resolveStartContext } = require('../utils/sessionHelpers');
const { loadLevelData } = require('../utils/levelData');

router.post('/start', auth, async (req, res) => {
  try {
    const ctx = await resolveStartContext(req, res, 'smog-sleuth', ['achiever']);
    if (!ctx) return;

    const levelData = loadLevelData('smog-sleuth', ctx.band, ctx.level);
    let picked = Array.isArray(levelData?.scenarioIds)
      ? levelData.scenarioIds.map((id) => scenarios.find((s) => s.id === id)).filter(Boolean)
      : [];
    if (picked.length === 0) {
      picked = shuffle(scenarios).slice(0, Math.min(3, scenarios.length));
    }

    const session = await GameSession.create({
      student: ctx.student._id,
      gameId: 'smog-sleuth',
      band: ctx.band,
      topic: 'pollution',
      state: {
        level: ctx.level,
        scenarioIds: picked.map((s) => s.id),
        answers: [],
      },
    });

    return res.status(201).json({
      sessionId: session._id,
      band: ctx.band,
      level: ctx.level,
      levelConfig: ctx.levelConfig,
      ruleHint: levelData?.ruleHint || null,
      cases: picked.map((sc) => ({
        id: sc.id,
        illustrative: Boolean(sc.illustrative),
        disclaimer: localize(sc.disclaimer),
        title: localize(sc.title),
        season: sc.season,
        windNote: sc.windNote,
        series: sc.series,
        sources: sc.sources.map((src) => ({ id: src.id, label: localize(src.label) })),
        interventions: sc.interventions.map((iv) => ({ id: iv.id, label: localize(iv.label) })),
      })),
    });
  } catch (err) {
    console.error('Error in POST /api/smog-sleuth/start:', err);
    return res.status(500).json({ error: 'Server error starting Smog Sleuth.' });
  }
});

router.post('/solve', auth, async (req, res) => {
  try {
    if (!req.user || req.user.role !== 'student') {
      return res.status(403).json({ error: 'Only students can solve Smog Sleuth cases.' });
    }
    const { sessionId, scenarioId, sourceId, interventionId } = req.body || {};
    if (!sessionId || !scenarioId || !sourceId || !interventionId) {
      return res.status(400).json({ error: 'sessionId, scenarioId, sourceId, and interventionId are required.' });
    }

    const session = await GameSession.findOne({ _id: sessionId, student: req.user.id, gameId: 'smog-sleuth' });
    if (!session) return res.status(404).json({ error: 'Session not found.' });
    if (!session.state.scenarioIds.includes(scenarioId)) {
      return res.status(404).json({ error: 'Scenario not in this session.' });
    }
    if (session.state.answers.some((a) => a.scenarioId === scenarioId)) {
      return res.status(409).json({ error: 'Scenario already solved.' });
    }

    const sc = scenarios.find((item) => item.id === scenarioId);
    const sourceCorrect = sourceId === sc.correctSourceId;
    const interventionCorrect = interventionId === sc.correctInterventionId;

    session.state.answers.push({
      scenarioId,
      sourceId,
      interventionId,
      sourceCorrect,
      interventionCorrect,
    });
    if (session.state.answers.length >= session.state.scenarioIds.length) {
      session.completed = true;
    }
    session.markModified('state');
    await session.save();

    return res.json({
      scenarioId,
      sourceCorrect,
      interventionCorrect,
      expectedSourceId: sc.correctSourceId,
      expectedInterventionId: sc.correctInterventionId,
      explanation: localize(sc.explanation),
      completed: session.completed,
    });
  } catch (err) {
    console.error('Error in POST /api/smog-sleuth/solve:', err);
    return res.status(500).json({ error: 'Server error grading Smog Sleuth case.' });
  }
});

module.exports = router;
