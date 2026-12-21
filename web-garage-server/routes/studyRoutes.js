const express = require('express');
const mongoose = require('mongoose');
const rateLimit = require('express-rate-limit');
const auth = require('../middleware/authMiddleware');
const Student = require('../models/Student');
const StudyChapter = require('../models/StudyChapter');
const StudyCard = require('../models/StudyCard');
const StudyProgress = require('../models/StudyProgress');
const games = require('../config/games');
const studyConfig = require('../config/study');
const { awardPoints } = require('../utils/awardPoints');
const { deriveBand } = require('../utils/studentBand');
const { autoCompleteStudyTasksForStudent } = require('../utils/taskScoring');

const router = express.Router();
const gamesById = new Map(games.map((g) => [g.id, g]));

const studyWriteLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 180,
  standardHeaders: true,
  legacyHeaders: false,
  skip: () => process.env.NODE_ENV === 'test',
  message: { error: 'Too many study requests, please try again shortly.' },
});

function isDraftAllowed() {
  return Boolean(studyConfig.ALLOW_DRAFT_CARDS_FOR_REVIEW);
}

function getCardVisibilityFilter() {
  return isDraftAllowed() ? {} : { status: 'published' };
}

function getChapterVisibilityFilter() {
  return isDraftAllowed() ? {} : { status: 'published' };
}

async function requireStudent(req, res) {
  if (!req.user || req.user.role !== 'student') {
    res.status(403).json({ error: 'Student access required.' });
    return null;
  }
  const student = await Student.findById(req.user.id).select('band educationType grade ecoPoints');
  if (!student) {
    res.status(404).json({ error: 'Student not found.' });
    return null;
  }
  const band = student.band || deriveBand(student.educationType, student.grade) || 'explorer';
  const rawGrade = Number(student.grade);
  const classLevel = Number.isFinite(rawGrade) && rawGrade > 0 ? rawGrade : null;
  return { student, band, classLevel };
}

function getTierRank(chapter, studentClassLevel, studentBand) {
  const priority = studyConfig.CHAPTER_ORDERING_PRIORITY || ['own_class', 'same_band', 'other_bands'];
  let bucket = 'other_bands';
  if (
    chapter.classLevel !== null &&
    chapter.classLevel !== undefined &&
    studentClassLevel !== null &&
    Number(chapter.classLevel) === studentClassLevel
  ) {
    bucket = 'own_class';
  } else if (chapter.band === studentBand) {
    bucket = 'same_band';
  }
  const idx = priority.indexOf(bucket);
  return idx === -1 ? priority.length : idx;
}

function isGameAllowedForBand(gameId, band) {
  if (!gameId) return false;
  const game = gamesById.get(gameId);
  return Boolean(game && game.bands.includes(band));
}

async function findChapterByParam(paramId) {
  const visibility = getChapterVisibilityFilter();
  const ors = [{ documentId: String(paramId) }];
  if (mongoose.isValidObjectId(paramId)) {
    ors.push({ _id: paramId });
  }
  return StudyChapter.findOne({ $or: ors, ...visibility }).lean();
}

async function findVisibleCardByCardId(cardId) {
  const card = await StudyCard.findOne({
    cardId: String(cardId),
    ...getCardVisibilityFilter(),
  }).lean();
  if (!card) return null;

  const chapter = await StudyChapter.findOne({
    _id: card.chapter,
    ...getChapterVisibilityFilter(),
  }).lean();
  if (!chapter) return null;

  return { card, chapter };
}

async function ensureProgressDoc(studentId, chapterId) {
  try {
    return await StudyProgress.findOneAndUpdate(
      { student: studentId, chapter: chapterId },
      { $setOnInsert: { student: studentId, chapter: chapterId, lastCardOrder: 1, cards: [] } },
      { upsert: true, new: true }
    );
  } catch (err) {
    if (err.code === 11000) {
      return StudyProgress.findOne({ student: studentId, chapter: chapterId });
    }
    throw err;
  }
}

async function ensureCardProgressEntry(studentId, chapterId, card) {
  await StudyProgress.updateOne(
    {
      student: studentId,
      chapter: chapterId,
      'cards.cardId': { $ne: card.cardId },
    },
    {
      $push: {
        cards: {
          cardId: card.cardId,
          cardRef: card._id,
          answers: [],
          gradedAttempts: 0,
          accuracy: null,
          completedAt: null,
          pointsAwarded: 0,
        },
      },
    }
  );
}

function summarizeChapterProgress(chapter, visibleCardCount, progressDoc, studentClassLevel, studentBand) {
  const completedCount = progressDoc
    ? (progressDoc.cards || []).filter((c) => Boolean(c.completedAt)).length
    : 0;
  const clampedCompleted = Math.min(completedCount, visibleCardCount);
  const percent =
    visibleCardCount > 0 ? Math.round((clampedCompleted / visibleCardCount) * 100) : 0;

  let progressStatus = 'not_started';
  if (visibleCardCount > 0 && clampedCompleted >= visibleCardCount) {
    progressStatus = 'done';
  } else if (
    clampedCompleted > 0 ||
    (progressDoc && (progressDoc.cards || []).some((c) => (c.answers || []).length > 0))
  ) {
    progressStatus = 'in_progress';
  }

  return {
    id: chapter.documentId,
    _id: chapter._id,
    documentId: chapter.documentId,
    title: chapter.title,
    subject: chapter.subject || '',
    classLevel: chapter.classLevel ?? null,
    band: chapter.band,
    textbook: chapter.textbook || '',
    status: chapter.status,
    cardCount: visibleCardCount,
    publishedCardCount: chapter.publishedCardCount || 0,
    completedCount: clampedCompleted,
    percent,
    estimatedMinutes: visibleCardCount * (studyConfig.ESTIMATED_MINUTES_PER_CARD || 3),
    progressStatus,
    lastCardOrder: progressDoc?.lastCardOrder || 1,
    chapterCompletedAt: progressDoc?.chapterCompletedAt || null,
    chapterBonusAwarded: progressDoc?.chapterBonusAwarded || 0,
    isOwnClass:
      chapter.classLevel !== null &&
      chapter.classLevel !== undefined &&
      studentClassLevel !== null &&
      Number(chapter.classLevel) === studentClassLevel,
    isOwnBand: chapter.band === studentBand,
  };
}

// @route   GET /api/study/chapters/catalog
// @desc    Lightweight chapter list for teachers & students (used in TaskForm study picker)
// @access  Private (Student, Teacher, School Admin)
router.get('/chapters/catalog', auth, async (req, res) => {
  try {
    if (!req.user || !['student', 'teacher', 'school_admin'].includes(req.user.role)) {
      return res.status(403).json({ error: 'Access denied.' });
    }
    const filter = { ...getChapterVisibilityFilter() };
    const chapters = await StudyChapter.find(filter)
      .select('_id documentId title subject classLevel band cardCount status')
      .sort({ classLevel: 1, title: 1 })
      .lean();
    return res.json({ chapters });
  } catch (err) {
    console.error('Error in GET /api/study/chapters/catalog:', err);
    return res.status(500).json({ error: 'Could not load study chapter catalog.' });
  }
});

// @route   GET /api/study/chapters
// @desc    List visible chapters for the student, ordered by class -> band -> others
// @access  Private (Student)
router.get('/chapters', auth, async (req, res) => {
  try {
    const ctx = await requireStudent(req, res);
    if (!ctx) return;

    const chapterFilter = { ...getChapterVisibilityFilter() };
    if (!studyConfig.INCLUDE_OTHER_BANDS) {
      chapterFilter.band = ctx.band;
    }

    const chapters = await StudyChapter.find(chapterFilter).lean();
    if (chapters.length === 0) {
      return res.json({
        band: ctx.band,
        classLevel: ctx.classLevel,
        allowDraftPreview: isDraftAllowed(),
        chapters: [],
      });
    }

    const chapterIds = chapters.map((c) => c._id);
    const cardCountsAgg = await StudyCard.aggregate([
      { $match: { chapter: { $in: chapterIds }, ...getCardVisibilityFilter() } },
      { $group: { _id: '$chapter', count: { $sum: 1 } } },
    ]);
    const countByChapterId = new Map(cardCountsAgg.map((row) => [String(row._id), row.count]));

    const progressDocs = await StudyProgress.find({
      student: ctx.student._id,
      chapter: { $in: chapterIds },
    }).lean();
    const progressByChapterId = new Map(progressDocs.map((p) => [String(p.chapter), p]));

    const list = chapters
      .filter((ch) => (countByChapterId.get(String(ch._id)) || 0) > 0)
      .map((ch) => ({
        chapter: ch,
        tier: getTierRank(ch, ctx.classLevel, ctx.band),
        summary: summarizeChapterProgress(
          ch,
          countByChapterId.get(String(ch._id)) || 0,
          progressByChapterId.get(String(ch._id)) || null,
          ctx.classLevel,
          ctx.band
        ),
      }))
      .sort((a, b) => {
        if (a.tier !== b.tier) return a.tier - b.tier;
        const aClass = a.chapter.classLevel ?? 999;
        const bClass = b.chapter.classLevel ?? 999;
        if (aClass !== bClass) return aClass - bClass;
        return String(a.chapter.title).localeCompare(String(b.chapter.title));
      })
      .map((item) => item.summary);

    return res.json({
      band: ctx.band,
      classLevel: ctx.classLevel,
      allowDraftPreview: isDraftAllowed(),
      chapters: list,
    });
  } catch (err) {
    console.error('Error in GET /api/study/chapters:', err);
    return res.status(500).json({ error: 'Could not load study chapters.' });
  }
});

// @route   GET /api/study/progress
// @desc    Return student's summary study progress for dashboard quick-action card
// @access  Private (Student)
router.get('/progress', auth, async (req, res) => {
  try {
    const ctx = await requireStudent(req, res);
    if (!ctx) return;

    const chapterFilter = { ...getChapterVisibilityFilter() };
    if (!studyConfig.INCLUDE_OTHER_BANDS) {
      chapterFilter.band = ctx.band;
    }

    const chapters = await StudyChapter.find(chapterFilter).lean();
    const chapterIds = chapters.map((c) => c._id);
    const cardCountsAgg = await StudyCard.aggregate([
      { $match: { chapter: { $in: chapterIds }, ...getCardVisibilityFilter() } },
      { $group: { _id: '$chapter', count: { $sum: 1 } } },
    ]);
    const countByChapterId = new Map(cardCountsAgg.map((row) => [String(row._id), row.count]));

    const progressDocs = await StudyProgress.find({
      student: ctx.student._id,
      chapter: { $in: chapterIds },
    })
      .sort({ updatedAt: -1 })
      .lean();
    const progressByChapterId = new Map(progressDocs.map((p) => [String(p.chapter), p]));

    let cardsCompleted = 0;
    let chaptersCompleted = 0;
    let totalStudyPoints = 0;

    for (const doc of progressDocs) {
      totalStudyPoints += doc.chapterBonusAwarded || 0;
      if (doc.chapterCompletedAt) chaptersCompleted += 1;
      for (const c of doc.cards || []) {
        if (c.completedAt) cardsCompleted += 1;
        totalStudyPoints += c.pointsAwarded || 0;
      }
    }

    const summaries = chapters
      .filter((ch) => (countByChapterId.get(String(ch._id)) || 0) > 0)
      .map((ch) => ({
        tier: getTierRank(ch, ctx.classLevel, ctx.band),
        updatedAt: progressByChapterId.get(String(ch._id))?.updatedAt || null,
        summary: summarizeChapterProgress(
          ch,
          countByChapterId.get(String(ch._id)) || 0,
          progressByChapterId.get(String(ch._id)) || null,
          ctx.classLevel,
          ctx.band
        ),
      }));

    const inProgress = summaries
      .filter((s) => s.summary.progressStatus === 'in_progress')
      .sort((a, b) => new Date(b.updatedAt || 0) - new Date(a.updatedAt || 0));

    const notStarted = summaries
      .filter((s) => s.summary.progressStatus === 'not_started')
      .sort((a, b) => a.tier - b.tier);

    const picked = inProgress[0]?.summary || notStarted[0]?.summary || null;
    const continueChapter = picked
      ? {
          documentId: picked.documentId,
          title: picked.title,
          nextOrder: Math.min(picked.lastCardOrder || 1, picked.cardCount),
          completedCount: picked.completedCount,
          cardCount: picked.cardCount,
          percent: picked.percent,
          progressStatus: picked.progressStatus,
        }
      : null;

    return res.json({
      cardsCompleted,
      chaptersCompleted,
      totalStudyPoints,
      availableChapters: summaries.length,
      continueChapter,
    });
  } catch (err) {
    console.error('Error in GET /api/study/progress:', err);
    return res.status(500).json({ error: 'Could not load study progress.' });
  }
});

// @route   GET /api/study/chapters/:id
// @desc    Return chapter details, sanitized cards (no leaked correctIndex/explanation), and progress
// @access  Private (Student)
router.get('/chapters/:id', auth, async (req, res) => {
  try {
    const ctx = await requireStudent(req, res);
    if (!ctx) return;

    const chapter = await findChapterByParam(req.params.id);
    if (!chapter) {
      return res.status(404).json({ error: 'Study chapter not found.' });
    }

    const cards = await StudyCard.find({
      chapter: chapter._id,
      ...getCardVisibilityFilter(),
    })
      .sort({ order: 1 })
      .lean();

    if (cards.length === 0) {
      return res.status(404).json({ error: 'Study chapter has no available cards.' });
    }

    const progressDoc = await StudyProgress.findOne({
      student: ctx.student._id,
      chapter: chapter._id,
    }).lean();

    const progressByCardId = new Map((progressDoc?.cards || []).map((c) => [c.cardId, c]));

    const sanitizedCards = cards.map((card) => {
      const cardProg = progressByCardId.get(card.cardId);
      const answersByIndex = new Map(
        (cardProg?.answers || []).map((a) => [a.questionIndex, a])
      );

      const safeMcqs = (card.mcqs || []).map((mcq, qi) => {
        const storedAnswer = answersByIndex.get(qi);
        if (storedAnswer) {
          return {
            question: mcq.question,
            options: mcq.options,
            userAnswer: {
              selectedIndex: storedAnswer.selectedIndex,
              correct: storedAnswer.correct,
              correctIndex: mcq.correctIndex,
              explanation: mcq.explanation,
            },
          };
        }
        return {
          question: mcq.question,
          options: mcq.options,
        };
      });

      return {
        cardId: card.cardId,
        order: card.order,
        title: card.title,
        hook: card.hook,
        keyIdea: card.keyIdea,
        localExample: card.localExample,
        mcqs: safeMcqs,
        sources: card.sources || [],
        gameId: isGameAllowedForBand(card.gameId, ctx.band) ? card.gameId : null,
        band: card.band,
        reviewed: Boolean(card.reviewed),
        status: card.status,
        version: card.version || 1,
        progress: cardProg
          ? {
              answeredCount: (cardProg.answers || []).length,
              completedAt: cardProg.completedAt || null,
              accuracy: cardProg.accuracy ?? null,
              pointsAwarded: cardProg.pointsAwarded || 0,
            }
          : {
              answeredCount: 0,
              completedAt: null,
              accuracy: null,
              pointsAwarded: 0,
            },
      };
    });

    const suggestedGames = Array.from(
      new Set(
        sanitizedCards
          .map((c) => c.gameId)
          .filter((gid) => isGameAllowedForBand(gid, ctx.band))
      )
    );

    const chapterSummary = summarizeChapterProgress(
      chapter,
      cards.length,
      progressDoc,
      ctx.classLevel,
      ctx.band
    );

    return res.json({
      allowDraftPreview: isDraftAllowed(),
      chapter: {
        ...chapterSummary,
        suggestedGames,
      },
      cards: sanitizedCards,
      progress: {
        lastCardOrder: progressDoc?.lastCardOrder || 1,
        chapterCompletedAt: progressDoc?.chapterCompletedAt || null,
        chapterBonusAwarded: progressDoc?.chapterBonusAwarded || 0,
      },
    });
  } catch (err) {
    console.error('Error in GET /api/study/chapters/:id:', err);
    return res.status(500).json({ error: 'Could not load study chapter.' });
  }
});

// @route   POST /api/study/cards/:cardId/answer
// @desc    Grade one MCQ answer idempotently (records first attempt only)
// @access  Private (Student)
router.post('/cards/:cardId/answer', auth, studyWriteLimiter, async (req, res) => {
  try {
    const ctx = await requireStudent(req, res);
    if (!ctx) return;

    const { questionIndex, selectedIndex } = req.body || {};
    if (!Number.isInteger(questionIndex) || questionIndex < 0) {
      return res.status(400).json({ error: 'questionIndex must be a non-negative integer.' });
    }
    if (!Number.isInteger(selectedIndex) || selectedIndex < 0) {
      return res.status(400).json({ error: 'selectedIndex must be a non-negative integer.' });
    }

    const found = await findVisibleCardByCardId(req.params.cardId);
    if (!found) {
      return res.status(404).json({ error: 'Study card not found.' });
    }
    const { card, chapter } = found;

    if (questionIndex >= (card.mcqs || []).length) {
      return res.status(400).json({ error: 'questionIndex is out of range for this card.' });
    }
    const mcq = card.mcqs[questionIndex];
    if (selectedIndex >= (mcq.options || []).length) {
      return res.status(400).json({ error: 'selectedIndex is out of range for this question.' });
    }

    await ensureProgressDoc(ctx.student._id, chapter._id);
    await ensureCardProgressEntry(ctx.student._id, chapter._id, card);

    const correct = selectedIndex === mcq.correctIndex;
    const updatedDoc = await StudyProgress.findOneAndUpdate(
      {
        student: ctx.student._id,
        chapter: chapter._id,
        cards: {
          $elemMatch: {
            cardId: card.cardId,
            'answers.questionIndex': { $ne: questionIndex },
          },
        },
      },
      {
        $push: {
          'cards.$.answers': {
            questionIndex,
            selectedIndex,
            correct,
            answeredAt: new Date(),
          },
        },
        $inc: { 'cards.$.gradedAttempts': 1 },
        $max: { lastCardOrder: card.order },
      },
      { new: true }
    ).lean();

    if (updatedDoc) {
      return res.json({
        cardId: card.cardId,
        questionIndex,
        selectedIndex,
        correct,
        correctIndex: mcq.correctIndex,
        explanation: mcq.explanation,
        alreadyAnswered: false,
      });
    }

    // Answer already recorded — return stored result without re-grading
    const existingProgress = await StudyProgress.findOne({
      student: ctx.student._id,
      chapter: chapter._id,
    }).lean();
    const cardProg = (existingProgress?.cards || []).find((c) => c.cardId === card.cardId);
    const storedAnswer = (cardProg?.answers || []).find((a) => a.questionIndex === questionIndex);

    return res.json({
      cardId: card.cardId,
      questionIndex,
      selectedIndex: storedAnswer ? storedAnswer.selectedIndex : selectedIndex,
      correct: storedAnswer ? storedAnswer.correct : correct,
      correctIndex: mcq.correctIndex,
      explanation: mcq.explanation,
      alreadyAnswered: true,
    });
  } catch (err) {
    console.error('Error in POST /api/study/cards/:cardId/answer:', err);
    return res.status(500).json({ error: 'Could not submit study answer.' });
  }
});

// @route   POST /api/study/cards/:cardId/complete
// @desc    Complete a card after all MCQs answered; awards points once via ledger + chapter bonus once
// @access  Private (Student)
router.post('/cards/:cardId/complete', auth, studyWriteLimiter, async (req, res) => {
  try {
    const ctx = await requireStudent(req, res);
    if (!ctx) return;

    const found = await findVisibleCardByCardId(req.params.cardId);
    if (!found) {
      return res.status(404).json({ error: 'Study card not found.' });
    }
    const { card, chapter } = found;

    const visibleChapterCards = await StudyCard.find({
      chapter: chapter._id,
      ...getCardVisibilityFilter(),
    })
      .select('cardId order title')
      .sort({ order: 1 })
      .lean();

    const progress = await StudyProgress.findOne({
      student: ctx.student._id,
      chapter: chapter._id,
    }).lean();

    const cardProg = (progress?.cards || []).find((c) => c.cardId === card.cardId);
    const totalMcqs = (card.mcqs || []).length;
    const answeredByIndex = new Map((cardProg?.answers || []).map((a) => [a.questionIndex, a]));

    if (!cardProg || answeredByIndex.size < totalMcqs) {
      return res.status(400).json({
        error: 'Answer all check questions before completing this card.',
      });
    }

    let correctCount = 0;
    for (let i = 0; i < totalMcqs; i += 1) {
      if (!answeredByIndex.has(i)) {
        return res.status(400).json({
          error: 'Answer all check questions before completing this card.',
        });
      }
      if (answeredByIndex.get(i).correct) correctCount += 1;
    }

    const accuracy = totalMcqs > 0 ? Number((correctCount / totalMcqs).toFixed(4)) : 1;
    const potentialPoints = Math.round((studyConfig.MAX_CARD_POINTS || 10) * accuracy);
    const now = new Date();

    // Atomic first-completion lock prevents double-award on concurrent requests
    const claimedCard = await StudyProgress.findOneAndUpdate(
      {
        student: ctx.student._id,
        chapter: chapter._id,
        cards: {
          $elemMatch: {
            cardId: card.cardId,
            completedAt: null,
          },
        },
      },
      {
        $set: {
          'cards.$.completedAt': now,
          'cards.$.accuracy': accuracy,
          'cards.$.pointsAwarded': potentialPoints,
        },
        $max: { lastCardOrder: card.order },
      },
      { new: true }
    ).lean();

    let pointsAwarded = 0;
    let alreadyCompleted = true;

    if (claimedCard) {
      alreadyCompleted = false;
      pointsAwarded = potentialPoints;
      if (pointsAwarded > 0) {
        await awardPoints(ctx.student._id, {
          source: 'study',
          sourceId: card._id,
          points: pointsAwarded,
          meta: {
            cardId: card.cardId,
            documentId: chapter.documentId,
            accuracy,
          },
        });
      }
    }

    const latestProgress =
      claimedCard ||
      (await StudyProgress.findOne({ student: ctx.student._id, chapter: chapter._id }).lean());

    const completedSet = new Set(
      (latestProgress?.cards || []).filter((c) => Boolean(c.completedAt)).map((c) => c.cardId)
    );
    const allVisibleCompleted =
      visibleChapterCards.length > 0 &&
      visibleChapterCards.every((c) => completedSet.has(c.cardId));

    let chapterBonus = 0;
    if (allVisibleCompleted) {
      const claimedChapter = await StudyProgress.findOneAndUpdate(
        {
          student: ctx.student._id,
          chapter: chapter._id,
          chapterCompletedAt: null,
        },
        {
          $set: {
            chapterCompletedAt: now,
            chapterBonusAwarded: studyConfig.CHAPTER_COMPLETION_BONUS || 20,
          },
        },
        { new: true }
      ).lean();

      if (claimedChapter) {
        chapterBonus = studyConfig.CHAPTER_COMPLETION_BONUS || 20;
        if (chapterBonus > 0) {
          await awardPoints(ctx.student._id, {
            source: 'study',
            sourceId: chapter._id,
            points: chapterBonus,
            meta: {
              documentId: chapter.documentId,
              type: 'chapter_bonus',
            },
          });
        }
        await autoCompleteStudyTasksForStudent({
          studentId: ctx.student._id,
          chapterId: chapter._id,
          now,
        });
      }
    }

    const freshStudent = await Student.findById(ctx.student._id).select('ecoPoints').lean();
    const nextVisible = visibleChapterCards.find((c) => c.order > card.order) || null;
    const savedCardState = (latestProgress?.cards || []).find((c) => c.cardId === card.cardId);

    return res.json({
      cardId: card.cardId,
      accuracy: savedCardState?.accuracy ?? accuracy,
      pointsAwarded,
      previousPointsAwarded: savedCardState?.pointsAwarded ?? potentialPoints,
      alreadyCompleted,
      newTotalPoints: freshStudent?.ecoPoints ?? ctx.student.ecoPoints,
      chapterCompleted: allVisibleCompleted,
      chapterBonus,
      totalChapterBonus: latestProgress?.chapterBonusAwarded || chapterBonus,
      nextCard: nextVisible
        ? {
            cardId: nextVisible.cardId,
            order: nextVisible.order,
            title: nextVisible.title,
          }
        : null,
    });
  } catch (err) {
    console.error('Error in POST /api/study/cards/:cardId/complete:', err);
    return res.status(500).json({ error: 'Could not complete study card.' });
  }
});

module.exports = router;
