const express = require('express');
const mongoose = require('mongoose');
const auth = require('../middleware/authMiddleware');
const tasksConfig = require('../config/tasks');
const Submission = require('../models/Submission');
const Task = require('../models/Task');
const Class = require('../models/Class');
const Student = require('../models/Student');
const TaskPhoto = require('../models/TaskPhoto');
const {
  isStudentAssignedToTask,
  buildAndValidateSubmissionPayload,
  awardTaskPointsOnce,
} = require('../utils/taskScoring');

const router = express.Router();

async function resolveSubmissionAccess(req, submission) {
  if (!req.user) return { allowed: false };
  if (req.user.role === 'student') {
    return {
      allowed: String(submission.student) === String(req.user.id),
      readOnly: true,
    };
  }
  if (req.user.role === 'teacher') {
    const cls = await Class.findOne({ _id: submission.class, teacher: req.user.id }).select('_id').lean();
    return { allowed: Boolean(cls), readOnly: false };
  }
  if (req.user.role === 'school_admin') {
    const cls = await Class.findById(submission.class).select('schoolName').lean();
    const sameSchool =
      Boolean(cls && req.user.schoolName) &&
      String(cls.schoolName).trim().toLowerCase() === String(req.user.schoolName).trim().toLowerCase();
    return { allowed: sameSchool, readOnly: true };
  }
  return { allowed: false };
}

// @route   GET /api/submissions
// @desc    Teacher review queue (filtered by classId, taskId, status; sorted oldest-first)
// @access  Private (Teacher or Read-Only School Admin)
router.get('/', auth, async (req, res) => {
  try {
    if (!req.user || (req.user.role !== 'teacher' && req.user.role !== 'school_admin')) {
      return res.status(403).json({ error: 'Teacher or school admin access required.' });
    }

    let allowedClassIds = [];
    if (req.user.role === 'teacher') {
      const classes = await Class.find({ teacher: req.user.id }).select('_id').lean();
      allowedClassIds = classes.map((c) => c._id);
    } else {
      const schoolRegex = new RegExp(`^${String(req.user.schoolName || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i');
      const classes = await Class.find({ schoolName: schoolRegex }).select('_id').lean();
      allowedClassIds = classes.map((c) => c._id);
    }

    if (allowedClassIds.length === 0) {
      return res.json([]);
    }

    const filter = { class: { $in: allowedClassIds } };
    if (req.query.classId) {
      if (!mongoose.isValidObjectId(req.query.classId)) {
        return res.status(400).json({ error: 'Invalid classId filter.' });
      }
      if (!allowedClassIds.some((id) => String(id) === String(req.query.classId))) {
        return res.status(403).json({ error: 'You do not have access to this class.' });
      }
      filter.class = req.query.classId;
    }
    if (req.query.taskId) {
      if (!mongoose.isValidObjectId(req.query.taskId)) {
        return res.status(400).json({ error: 'Invalid taskId filter.' });
      }
      filter.task = req.query.taskId;
    }
    if (req.query.status) {
      if (req.query.status === 'submitted') {
        filter.status = { $in: ['submitted', 'pending'] };
      } else if (req.query.status === 'approved') {
        filter.status = { $in: ['approved', 'reviewed'] };
      } else if (req.query.status === 'returned') {
        filter.status = { $in: ['returned', 'rejected'] };
      }
    }

    const submissions = await Submission.find(filter)
      .populate('student', '_id name email grade band')
      .populate('task', '_id title description instructions answerType config dueDate points allowLate classId')
      .populate('class', '_id name')
      .sort({ submittedDate: 1, createdAt: 1 })
      .lean();

    return res.json(submissions);
  } catch (err) {
    console.error('Error in GET /api/submissions:', err);
    return res.status(500).json({ error: 'Failed to load submissions.' });
  }
});

// @route   GET /api/submissions/mine/:taskId
// @desc    Student's own submission for a task
// @access  Private (Student)
router.get('/mine/:taskId', auth, async (req, res) => {
  try {
    if (!req.user || req.user.role !== 'student') {
      return res.status(403).json({ error: 'Student access required.' });
    }
    if (!mongoose.isValidObjectId(req.params.taskId)) {
      return res.status(400).json({ error: 'Invalid taskId.' });
    }
    const sub = await Submission.findOne({
      task: req.params.taskId,
      student: req.user.id,
    }).lean();
    if (!sub) {
      return res.status(404).json({ error: 'No submission found for this task.' });
    }
    return res.json(sub);
  } catch (err) {
    console.error('Error in GET /api/submissions/mine/:taskId:', err);
    return res.status(500).json({ error: 'Failed to load submission.' });
  }
});

// @route   GET /api/submissions/:id
// @desc    Get single submission details with strict ownership check
// @access  Private (Submitting Student, Class Teacher, or Read-Only Admin)
router.get('/:id', auth, async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ error: 'Invalid submission id.' });
    }
    const submission = await Submission.findById(req.params.id)
      .populate('student', '_id name email grade band')
      .populate('task', '_id title description instructions answerType config dueDate points allowLate classId')
      .populate('class', '_id name')
      .lean();
    if (!submission) {
      return res.status(404).json({ error: 'Submission not found.' });
    }

    const access = await resolveSubmissionAccess(req, submission);
    if (!access.allowed) {
      return res.status(403).json({ error: 'Access denied for this submission.' });
    }
    return res.json(submission);
  } catch (err) {
    console.error('Error in GET /api/submissions/:id:', err);
    return res.status(500).json({ error: 'Failed to load submission.' });
  }
});

// @route   POST /api/submissions
// @desc    Student creates initial submission for a task (auto-grades choice & study)
// @access  Private (Student Only)
router.post('/', auth, async (req, res) => {
  try {
    if (!req.user || req.user.role !== 'student') {
      return res.status(403).json({ error: 'Only students can submit task answers.' });
    }

    const { taskId } = req.body || {};
    if (!mongoose.isValidObjectId(taskId)) {
      return res.status(400).json({ error: 'Valid taskId is required.' });
    }

    const [task, student] = await Promise.all([
      Task.findById(taskId),
      Student.findById(req.user.id).select('_id classId ecoPoints').lean(),
    ]);

    if (!task) return res.status(404).json({ error: 'Task not found.' });
    if (!student) return res.status(404).json({ error: 'Student not found.' });
    if (!isStudentAssignedToTask(task, student)) {
      return res.status(403).json({ error: 'You are not assigned to this task.' });
    }
    if (task.status !== 'published') {
      return res.status(400).json({ error: 'This task is not accepting submissions.' });
    }

    const now = new Date();
    const isLate = now > new Date(task.dueDate);
    if (isLate && !task.allowLate) {
      return res.status(400).json({ error: 'The due date has passed and late submissions are not accepted.' });
    }

    const existing = await Submission.findOne({ task: task._id, student: student._id });
    if (existing) {
      return res.status(409).json({
        error: 'You already submitted this task. Use resubmit if the teacher returned it.',
      });
    }

    const validated = await buildAndValidateSubmissionPayload(task, req.body, {
      studentId: student._id,
      now,
    });

    const answerType = task.answerType || 'text';
    const isAutoChoice = answerType === 'choice';
    const isAutoStudy = answerType === 'study';

    let initialStatus = 'submitted';
    let scorePercent = null;
    let choiceCorrect = null;
    let computedAutoPoints = 0;

    if (isAutoChoice) {
      initialStatus = 'approved';
      choiceCorrect = validated.payload.selectedIndex === task.config?.correctIndex;
      scorePercent = choiceCorrect ? 100 : 0;
      computedAutoPoints = choiceCorrect ? task.points : 0;
    } else if (isAutoStudy) {
      initialStatus = 'approved';
      scorePercent = 100;
      computedAutoPoints = task.points;
    }

    const attemptRecord = {
      payload: validated.payload,
      submittedAt: now,
      isLate,
      action: initialStatus,
      teacherFeedback: isAutoChoice
        ? (task.config?.explanation || (choiceCorrect ? 'Correct answer.' : 'Incorrect answer.'))
        : isAutoStudy
          ? 'Automatically verified from completed study chapter.'
          : '',
      reviewedAt: isAutoChoice || isAutoStudy ? now : null,
      scorePercent,
      pointsAwarded: isAutoChoice || isAutoStudy ? computedAutoPoints : null,
    };

    let createdSub;
    try {
      createdSub = await Submission.create({
        task: task._id,
        student: student._id,
        class: task.classId,
        answerType,
        payload: validated.payload,
        content: validated.contentSummary,
        status: initialStatus,
        attempts: [attemptRecord],
        isLate,
        scorePercent,
        pointsAwarded: 0,
        teacherFeedback: attemptRecord.teacherFeedback,
        reviewedAt: attemptRecord.reviewedAt,
        submittedDate: now,
        aiCheck: null,
      });
    } catch (err) {
      if (err.code === 11000) {
        return res.status(409).json({ error: 'Duplicate submission prevented.' });
      }
      throw err;
    }

    if (validated.photoIdsToBind.length > 0) {
      await TaskPhoto.updateMany(
        { _id: { $in: validated.photoIdsToBind }, student: student._id },
        { $set: { submission: createdSub._id } }
      );
    }

    await Class.findByIdAndUpdate(task.classId, {
      $addToSet: { submissions: createdSub._id },
    });

    let newTotalPoints = student.ecoPoints ?? 0;
    let pointsAwarded = 0;
    if (isAutoChoice || isAutoStudy) {
      const awardRes = await awardTaskPointsOnce({
        submissionId: createdSub._id,
        studentId: student._id,
        taskId: task._id,
        points: computedAutoPoints,
        meta: { answerType, scorePercent },
      });
      pointsAwarded = awardRes.points;
      if (awardRes.newTotalPoints !== null) {
        newTotalPoints = awardRes.newTotalPoints;
      }
      createdSub = await Submission.findById(createdSub._id).lean();
    } else {
      createdSub = createdSub.toObject();
    }

    return res.status(201).json({
      submission: createdSub,
      pointsAwarded,
      newTotalPoints,
      ...(isAutoChoice
        ? {
            grading: {
              correct: choiceCorrect,
              correctIndex: task.config?.correctIndex,
              explanation: task.config?.explanation || '',
            },
          }
        : {}),
    });
  } catch (err) {
    if (err.statusCode) {
      return res.status(err.statusCode).json({ error: err.message });
    }
    console.error('Error in POST /api/submissions:', err);
    return res.status(500).json({ error: 'Server error saving submission.' });
  }
});

// @route   PUT /api/submissions/:id/resubmit
// @desc    Student edits and resubmits a returned submission (preserves attempt history & feedback)
// @access  Private (Submitting Student Only)
router.put('/:id/resubmit', auth, async (req, res) => {
  try {
    if (!req.user || req.user.role !== 'student') {
      return res.status(403).json({ error: 'Only students can resubmit tasks.' });
    }
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ error: 'Invalid submission id.' });
    }

    const submission = await Submission.findById(req.params.id);
    if (!submission) return res.status(404).json({ error: 'Submission not found.' });
    if (String(submission.student) !== String(req.user.id)) {
      return res.status(403).json({ error: 'You do not own this submission.' });
    }
    if (submission.status !== 'returned' && submission.status !== 'rejected') {
      return res.status(400).json({ error: 'Only returned submissions can be edited and resubmitted.' });
    }

    const task = await Task.findById(submission.task).lean();
    if (!task) return res.status(404).json({ error: 'Task not found.' });
    if (task.status !== 'published') {
      return res.status(400).json({ error: 'This task is no longer accepting submissions.' });
    }
    if (task.resubmitAllowed === false) {
      return res.status(400).json({ error: 'Resubmission is disabled for this task.' });
    }

    const now = new Date();
    const isLate = now > new Date(task.dueDate);
    if (isLate && !task.allowLate) {
      return res.status(400).json({ error: 'The due date has passed and late resubmissions are not accepted.' });
    }

    const validated = await buildAndValidateSubmissionPayload(task, req.body, {
      studentId: submission.student,
      submissionId: submission._id,
      now,
    });

    submission.payload = validated.payload;
    submission.content = validated.contentSummary;
    submission.status = 'submitted';
    submission.isLate = isLate;
    submission.submittedDate = now;
    submission.attempts.push({
      payload: validated.payload,
      submittedAt: now,
      isLate,
      action: 'submitted',
      teacherFeedback: '',
      reviewedAt: null,
      scorePercent: null,
      pointsAwarded: null,
    });

    await submission.save();

    if (validated.photoIdsToBind.length > 0) {
      await TaskPhoto.updateMany(
        { _id: { $in: validated.photoIdsToBind }, student: submission.student },
        { $set: { submission: submission._id } }
      );
    }

    return res.json({ submission });
  } catch (err) {
    if (err.statusCode) {
      return res.status(err.statusCode).json({ error: err.message });
    }
    console.error('Error in PUT /api/submissions/:id/resubmit:', err);
    return res.status(500).json({ error: 'Server error resubmitting task.' });
  }
});

async function handleApproveSubmission(req, res, subId, rawScorePercent, rawFeedback = '') {
  if (!req.user || req.user.role !== 'teacher') {
    return res.status(403).json({ error: 'Only teachers can approve submissions.' });
  }
  if (!mongoose.isValidObjectId(subId)) {
    return res.status(400).json({ error: 'Invalid submission id.' });
  }

  const pct = rawScorePercent === undefined || rawScorePercent === null || rawScorePercent === ''
    ? 100
    : Number(rawScorePercent);
  const step = tasksConfig.SCORE_STEP_PERCENT || 10;
  if (!Number.isInteger(pct) || pct < 0 || pct > 100 || pct % step !== 0) {
    return res.status(400).json({
      error: `scorePercent must be an integer between 0 and 100 in steps of ${step}.`,
    });
  }

  const existing = await Submission.findById(subId);
  if (!existing) {
    return res.status(404).json({ error: 'Submission not found.' });
  }

  const cls = await Class.findOne({ _id: existing.class, teacher: req.user.id }).select('_id').lean();
  if (!cls) {
    return res.status(403).json({ error: 'You do not teach this class.' });
  }

  const task = await Task.findById(existing.task).lean();
  if (!task) {
    return res.status(404).json({ error: 'Associated task not found.' });
  }

  const now = new Date();
  const cleanFeedback = String(rawFeedback || '').trim();
  const computedPoints = Math.round((task.points * pct) / 100);

  // Atomic state lock prevents double approval/award under concurrent teacher clicks
  const locked = await Submission.findOneAndUpdate(
    { _id: existing._id, status: { $nin: ['approved', 'reviewed'] } },
    {
      $set: {
        status: 'approved',
        scorePercent: pct,
        teacherFeedback: cleanFeedback,
        feedback: cleanFeedback,
        reviewedAt: now,
        reviewedBy: req.user.id,
      },
      $push: {
        attempts: {
          payload: existing.payload,
          submittedAt: existing.submittedDate || existing.createdAt,
          isLate: Boolean(existing.isLate),
          action: 'approved',
          teacherFeedback: cleanFeedback,
          reviewedAt: now,
          scorePercent: pct,
          pointsAwarded: computedPoints,
        },
      },
    },
    { new: true }
  );

  if (!locked) {
    const current = await Submission.findById(existing._id).lean();
    return res.json({
      submission: current,
      pointsAwarded: 0,
      alreadyApproved: true,
    });
  }

  const awardRes = await awardTaskPointsOnce({
    submissionId: locked._id,
    studentId: locked.student,
    taskId: task._id,
    points: computedPoints,
    meta: { answerType: task.answerType, scorePercent: pct },
  });

  const finalSub = await Submission.findById(locked._id)
    .populate('student', '_id name email grade band')
    .populate('task', '_id title answerType points')
    .lean();

  return res.json({
    submission: finalSub,
    pointsAwarded: awardRes.points,
    newTotalPoints: awardRes.newTotalPoints,
    alreadyApproved: !awardRes.awarded,
  });
}

// @route   POST /api/submissions/:id/approve
// @desc    Teacher approves submission (full or partial step-of-10 percentage) & awards server-computed points
// @access  Private (Class Teacher Only)
router.post('/:id/approve', auth, async (req, res) => {
  try {
    const { scorePercent = 100, feedback = '' } = req.body || {};
    return await handleApproveSubmission(req, res, req.params.id, scorePercent, feedback);
  } catch (err) {
    console.error('Error in POST /api/submissions/:id/approve:', err);
    return res.status(500).json({ error: 'Server error approving submission.' });
  }
});

// @route   POST /api/submissions/:id/return
// @desc    Teacher returns a submission for revision (written feedback required)
// @access  Private (Class Teacher Only)
router.post('/:id/return', auth, async (req, res) => {
  try {
    if (!req.user || req.user.role !== 'teacher') {
      return res.status(403).json({ error: 'Only teachers can return submissions.' });
    }
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ error: 'Invalid submission id.' });
    }

    const cleanFeedback = String(req.body?.feedback || '').trim();
    if (!cleanFeedback) {
      return res.status(400).json({ error: 'Written feedback is required when returning a submission.' });
    }

    const submission = await Submission.findById(req.params.id);
    if (!submission) return res.status(404).json({ error: 'Submission not found.' });

    const cls = await Class.findOne({ _id: submission.class, teacher: req.user.id }).select('_id').lean();
    if (!cls) {
      return res.status(403).json({ error: 'You do not teach this class.' });
    }
    if (submission.status === 'approved' || submission.status === 'reviewed') {
      return res.status(400).json({ error: 'Approved submissions cannot be returned.' });
    }

    const now = new Date();
    submission.status = 'returned';
    submission.teacherFeedback = cleanFeedback;
    submission.feedback = cleanFeedback;
    submission.reviewedAt = now;
    submission.reviewedBy = req.user.id;
    submission.attempts.push({
      payload: submission.payload,
      submittedAt: submission.submittedDate || submission.createdAt,
      isLate: Boolean(submission.isLate),
      action: 'returned',
      teacherFeedback: cleanFeedback,
      reviewedAt: now,
      scorePercent: null,
      pointsAwarded: null,
    });

    await submission.save();
    return res.json({ submission });
  } catch (err) {
    console.error('Error in POST /api/submissions/:id/return:', err);
    return res.status(500).json({ error: 'Server error returning submission.' });
  }
});

// @route   PUT /api/submissions/:id
// @desc    Backward-compatible teacher review endpoint (strict auth, never trusts client score)
// @access  Private (Class Teacher Only)
router.put('/:id', auth, async (req, res) => {
  try {
    const { status, scorePercent, feedback = '' } = req.body || {};
    if (status === 'returned' || status === 'rejected') {
      return res.status(400).json({ error: 'Use POST /api/submissions/:id/return to return with feedback.' });
    }
    return await handleApproveSubmission(req, res, req.params.id, scorePercent ?? 100, feedback);
  } catch (err) {
    console.error('Error in PUT /api/submissions/:id:', err);
    return res.status(500).json({ error: 'Server Error' });
  }
});

module.exports = router;
