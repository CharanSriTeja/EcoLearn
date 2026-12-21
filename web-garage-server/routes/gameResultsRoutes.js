const express = require('express');
const router = express.Router();
const auth = require('../middleware/authMiddleware');
const games = require('../config/games');
const Student = require('../models/Student');
const GameResult = require('../models/GameResult');
const QuizSession = require('../models/QuizSession');
const HeadlineSession = require('../models/HeadlineSession');
const GreenwashSession = require('../models/GreenwashSession');
const MatchSession = require('../models/MatchSession');
const GameSession = require('../models/GameSession');
const wasteItems = require('../data/wasteItems.json');
const gardenCrops = require('../data/gardenPlanner/crops.json');
const { awardPoints } = require('../utils/awardPoints');
const { deriveBand } = require('../utils/studentBand');
const { assertLevelUnlocked, recordLevelCompletion } = require('../utils/levelProgress');

const wasteItemsById = new Map(wasteItems.map((item) => [item.id, item]));
const allGardenPlantsById = new Map(
  Object.values(gardenCrops.plants).flat().map((p) => [p.id, p])
);

function isFiniteNumber(value) {
  return typeof value === 'number' && Number.isFinite(value);
}

const SESSION_BACKED_GAMES = new Set([
  'river-forensic',
  'hidden-water',
  'trophic-domino',
  'smog-sleuth',
  'mangrove-shield',
  'carbon-budget-city',
  'monsoon-aquifer',
  'carbon-xray',
]);

async function loadCompletedSystemSession(studentId, gameId, sessionId) {
  if (!sessionId) {
    const err = new Error(`sessionId is required for ${gameId}.`);
    err.statusCode = 400;
    throw err;
  }
  const sysSession = await GameSession.findOne({ _id: sessionId, student: studentId, gameId });
  if (!sysSession) {
    const err = new Error(`${gameId} session not found.`);
    err.statusCode = 404;
    throw err;
  }
  if (!sysSession.completed) {
    const err = new Error(`Complete ${gameId} before submitting.`);
    err.statusCode = 400;
    throw err;
  }
  if (await GameResult.exists({ student: studentId, gameId, sessionId: sysSession._id })) {
    const err = new Error('This session has already been submitted.');
    err.statusCode = 409;
    throw err;
  }
  return sysSession;
}

function getStartOfUtcDay() {
  const now = new Date();
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
}

// @route   POST /api/game-results
// @desc    Validate game result, enforce band/cooldown/runId/server-grading, compute & award points server-side
// @access  Private (Student only)
router.post('/', auth, async (req, res) => {
  try {
    if (!req.user || req.user.role !== 'student') {
      return res.status(403).json({ error: 'Only students can submit game results.' });
    }

    const {
      gameId,
      topic,
      correct,
      total,
      efficiency,
      predictionAccuracy,
      timeTaken,
      runId,
      sessionId,
      answers,
      legacyScore,
      season,
      placements,
      animalsHelped,
      totalAnimals,
      level: requestedLevel,
    } = req.body || {};

    if (typeof gameId !== 'string' || !gameId.trim()) {
      return res.status(400).json({ error: 'gameId is required.' });
    }

    const game = games.find((g) => g.id === gameId.trim());
    if (!game) {
      return res.status(404).json({ error: 'Unknown game.' });
    }

    if (typeof runId !== 'string' || !runId.trim()) {
      return res.status(400).json({ error: 'runId is required.' });
    }
    const normalizedRunId = runId.trim();

    if (topic !== undefined && topic !== null && typeof topic !== 'string') {
      return res.status(400).json({ error: 'topic must be a string.' });
    }

    if (timeTaken !== undefined && timeTaken !== null) {
      if (!isFiniteNumber(timeTaken) || timeTaken < 0) {
        return res.status(400).json({ error: 'timeTaken must be a non-negative number.' });
      }
    }

    const student = await Student.findById(req.user.id);
    if (!student) {
      return res.status(404).json({ error: 'Student not found.' });
    }

    const studentBand = student.band || deriveBand(student.educationType, student.grade) || 'explorer';
    if (!game.bands.includes(studentBand)) {
      return res.status(403).json({
        error: `Game "${game.id}" is not allowed for band "${studentBand}".`,
      });
    }

    const existingRun = await GameResult.findOne({
      student: student._id,
      runId: normalizedRunId,
    });
    if (existingRun) {
      return res.status(409).json({ error: 'Duplicate runId.' });
    }

    if (game.cooldownSeconds > 0) {
      const latestResult = await GameResult.findOne({
        student: student._id,
        gameId: game.id,
      })
        .sort({ createdAt: -1 })
        .select('createdAt');

      if (latestResult) {
        const elapsedMs = Date.now() - latestResult.createdAt.getTime();
        const cooldownMs = game.cooldownSeconds * 1000;
        if (elapsedMs < cooldownMs) {
          return res.status(429).json({
            error: `Cooldown active. Please wait ${Math.ceil((cooldownMs - elapsedMs) / 1000)}s before submitting again.`,
          });
        }
      }
    }

    const maxDailyAwards = game.maxDailyAwards ?? 3;
    const dailyAwardedCount = await GameResult.countDocuments({
      student: student._id,
      gameId: game.id,
      createdAt: { $gte: getStartOfUtcDay() },
      pointsAwarded: { $gt: 0 },
    });
    const dailyCapReached = dailyAwardedCount >= maxDailyAwards;

    let validatedCorrect = 0;
    let validatedTotal = 0;
    let validatedEfficiency = null;
    let validatedPredictionAccuracy = null;
    let validatedMode = null;
    let validatedDateKey = null;
    let validatedSessionId = null;
    let authoritativeLevel = 1;
    let resolvedTopic = topic ? topic.trim() : game.topic;
    let headlineScoringArgs = {};
    let greenwashScoringArgs = {};
    let matchScoringArgs = {};
    let systemScoringArgs = {};
    let oceanScoringArgs = {};

    if (game.id === 'eco-quiz') {
      if (!sessionId) {
        return res.status(400).json({ error: 'sessionId is required for eco-quiz.' });
      }
      const quizSession = await QuizSession.findOne({
        _id: sessionId,
        student: student._id,
      });
      if (!quizSession) {
        return res.status(404).json({ error: 'Quiz session not found.' });
      }
      if (await GameResult.exists({ student: student._id, gameId: 'eco-quiz', sessionId: quizSession._id })) {
        return res.status(409).json({ error: 'This session has already been submitted.' });
      }

      if (quizSession.mode === 'daily') {
        const alreadyAwardedDaily = await GameResult.exists({
          student: student._id,
          gameId: 'eco-quiz',
          mode: 'daily',
          dateKey: quizSession.dateKey,
        });
        if (alreadyAwardedDaily) {
          return res.status(409).json({
            error: 'Daily quiz points can only be awarded once per day.',
          });
        }
      }

      // Recompute correctness strictly from stored session answers
      validatedTotal = quizSession.questions.length;
      validatedCorrect = quizSession.questions.filter((q) => q.correct === true).length;
      validatedMode = quizSession.mode;
      validatedDateKey = quizSession.dateKey || null;
      validatedSessionId = quizSession._id;
      authoritativeLevel = quizSession.level || 1;
      resolvedTopic = quizSession.topic || resolvedTopic;

      if (!quizSession.completed) {
        quizSession.completed = true;
        await quizSession.save();
      }
    } else if (game.id === 'headline-2050') {
      if (!sessionId) {
        return res.status(400).json({ error: 'sessionId is required for headline-2050.' });
      }

      const headlineSession = await HeadlineSession.findOne({
        _id: sessionId,
        student: student._id,
      });
      if (!headlineSession) {
        return res.status(404).json({ error: 'Headline 2050 session not found.' });
      }
      if (!headlineSession.finished) {
        return res.status(400).json({ error: 'Complete the reflection step before submitting.' });
      }
      if (await GameResult.exists({ student: student._id, gameId: 'headline-2050', sessionId: headlineSession._id })) {
        return res.status(409).json({ error: 'This session has already been submitted.' });
      }

      authoritativeLevel = headlineSession.level || 1;
      const hlCfg = games.getLevelConfig('headline-2050', studentBand, authoritativeLevel);
      const healthyMin = hlCfg?.params?.healthyMin ?? 35;
      const healthyMax = hlCfg?.params?.healthyMax ?? 75;
      const meterValues = ['carbon', 'livelihoods', 'water', 'trust'].map(
        (k) => Number(headlineSession.meters?.[k]) || 0
      );
      const healthyMetersCount = meterValues.filter((v) => v >= healthyMin && v <= healthyMax).length;
      const multisolveCount = (headlineSession.history || []).filter((h) => h.isMultisolve).length;

      validatedTotal = headlineSession.cardIds.length;
      validatedCorrect = headlineSession.history.length;
      validatedSessionId = headlineSession._id;
      resolvedTopic = 'climate';
      headlineScoringArgs = {
        yearsReached: headlineSession.history.length,
        totalCards: headlineSession.cardIds.length,
        healthyMetersCount,
        reflectionCorrect: Boolean(headlineSession.reflectionCorrect),
        multisolveCount,
      };
    } else if (game.id === 'greenwash-buster') {
      if (!sessionId) {
        return res.status(400).json({ error: 'sessionId is required for greenwash-buster.' });
      }

      const gwSession = await GreenwashSession.findOne({
        _id: sessionId,
        student: student._id,
      });
      if (!gwSession) {
        return res.status(404).json({ error: 'Greenwash Buster session not found.' });
      }
      if (!gwSession.completed) {
        return res.status(400).json({ error: 'Complete all cases before submitting.' });
      }
      if (await GameResult.exists({ student: student._id, gameId: 'greenwash-buster', sessionId: gwSession._id })) {
        return res.status(409).json({ error: 'This session has already been submitted.' });
      }

      const scoredCases = gwSession.cases.map((c) => ({
        verdictCorrect: Boolean(c.verdictCorrect),
        reasonCorrect: Boolean(c.reasonCorrect),
        openedCount: Array.isArray(c.openedEvidenceIds) ? c.openedEvidenceIds.length : 0,
      }));
      validatedTotal = scoredCases.length;
      validatedCorrect = scoredCases.filter((c) => c.verdictCorrect && c.reasonCorrect).length;
      validatedSessionId = gwSession._id;
      authoritativeLevel = gwSession.level || 1;
      resolvedTopic = 'sustainable-living';
      greenwashScoringArgs = { cases: scoredCases };
    } else if (game.id === 'eco-match') {
      if (!sessionId) {
        return res.status(400).json({ error: 'sessionId is required for eco-match.' });
      }
      const matchSession = await MatchSession.findOne({
        _id: sessionId,
        student: student._id,
      });
      if (!matchSession) {
        return res.status(404).json({ error: 'Eco Match session not found.' });
      }
      if (!matchSession.completed) {
        return res.status(400).json({ error: 'Match all pairs before submitting.' });
      }
      if (await GameResult.exists({ student: student._id, gameId: 'eco-match', sessionId: matchSession._id })) {
        return res.status(409).json({ error: 'This session has already been submitted.' });
      }

      validatedCorrect = matchSession.totalPairs;
      validatedTotal = matchSession.attempts;
      validatedEfficiency = Math.round(
        (matchSession.totalPairs / Math.max(matchSession.totalPairs, matchSession.attempts)) * 100
      );
      validatedSessionId = matchSession._id;
      authoritativeLevel = matchSession.level || 1;
      resolvedTopic = matchSession.topic || game.topic;
      matchScoringArgs = {
        totalPairs: matchSession.totalPairs,
        attempts: matchSession.attempts,
      };
    } else if (SESSION_BACKED_GAMES.has(game.id)) {
      const sysSession = await loadCompletedSystemSession(student._id, game.id, sessionId);
      validatedSessionId = sysSession._id;
      authoritativeLevel = sysSession.state?.level || 1;
      resolvedTopic = sysSession.topic || game.topic;
      const st = sysSession.state || {};
      if (game.id === 'river-forensic') {
        validatedCorrect = st.solved ? 1 : 0;
        validatedTotal = 1;
        validatedEfficiency = st.maxBudget > 0 ? Math.round((st.budgetRemaining / st.maxBudget) * 100) : 0;
        systemScoringArgs = st;
      } else if (game.id === 'hidden-water') {
        validatedCorrect = st.targetsMet ? 1 : 0;
        validatedTotal = 1;
        validatedPredictionAccuracy = st.predictionAccuracy ?? 0;
        validatedEfficiency = st.waterEfficiency ?? 0;
        systemScoringArgs = st;
      } else if (game.id === 'trophic-domino') {
        validatedPredictionAccuracy = st.predictionAccuracy ?? 0;
        validatedEfficiency = st.stabilityPct ?? 0;
        validatedCorrect = st.healthyCount ?? 0;
        validatedTotal = (st.finalPopulations && Object.keys(st.finalPopulations).length) || 1;
        systemScoringArgs = st;
      } else if (game.id === 'smog-sleuth') {
        const ans = Array.isArray(st.answers) ? st.answers : [];
        validatedTotal = ans.length;
        validatedCorrect = ans.filter((a) => a.sourceCorrect && a.interventionCorrect).length;
        systemScoringArgs = { answers: ans };
      } else if (game.id === 'mangrove-shield') {
        validatedTotal = 100;
        validatedCorrect = st.orderScore ?? 0;
        validatedEfficiency = st.survivalPct ?? 0;
        systemScoringArgs = st;
      } else if (game.id === 'carbon-budget-city') {
        validatedCorrect = st.budgetRemainingMt >= 0 && !st.collapsed ? 1 : 0;
        validatedTotal = 1;
        validatedEfficiency = st.gridReliability ?? 0;
        systemScoringArgs = st;
      } else if (game.id === 'monsoon-aquifer') {
        validatedCorrect = !st.collapsed && st.storageGL >= 30 ? 1 : 0;
        validatedTotal = 1;
        validatedPredictionAccuracy = st.predictionAccuracy ?? 0;
        validatedEfficiency = st.farmerResilience ?? 0;
        systemScoringArgs = st;
      } else if (game.id === 'carbon-xray') {
        const resList = Array.isArray(st.results) ? st.results : [];
        validatedTotal = resList.length || 1;
        validatedCorrect = resList.filter((r) => r.hotspotCorrect).length;
        const avgGuess = resList.length
          ? Math.round(resList.reduce((s, r) => s + (r.guessAccuracy || 0), 0) / resList.length)
          : 0;
        validatedPredictionAccuracy = avgGuess;
        systemScoringArgs = { results: resList };
      }
    } else if (game.id === 'ocean-cleanup') {
      let oceanSession = null;
      if (sessionId) {
        oceanSession = await GameSession.findOne({ _id: sessionId, student: student._id, gameId: 'ocean-cleanup' });
        if (!oceanSession) {
          return res.status(404).json({ error: 'ocean-cleanup session not found.' });
        }
        if (await GameResult.exists({ student: student._id, gameId: 'ocean-cleanup', sessionId: oceanSession._id })) {
          return res.status(409).json({ error: 'This session has already been submitted.' });
        }
        validatedSessionId = oceanSession._id;
        authoritativeLevel = oceanSession.state?.level || 1;
      } else {
        const check = await assertLevelUnlocked(student._id, 'ocean-cleanup', studentBand, requestedLevel);
        authoritativeLevel = check.level;
      }
      if (
        !isFiniteNumber(correct) ||
        !isFiniteNumber(total) ||
        !Number.isInteger(correct) ||
        !Number.isInteger(total) ||
        total < 1 ||
        total > 60 ||
        correct < 0 ||
        correct > total
      ) {
        return res.status(400).json({ error: 'Valid trash counts (1..60) required for ocean-cleanup.' });
      }
      const safeTotalLife =
        isFiniteNumber(totalAnimals) && Number.isInteger(totalAnimals) && totalAnimals >= 0 && totalAnimals <= 30
          ? totalAnimals
          : 0;
      const safeHelpedLife =
        isFiniteNumber(animalsHelped) && Number.isInteger(animalsHelped) && animalsHelped >= 0 && animalsHelped <= safeTotalLife
          ? animalsHelped
          : 0;
      const capacityLimit = oceanSession?.state?.capacityLimit || 0;
      const effectiveTrashTotal = capacityLimit > 0 ? Math.min(total, capacityLimit) : total;
      validatedCorrect = Math.min(correct, effectiveTrashTotal);
      validatedTotal = effectiveTrashTotal;
      validatedEfficiency = Math.round(
        ((validatedCorrect / validatedTotal) * 0.65 + (safeTotalLife > 0 ? safeHelpedLife / safeTotalLife : 1) * 0.35) * 100
      );
      resolvedTopic = 'water';
      oceanScoringArgs = { animalsHelped: safeHelpedLife, totalAnimals: safeTotalLife };
      if (oceanSession && !oceanSession.completed) {
        oceanSession.completed = true;
        await oceanSession.save();
      }
    } else if (game.id === 'garden-planner') {
      let gardenSession = null;
      if (sessionId) {
        gardenSession = await GameSession.findOne({ _id: sessionId, student: student._id, gameId: 'garden-planner' });
        if (!gardenSession) {
          return res.status(404).json({ error: 'garden-planner session not found.' });
        }
        if (await GameResult.exists({ student: student._id, gameId: 'garden-planner', sessionId: gardenSession._id })) {
          return res.status(409).json({ error: 'This session has already been submitted.' });
        }
        validatedSessionId = gardenSession._id;
        authoritativeLevel = gardenSession.state?.level || 1;
      } else {
        const check = await assertLevelUnlocked(student._id, 'garden-planner', studentBand, requestedLevel);
        authoritativeLevel = check.level;
      }
      const baseCond = typeof season === 'string' ? gardenCrops.conditions[season] : null;
      if (!baseCond || !Array.isArray(placements) || placements.length !== 9) {
        return res.status(400).json({ error: 'Valid season and 9 garden placements are required.' });
      }
      const allowedSeasons = gardenSession?.state?.allowedSeasons;
      if (Array.isArray(allowedSeasons) && !allowedSeasons.includes(season)) {
        return res.status(400).json({ error: `Season "${season}" is not available on this level.` });
      }
      const shift = gardenSession?.state?.weatherShift || {};
      const cond = {
        water: Math.max(1, Math.min(5, baseCond.water + (Number(shift.waterDelta) || 0))),
        sun: Math.max(1, Math.min(5, baseCond.sun + (Number(shift.sunDelta) || 0))),
        wind: Math.max(1, Math.min(5, baseCond.wind + (Number(shift.windDelta) || 0))),
      };
      let compatSum = 0;
      let wellMatched = 0;
      let totalWaterUsed = 0;
      for (const plantId of placements) {
        const plant = allGardenPlantsById.get(plantId);
        if (!plant) {
          return res.status(400).json({ error: `Unknown garden plant "${plantId}".` });
        }
        totalWaterUsed += plant.water;
        const diff =
          Math.abs(plant.water - cond.water) +
          Math.abs(plant.sun - cond.sun) +
          Math.abs(plant.wind - cond.wind);
        const bedPct = Math.max(0, Math.round((1 - diff / 9) * 100));
        compatSum += bedPct;
        if (diff <= 3) wellMatched += 1;
      }
      let finalEff = Math.round(compatSum / 9);
      const maxWaterUnits = Number(gardenSession?.state?.maxWaterUnits) || 0;
      if (maxWaterUnits > 0 && totalWaterUsed > maxWaterUnits) {
        finalEff = Math.round(finalEff * 0.7);
      }
      if (gardenSession?.state?.requireVariety && new Set(placements).size < 2) {
        finalEff = Math.round(finalEff * 0.75);
      }
      validatedCorrect = wellMatched;
      validatedTotal = 9;
      validatedEfficiency = finalEff;
      resolvedTopic = 'biodiversity';
      if (gardenSession && !gardenSession.completed) {
        gardenSession.completed = true;
        await gardenSession.save();
      }
    } else if (game.id === 'waste-sorting-sprint') {
      let wasteSession = null;
      if (sessionId) {
        wasteSession = await GameSession.findOne({ _id: sessionId, student: student._id, gameId: 'waste-sorting-sprint' });
        if (!wasteSession) {
          return res.status(404).json({ error: 'waste-sorting-sprint session not found.' });
        }
        if (await GameResult.exists({ student: student._id, gameId: 'waste-sorting-sprint', sessionId: wasteSession._id })) {
          return res.status(409).json({ error: 'This session has already been submitted.' });
        }
        validatedSessionId = wasteSession._id;
        authoritativeLevel = wasteSession.state?.level || 1;
      } else {
        const check = await assertLevelUnlocked(student._id, 'waste-sorting-sprint', studentBand, requestedLevel);
        authoritativeLevel = check.level;
      }
      if (!Array.isArray(answers) || answers.length === 0) {
        return res.status(400).json({ error: 'answers array is required for waste-sorting-sprint.' });
      }
      const expectedTotal = wasteSession?.state?.itemIds?.length
        || Math.min(10, wasteItems.filter((item) => item.bands.includes(studentBand)).length);
      if (answers.length !== expectedTotal || (total !== undefined && total !== answers.length)) {
        return res.status(400).json({
          error: `Unexpected total: expected ${expectedTotal} answers for band "${studentBand}".`,
        });
      }

      const sessionItemIds = wasteSession?.state?.itemIds ? new Set(wasteSession.state.itemIds) : null;
      const useThreeObviousBins = wasteSession?.state?.binMode
        ? wasteSession.state.binMode === 'three-obvious'
        : studentBand === 'explorer';
      const requireConditionCheck =
        wasteSession?.state?.checkCondition !== undefined
          ? Boolean(wasteSession.state.checkCondition)
          : studentBand === 'innovator';

      const seenItemIds = new Set();
      let serverCorrect = 0;

      for (const ans of answers) {
        if (!ans || typeof ans.itemId !== 'string' || typeof ans.chosenBin !== 'string') {
          return res.status(400).json({ error: 'Each answer must include itemId and chosenBin.' });
        }
        if (seenItemIds.has(ans.itemId)) {
          return res.status(400).json({ error: 'Duplicate itemId in answers.' });
        }
        if (sessionItemIds && !sessionItemIds.has(ans.itemId)) {
          return res.status(400).json({ error: `Item "${ans.itemId}" is not part of this session.` });
        }
        seenItemIds.add(ans.itemId);

        const item = wasteItemsById.get(ans.itemId);
        if (!item || (!sessionItemIds && !item.bands.includes(studentBand))) {
          return res.status(400).json({ error: `Unknown or invalid itemId "${ans.itemId}".` });
        }

        const expectedBin = useThreeObviousBins ? item.explorerBin : item.bin;
        const binMatches = ans.chosenBin === expectedBin;
        const conditionMatches =
          !requireConditionCheck || !item.condition || ans.chosenCondition === item.condition;

        if (binMatches && conditionMatches) {
          serverCorrect += 1;
        }
      }

      validatedCorrect = serverCorrect;
      validatedTotal = answers.length;
      validatedEfficiency = Math.round((serverCorrect / answers.length) * 100);
      resolvedTopic = 'waste';
      if (wasteSession && !wasteSession.completed) {
        wasteSession.completed = true;
        await wasteSession.save();
      }
    } else {
      if (correct !== undefined || total !== undefined) {
        if (
          !isFiniteNumber(correct) ||
          !isFiniteNumber(total) ||
          !Number.isInteger(correct) ||
          !Number.isInteger(total) ||
          correct < 0 ||
          total < 1 ||
          correct > total
        ) {
          return res.status(400).json({
            error: 'correct and total must be integers with total >= 1 and 0 <= correct <= total.',
          });
        }
        validatedCorrect = correct;
        validatedTotal = total;
      }

      if (efficiency !== undefined && efficiency !== null) {
        if (!isFiniteNumber(efficiency) || efficiency < 0 || efficiency > 100) {
          return res.status(400).json({ error: 'efficiency must be a number between 0 and 100.' });
        }
        validatedEfficiency = efficiency;
      }

      if (predictionAccuracy !== undefined && predictionAccuracy !== null) {
        if (!isFiniteNumber(predictionAccuracy) || predictionAccuracy < 0 || predictionAccuracy > 100) {
          return res.status(400).json({
            error: 'predictionAccuracy must be a number between 0 and 100.',
          });
        }
        validatedPredictionAccuracy = predictionAccuracy;
      }
    }

    const scoringPayload = {
      correct: validatedCorrect,
      total: validatedTotal,
      efficiency: validatedEfficiency ?? 0,
      predictionAccuracy: validatedPredictionAccuracy ?? 0,
      topic: resolvedTopic,
      mode: validatedMode || 'practice',
      ...headlineScoringArgs,
      ...greenwashScoringArgs,
      ...matchScoringArgs,
      ...systemScoringArgs,
      ...oceanScoringArgs,
    };
    const rawPoints = Number(game.scoring(scoringPayload));
    const computedPoints = Number.isFinite(rawPoints)
      ? Math.max(0, Math.min(game.maxPoints, Math.round(rawPoints)))
      : 0;
    const pointsAwarded = dailyCapReached ? 0 : computedPoints;
    const scoreFraction = typeof game.scoreFraction === 'function' ? game.scoreFraction(scoringPayload) : 0;

    let gameResult;
    try {
      gameResult = await GameResult.create({
        student: student._id,
        gameId: game.id,
        topic: resolvedTopic,
        band: studentBand,
        level: authoritativeLevel,
        correct: validatedCorrect,
        total: validatedTotal,
        efficiency: validatedEfficiency,
        predictionAccuracy: validatedPredictionAccuracy,
        runId: normalizedRunId,
        mode: validatedMode,
        dateKey: validatedDateKey,
        sessionId: validatedSessionId,
        pointsAwarded,
      });
    } catch (createErr) {
      if (createErr && createErr.code === 11000) {
        const dupSession =
          createErr.keyPattern?.sessionId || /sessionId/i.test(createErr.message || '');
        return res.status(409).json({
          error: dupSession ? 'This session has already been submitted.' : 'Duplicate runId.',
        });
      }
      throw createErr;
    }

    const progression = await recordLevelCompletion({
      studentId: student._id,
      game,
      band: studentBand,
      level: authoritativeLevel,
      scoreFraction,
      dailyCapReached,
    });

    let newTotalPoints = student.ecoPoints;
    if (pointsAwarded > 0) {
      const awarded = await awardPoints(student._id, {
        source: game.id === 'eco-quiz' ? 'quiz' : 'game',
        sourceId: gameResult._id,
        gameId: game.id,
        points: pointsAwarded,
        meta: {
          runId: normalizedRunId,
          topic: gameResult.topic,
          band: studentBand,
          level: authoritativeLevel,
          ...(validatedMode ? { mode: validatedMode } : {}),
          ...(validatedDateKey ? { dateKey: validatedDateKey } : {}),
        },
      });
      newTotalPoints = awarded.newTotalPoints;
    }

    if (progression.bonusPoints > 0) {
      const bonusAwarded = await awardPoints(student._id, {
        source: 'bonus',
        sourceId: gameResult._id,
        gameId: game.id,
        points: progression.bonusPoints,
        meta: {
          runId: `${normalizedRunId}:bonus`,
          kind: 'level-clear-bonus',
          band: studentBand,
          level: authoritativeLevel,
        },
      });
      newTotalPoints = bonusAwarded.newTotalPoints;
    }

    return res.status(201).json({
      level: progression.level,
      passed: progression.passed,
      stars: progression.stars,
      bestStars: progression.bestStars,
      firstClear: progression.firstClear,
      bonusPoints: progression.bonusPoints,
      unlockedLevel: progression.unlockedLevel,
      pointsAwarded,
      newTotalPoints,
      newBadges: progression.newBadges,
    });
  } catch (err) {
    console.error('Error in POST /api/game-results:', err);
    return res.status(err.statusCode || 500).json({
      error: err.statusCode ? err.message : 'Server error while processing game result.',
    });
  }
});

module.exports = router;
