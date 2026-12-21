const express = require('express');
const router = express.Router();
const auth = require('../middleware/authMiddleware');
const Question = require('../models/Question');
const { QUIZ_TOPICS } = Question;
const QuizSession = require('../models/QuizSession');
const Student = require('../models/Student');
const GameResult = require('../models/GameResult');
const { deriveBand } = require('../utils/studentBand');
const { ragRequest } = require('../utils/ragClient');
const { assertLevelUnlocked } = require('../utils/levelProgress');
const { loadLevelData } = require('../utils/levelData');
const games = require('../config/games');

function localizeField(field) {
  const en = field?.en || '';
  return {
    en,
    te: field?.te || en,
    hi: field?.hi || en,
  };
}

function sanitizeQuestionForClient(question) {
  return {
    _id: question._id,
    text: localizeField(question.text),
    options: (question.options || []).map(localizeField),
    topic: question.topic,
    subtopic: question.subtopic || '',
    difficulty: question.difficulty || 1,
  };
}

function hashString(str) {
  let hash = 2166136261;
  for (let i = 0; i < str.length; i += 1) {
    hash ^= str.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function seededShuffle(items, seedStr) {
  const arr = [...items];
  let seed = hashString(seedStr) || 1;
  for (let i = arr.length - 1; i > 0; i -= 1) {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    const j = seed % (i + 1);
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function shuffleArray(items) {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function interleaveByTopic(items) {
  const buckets = new Map();
  for (const item of items) {
    const key = item.topic || 'general';
    if (!buckets.has(key)) buckets.set(key, []);
    buckets.get(key).push(item);
  }
  const result = [];
  let added = true;
  while (added) {
    added = false;
    for (const queue of buckets.values()) {
      if (queue.length > 0) {
        result.push(queue.shift());
        added = true;
      }
    }
  }
  return result;
}

async function generateAndPersistQuestions({ band, grade, topic, count = 5, excludeQuestions = [] }) {
  const data = await ragRequest('/quiz/generate', {
    method: 'POST',
    body: {
      band,
      grade: grade || null,
      topic: topic || 'mixed',
      count,
      exclude_questions: excludeQuestions,
    },
    timeoutMs: Number(process.env.RAG_TIMEOUT_MS) || 35000,
  });

  const candidates = Array.isArray(data?.questions) ? data.questions : [];
  const insertedDocs = [];

  for (const item of candidates) {
    const normalizedText = (item?.text?.en || '').trim();
    if (!normalizedText) continue;

    const existing = await Question.findOne({ 'text.en': normalizedText }).select('_id');
    if (existing) continue;

    try {
      const created = await Question.create({
        text: { en: normalizedText },
        options: item.options,
        correctIndex: item.correctIndex,
        explanation: item.explanation,
        topic: item.topic,
        subtopic: item.subtopic || '',
        bands: Array.isArray(item.bands) && item.bands.length ? item.bands : [band],
        difficulty: item.difficulty || 1,
        source: item.source || 'EcoLearn-RAG',
        reviewed: true,
      });
      insertedDocs.push(created);
    } catch (err) {
      if (err.code !== 11000) {
        console.warn('Skipped invalid generated question:', err.message);
      }
    }
  }

  return insertedDocs;
}

// @route   GET /api/quiz/session?mode=daily|practice|lives&topic=...
// @desc    Create a quiz session for the logged-in student (reviewed questions only, no answers leaked)
// @access  Private (Student only)
router.get('/session', auth, async (req, res) => {
  try {
    if (!req.user || req.user.role !== 'student') {
      return res.status(403).json({ error: 'Only students can start a quiz session.' });
    }

    const mode = String(req.query.mode || 'practice').trim().toLowerCase();
    if (!['daily', 'practice', 'lives'].includes(mode)) {
      return res.status(400).json({ error: 'Invalid mode. Use daily, practice, or lives.' });
    }

    const rawTopic = typeof req.query.topic === 'string' ? req.query.topic.trim() : '';
    const topicFilter = rawTopic && rawTopic !== 'all' ? rawTopic : '';
    if (topicFilter && !QUIZ_TOPICS.includes(topicFilter)) {
      return res.status(400).json({ error: 'Invalid quiz topic.' });
    }

    const student = await Student.findById(req.user.id);
    if (!student) {
      return res.status(404).json({ error: 'Student not found.' });
    }

    const band = student.band || deriveBand(student.educationType, student.grade) || 'explorer';
    let level = 1;
    try {
      const check = await assertLevelUnlocked(student._id, 'eco-quiz', band, req.query.level);
      level = check.level;
    } catch (lvlErr) {
      return res.status(lvlErr.statusCode || 400).json({ error: lvlErr.message });
    }
    const levelConfig = games.getLevelConfig('eco-quiz', band, level);
    const levelData = loadLevelData('eco-quiz', band, level);
    const levelParams = levelData?.params || levelConfig?.params || {};
    const effectiveMode = mode !== 'daily' && levelParams.lives > 0 ? 'lives' : mode;
    const dateKey = new Date().toISOString().slice(0, 10);

    const query = {
      reviewed: true,
      bands: band,
    };
    if (effectiveMode !== 'daily' && topicFilter) {
      query.topic = topicFilter;
    }

    let pool = await Question.find(query).sort({ _id: 1 });
    if (effectiveMode !== 'daily' && Array.isArray(levelParams.difficulties) && levelParams.difficulties.length > 0) {
      const diffFiltered = pool.filter((q) => levelParams.difficulties.includes(q.difficulty || 1));
      if (diffFiltered.length >= 5) {
        pool = diffFiltered;
      }
    }

    let selected = [];
    if (effectiveMode === 'daily') {
      if (pool.length === 0) {
        return res.status(404).json({ error: 'No reviewed questions available for this band/topic.' });
      }
      // Deterministic 5 questions per band per calendar day
      selected = seededShuffle(pool, `${dateKey}:${band}`).slice(0, Math.min(5, pool.length));
    } else {
      const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
      const allSessions = await QuizSession.find({
        student: student._id,
      }).select('questions createdAt');

      const allPlayedIds = new Set();
      const recentCorrectIds = new Set();
      for (const s of allSessions) {
        const isWithinSevenDays = s.createdAt && s.createdAt >= sevenDaysAgo;
        for (const qEntry of s.questions || []) {
          if (!qEntry.question) continue;
          const qId = String(qEntry.question);
          if (qEntry.answeredAt !== null) {
            allPlayedIds.add(qId);
          }
          if (isWithinSevenDays && qEntry.correct === true) {
            recentCorrectIds.add(qId);
          }
        }
      }

      const unplayedCount = pool.filter((q) => !allPlayedIds.has(String(q._id))).length;
      if (pool.length === 0 || unplayedCount === 0) {
        try {
          const generatedDocs = await generateAndPersistQuestions({
            band,
            grade: student.grade,
            topic: topicFilter || 'mixed',
            count: 5,
            excludeQuestions: pool.slice(0, 25).map((q) => q.text?.en).filter(Boolean),
          });
          if (generatedDocs.length > 0) {
            pool = [...pool, ...generatedDocs];
          }
        } catch (genErr) {
          console.warn('Auto quiz generation unavailable, using existing pool if present:', genErr.message);
        }
      }

      if (pool.length === 0) {
        return res.status(404).json({ error: 'No reviewed questions available for this band/topic.' });
      }

      const targetCount = Math.min(levelParams.questionCount || 10, pool.length);

      // Find student's low-accuracy topics from recent GameResult records
      const recentResults = await GameResult.find({
        student: student._id,
        total: { $gt: 0 },
      })
        .sort({ createdAt: -1 })
        .limit(30)
        .select('topic correct total');

      const topicStats = {};
      for (const r of recentResults) {
        if (!r.topic) continue;
        if (!topicStats[r.topic]) {
          topicStats[r.topic] = { correct: 0, total: 0 };
        }
        topicStats[r.topic].correct += r.correct || 0;
        topicStats[r.topic].total += r.total || 0;
      }

      const lowAccuracyTopics = new Set(
        Object.entries(topicStats)
          .filter(([, s]) => s.total > 0 && s.correct / s.total < 0.7)
          .map(([t]) => t)
      );

      const unplayedLowAccuracy = [];
      const unplayedOther = [];
      const playedNotRecentCorrect = [];
      const recentCorrectBucket = [];

      for (const q of pool) {
        const qId = String(q._id);
        const isPlayed = allPlayedIds.has(qId);
        if (!isPlayed) {
          if (lowAccuracyTopics.has(q.topic)) {
            unplayedLowAccuracy.push(q);
          } else {
            unplayedOther.push(q);
          }
        } else if (recentCorrectIds.has(qId)) {
          recentCorrectBucket.push(q);
        } else {
          playedNotRecentCorrect.push(q);
        }
      }

      // Prioritize brand-new unplayed questions first, then missed/older, then recent-correct fallback
      const ordered = [
        ...shuffleArray(unplayedLowAccuracy),
        ...shuffleArray(unplayedOther),
        ...shuffleArray(playedNotRecentCorrect),
        ...shuffleArray(recentCorrectBucket),
      ];
      const prioritized = levelParams.requireMixedTopics ? interleaveByTopic(ordered) : ordered;
      selected = prioritized.slice(0, targetCount);
    }

    const initialLives = effectiveMode === 'lives' ? (levelParams.lives || 3) : 0;

    const session = await QuizSession.create({
      student: student._id,
      mode: effectiveMode,
      band,
      level,
      topic: topicFilter || 'mixed',
      dateKey: effectiveMode === 'daily' ? dateKey : null,
      questions: selected.map((q) => ({ question: q._id })),
      livesRemaining: initialLives,
      completed: false,
    });

    const dailyAlreadyAwarded =
      effectiveMode === 'daily'
        ? Boolean(
            await GameResult.exists({
              student: student._id,
              gameId: 'eco-quiz',
              mode: 'daily',
              dateKey,
            })
          )
        : false;

    return res.status(200).json({
      sessionId: session._id,
      mode: effectiveMode,
      band,
      level,
      levelConfig,
      ruleHint: levelData?.ruleHint || null,
      hintsAllowed: levelParams.hintsAllowed !== false,
      topic: session.topic,
      livesRemaining: session.livesRemaining,
      dailyAlreadyAwarded,
      questions: selected.map(sanitizeQuestionForClient),
    });
  } catch (err) {
    console.error('Error in GET /api/quiz/session:', err);
    return res.status(500).json({ error: 'Server error while starting quiz session.' });
  }
});

// @route   POST /api/quiz/answer
// @desc    Grade a single answer inside a QuizSession without exposing answers beforehand
// @access  Private (Student only)
router.post('/answer', auth, async (req, res) => {
  try {
    if (!req.user || req.user.role !== 'student') {
      return res.status(403).json({ error: 'Only students can submit quiz answers.' });
    }

    const { sessionId, questionId, selectedIndex } = req.body || {};
    if (!sessionId || !questionId) {
      return res.status(400).json({ error: 'sessionId and questionId are required.' });
    }
    if (typeof selectedIndex !== 'number' || !Number.isInteger(selectedIndex) || selectedIndex < 0) {
      return res.status(400).json({ error: 'selectedIndex must be a non-negative integer.' });
    }

    const session = await QuizSession.findOne({ _id: sessionId, student: req.user.id });
    if (!session) {
      return res.status(404).json({ error: 'Quiz session not found.' });
    }
    if (session.completed) {
      return res.status(400).json({ error: 'Quiz session is already completed.' });
    }
    if (session.mode === 'lives' && session.livesRemaining <= 0) {
      return res.status(400).json({ error: 'No lives remaining in this session.' });
    }

    const sessionEntry = session.questions.find(
      (entry) => String(entry.question) === String(questionId)
    );
    if (!sessionEntry) {
      return res.status(404).json({ error: 'Question not found in this quiz session.' });
    }
    if (sessionEntry.answeredAt !== null) {
      return res.status(409).json({ error: 'Question has already been answered.' });
    }

    const question = await Question.findById(questionId);
    if (!question) {
      return res.status(404).json({ error: 'Question not found.' });
    }
    if (selectedIndex >= question.options.length) {
      return res.status(400).json({ error: 'selectedIndex is out of range.' });
    }

    const isCorrect = selectedIndex === question.correctIndex;
    sessionEntry.selectedIndex = selectedIndex;
    sessionEntry.correct = isCorrect;
    sessionEntry.answeredAt = new Date();

    if (session.mode === 'lives' && !isCorrect) {
      session.livesRemaining = Math.max(0, session.livesRemaining - 1);
    }

    const allAnswered = session.questions.every((entry) => entry.answeredAt !== null);
    if (allAnswered || (session.mode === 'lives' && session.livesRemaining <= 0)) {
      session.completed = true;
    }

    await session.save();

    return res.status(200).json({
      correct: isCorrect,
      correctIndex: question.correctIndex,
      explanation: localizeField(question.explanation),
      livesRemaining: session.livesRemaining,
      completed: session.completed,
    });
  } catch (err) {
    console.error('Error in POST /api/quiz/answer:', err);
    return res.status(500).json({ error: 'Server error while grading answer.' });
  }
});

module.exports = router;
