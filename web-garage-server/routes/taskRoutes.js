const express = require('express');
const mongoose = require('mongoose');
const auth = require('../middleware/authMiddleware');
const tasksConfig = require('../config/tasks');
const Task = require('../models/Task');
const Class = require('../models/Class');
const Student = require('../models/Student');
const Submission = require('../models/Submission');
const StudyProgress = require('../models/StudyProgress');
const {
  validateAndNormalizeTaskConfig,
  sanitizeTaskForStudent,
  isStudentAssignedToTask,
  autoCompleteStudyTasksForStudent,
} = require('../utils/taskScoring');

const router = express.Router();

function computeDueState(dueDate, now = new Date()) {
  const diffMs = new Date(dueDate).getTime() - now.getTime();
  if (diffMs < 0) return 'overdue';
  if (diffMs <= 48 * 60 * 60 * 1000) return 'due_soon';
  return 'upcoming';
}

async function resolveTeacherClassAccess(req, classId) {
  const cls = await Class.findById(classId).lean();
  if (!cls) return { errorStatus: 404, errorMsg: 'Class not found.' };
  if (req.user.role === 'teacher') {
    if (String(cls.teacher) !== String(req.user.id)) {
      return { errorStatus: 403, errorMsg: 'You do not teach this class.' };
    }
    return { cls, readOnly: false };
  }
  if (req.user.role === 'school_admin') {
    const sameSchool =
      req.user.schoolName &&
      String(cls.schoolName).trim().toLowerCase() === String(req.user.schoolName).trim().toLowerCase();
    if (!sameSchool) {
      return { errorStatus: 403, errorMsg: 'Access denied for this class.' };
    }
    return { cls, readOnly: true };
  }
  return { errorStatus: 403, errorMsg: 'Teacher access required.' };
}

// @route   GET /api/tasks
// @desc    Teacher (or school_admin read-only) list of tasks with per-status submission counts
// @access  Private (Teacher / School Admin)
router.get('/', auth, async (req, res) => {
  try {
    if (!req.user || (req.user.role !== 'teacher' && req.user.role !== 'school_admin')) {
      return res.status(403).json({ error: 'Only teachers or school admins can list managed tasks.' });
    }

    let allowedClassIds = [];
    if (req.user.role === 'teacher') {
      const classes = await Class.find({ teacher: req.user.id }).select('_id name').lean();
      allowedClassIds = classes.map((c) => c._id);
    } else {
      const schoolRegex = new RegExp(`^${String(req.user.schoolName || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i');
      const classes = await Class.find({ schoolName: schoolRegex }).select('_id name').lean();
      allowedClassIds = classes.map((c) => c._id);
    }

    if (allowedClassIds.length === 0) {
      return res.json([]);
    }

    const filter = { classId: { $in: allowedClassIds } };
    if (req.query.classId) {
      if (!mongoose.isValidObjectId(req.query.classId)) {
        return res.status(400).json({ error: 'Invalid classId filter.' });
      }
      if (!allowedClassIds.some((id) => String(id) === String(req.query.classId))) {
        return res.status(403).json({ error: 'You do not have access to this class.' });
      }
      filter.classId = req.query.classId;
    }
    if (req.query.status && tasksConfig.TASK_STATUSES.includes(req.query.status)) {
      filter.status = req.query.status;
    }

    const tasks = await Task.find(filter).sort({ createdAt: -1 }).lean();
    if (tasks.length === 0) {
      return res.json([]);
    }

    const taskIds = tasks.map((t) => t._id);
    const uniqueClassIds = Array.from(new Set(tasks.map((t) => String(t.classId))));

    const [classStudentsAgg, subAgg] = await Promise.all([
      Student.aggregate([
        { $match: { classId: { $in: uniqueClassIds.map((id) => new mongoose.Types.ObjectId(id)) } } },
        { $group: { _id: '$classId', total: { $sum: 1 } } },
      ]),
      Submission.aggregate([
        { $match: { task: { $in: taskIds } } },
        { $group: { _id: { task: '$task', status: '$status' }, count: { $sum: 1 } } },
      ]),
    ]);

    const classTotalMap = new Map(classStudentsAgg.map((r) => [String(r._id), r.total]));
    const countsByTask = new Map();
    for (const row of subAgg) {
      const tid = String(row._id.task);
      if (!countsByTask.has(tid)) {
        countsByTask.set(tid, { submitted: 0, returned: 0, approved: 0 });
      }
      const bucket = countsByTask.get(tid);
      const st = row._id.status === 'pending'
        ? 'submitted'
        : row._id.status === 'reviewed'
          ? 'approved'
          : row._id.status === 'rejected'
            ? 'returned'
            : row._id.status;
      if (bucket[st] !== undefined) bucket[st] += row.count;
    }

    const enriched = tasks.map((t) => {
      const counts = countsByTask.get(String(t._id)) || { submitted: 0, returned: 0, approved: 0 };
      const targetTotal =
        t.assignScope === 'selected' && Array.isArray(t.assignedTo) && t.assignedTo.length > 0
          ? t.assignedTo.length
          : classTotalMap.get(String(t.classId)) || 0;
      const totalResponded = counts.submitted + counts.returned + counts.approved;
      return {
        ...t,
        counts: {
          ...counts,
          notSubmitted: Math.max(0, targetTotal - totalResponded),
          targetTotal,
        },
      };
    });

    return res.json(enriched);
  } catch (err) {
    console.error('Error in GET /api/tasks:', err);
    return res.status(500).json({ error: 'Failed to load tasks.' });
  }
});

// @route   POST /api/tasks
// @desc    Create a new task for a class taught by this teacher
// @access  Private (Teacher Only)
router.post('/', auth, async (req, res) => {
  try {
    if (!req.user || req.user.role !== 'teacher') {
      return res.status(403).json({ error: 'Only teachers can create tasks.' });
    }

    const {
      title,
      description,
      instructions,
      answerType = 'text',
      config = {},
      dueDate,
      allowLate = false,
      points,
      classId,
      assignScope,
      assignedTo,
      status = 'published',
      resubmitAllowed = true,
    } = req.body || {};

    const cleanInstructions = String(instructions ?? description ?? '').trim();
    if (!title || !String(title).trim() || !cleanInstructions || !dueDate || !classId) {
      return res.status(400).json({ error: 'Title, instructions, dueDate, points, and classId are required.' });
    }

    const parsedPoints = Number(points);
    if (
      !Number.isInteger(parsedPoints) ||
      parsedPoints < tasksConfig.MIN_TASK_POINTS ||
      parsedPoints > tasksConfig.MAX_TASK_POINTS
    ) {
      return res.status(400).json({
        error: `Points must be an integer between ${tasksConfig.MIN_TASK_POINTS} and ${tasksConfig.MAX_TASK_POINTS}.`,
      });
    }

    const parsedDue = new Date(dueDate);
    if (Number.isNaN(parsedDue.getTime())) {
      return res.status(400).json({ error: 'Invalid dueDate.' });
    }

    if (!mongoose.isValidObjectId(classId)) {
      return res.status(400).json({ error: 'Invalid classId.' });
    }

    const access = await resolveTeacherClassAccess(req, classId);
    if (access.errorStatus) {
      return res.status(access.errorStatus).json({ error: access.errorMsg });
    }

    const normalizedStatus = tasksConfig.TASK_STATUSES.includes(status) ? status : 'published';
    if (normalizedStatus === 'closed') {
      return res.status(400).json({ error: 'Cannot create a task directly in closed status.' });
    }

    const normalizedConfig = await validateAndNormalizeTaskConfig(answerType, config);

    let resolvedAssignedTo = [];
    let resolvedScope = assignScope === 'selected' ? 'selected' : 'class';
    if (Array.isArray(assignedTo) && assignedTo.length > 0) {
      const classStudents = await Student.find({ classId: access.cls._id }).select('_id').lean();
      const validIds = new Set(classStudents.map((s) => String(s._id)));
      const invalidId = assignedTo.find((id) => !validIds.has(String(id)));
      if (invalidId) {
        return res.status(400).json({ error: 'Assigned students must belong to the selected class.' });
      }
      resolvedAssignedTo = Array.from(new Set(assignedTo.map(String)));
      resolvedScope = assignScope === 'class' ? 'class' : 'selected';
    } else if (resolvedScope === 'selected') {
      return res.status(400).json({ error: 'Select at least one student or assign to the whole class.' });
    }

    const taskDoc = await Task.create({
      title: String(title).trim(),
      description: cleanInstructions,
      instructions: cleanInstructions,
      answerType,
      config: normalizedConfig,
      dueDate: parsedDue,
      allowLate: Boolean(allowLate),
      points: parsedPoints,
      classId: access.cls._id,
      teacher: req.user.id,
      assignScope: resolvedScope,
      assignedTo: resolvedAssignedTo,
      status: normalizedStatus,
      resubmitAllowed: Boolean(resubmitAllowed),
      publishedAt: normalizedStatus === 'published' ? new Date() : null,
    });

    await Class.findByIdAndUpdate(access.cls._id, {
      $addToSet: { tasks: taskDoc._id },
    });

    return res.status(201).json(taskDoc);
  } catch (err) {
    if (err.statusCode) {
      return res.status(err.statusCode).json({ error: err.message });
    }
    console.error('Error in POST /api/tasks:', err);
    return res.status(500).json({ error: 'Server error creating task.' });
  }
});

// @route   GET /api/tasks/my
// @desc    Student's assigned tasks (via Student.classId + assignScope), with submission state & due badges
// @access  Private (Student)
router.get('/my', auth, async (req, res) => {
  try {
    if (!req.user || req.user.role !== 'student') {
      return res.status(403).json({ error: 'Only students can access /api/tasks/my.' });
    }

    const student = await Student.findById(req.user.id).select('_id classId band').lean();
    if (!student) {
      return res.status(404).json({ error: 'Student not found.' });
    }
    if (!student.classId) {
      return res.json([]);
    }

    // Reconcile any study tasks whose StudyChapter completed after assignment
    await autoCompleteStudyTasksForStudent({ studentId: student._id });

    const tasks = await Task.find({
      classId: student.classId,
      status: { $in: ['published', 'closed'] },
      $or: [
        { assignScope: 'class' },
        { assignedTo: { $size: 0 } },
        { assignedTo: student._id },
      ],
    })
      .sort({ dueDate: 1, createdAt: -1 })
      .lean();

    if (tasks.length === 0) {
      return res.json([]);
    }

    const taskIds = tasks.map((t) => t._id);
    const submissions = await Submission.find({
      student: student._id,
      task: { $in: taskIds },
    }).lean();
    const subByTask = new Map(submissions.map((s) => [String(s.task), s]));

    const studyChapterIds = tasks
      .filter((t) => t.answerType === 'study' && t.config?.chapterId)
      .map((t) => t.config.chapterId);
    const studyProgs = studyChapterIds.length
      ? await StudyProgress.find({
          student: student._id,
          chapter: { $in: studyChapterIds },
        }).lean()
      : [];
    const studyProgByChap = new Map(studyProgs.map((p) => [String(p.chapter), p]));

    const now = new Date();
    const result = tasks.map((t) => {
      const sub = subByTask.get(String(t._id)) || null;
      const safeTask = sanitizeTaskForStudent(t, Boolean(sub));
      let studyStatus = null;
      if (t.answerType === 'study' && t.config?.chapterId) {
        const prog = studyProgByChap.get(String(t.config.chapterId));
        studyStatus = {
          chapterCompletedAt: prog?.chapterCompletedAt || null,
          completedCount: (prog?.cards || []).filter((c) => Boolean(c.completedAt)).length,
        };
      }
      return {
        ...safeTask,
        dueState: computeDueState(t.dueDate, now),
        mySubmission: sub,
        studyStatus,
      };
    });

    return res.json(result);
  } catch (err) {
    console.error('Error in GET /api/tasks/my:', err);
    return res.status(500).json({ error: 'Failed to load assigned tasks.' });
  }
});

// @route   GET /api/tasks/student/:studentId
// @desc    Backward-compatible student task fetch (fixed auth & Student.classId assignment query)
// @access  Private (Student self, Class Teacher, or Same-School Admin)
router.get('/student/:studentId', auth, async (req, res) => {
  try {
    const { studentId } = req.params;
    if (!mongoose.isValidObjectId(studentId)) {
      return res.status(400).json({ error: 'Invalid studentId.' });
    }

    const student = await Student.findById(studentId).select('_id classId school').lean();
    if (!student) {
      return res.status(404).json({ error: 'Student not found.' });
    }

    let allowed = false;
    if (req.user?.role === 'student') {
      allowed = String(req.user.id) === String(student._id);
    } else if (req.user?.role === 'teacher' && student.classId) {
      const cls = await Class.findOne({ _id: student.classId, teacher: req.user.id }).select('_id').lean();
      allowed = Boolean(cls);
    } else if (req.user?.role === 'school_admin' && req.user.schoolName) {
      allowed =
        String(student.school || '').trim().toLowerCase() ===
        String(req.user.schoolName).trim().toLowerCase();
    }

    if (!allowed) {
      return res.status(403).json({ error: 'Access denied.' });
    }
    if (!student.classId) {
      return res.json([]);
    }

    const tasks = await Task.find({
      classId: student.classId,
      status: 'published',
      $or: [
        { assignScope: 'class' },
        { assignedTo: { $size: 0 } },
        { assignedTo: student._id },
      ],
    })
      .sort({ dueDate: 1 })
      .lean();

    if (req.user.role === 'student') {
      const subs = await Submission.find({
        student: student._id,
        task: { $in: tasks.map((t) => t._id) },
      })
        .select('task')
        .lean();
      const submittedIds = new Set(subs.map((s) => String(s.task)));
      return res.json(tasks.map((t) => sanitizeTaskForStudent(t, submittedIds.has(String(t._id)))));
    }

    return res.json(tasks);
  } catch (err) {
    console.error('Error in GET /api/tasks/student/:studentId:', err);
    return res.status(500).json({ error: 'Server Error' });
  }
});

// @route   GET /api/tasks/:id
// @desc    Get single task details (sanitized for unsubmitted students)
// @access  Private
router.get('/:id', auth, async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ error: 'Invalid task id.' });
    }

    const task = await Task.findById(req.params.id).lean();
    if (!task) {
      return res.status(404).json({ error: 'Task not found.' });
    }

    if (req.user?.role === 'student') {
      const student = await Student.findById(req.user.id).select('_id classId').lean();
      if (!student || !isStudentAssignedToTask(task, student) || task.status === 'draft') {
        return res.status(403).json({ error: 'You cannot access this task.' });
      }
      if (task.answerType === 'study') {
        await autoCompleteStudyTasksForStudent({
          studentId: student._id,
          chapterId: task.config?.chapterId || null,
        });
      }
      const sub = await Submission.findOne({ task: task._id, student: student._id }).lean();
      const safeTask = sanitizeTaskForStudent(task, Boolean(sub));
      let studyStatus = null;
      if (task.answerType === 'study' && task.config?.chapterId) {
        const prog = await StudyProgress.findOne({
          student: student._id,
          chapter: task.config.chapterId,
        }).lean();
        studyStatus = {
          chapterCompletedAt: prog?.chapterCompletedAt || null,
          completedCount: (prog?.cards || []).filter((c) => Boolean(c.completedAt)).length,
        };
      }
      return res.json({
        ...safeTask,
        dueState: computeDueState(task.dueDate),
        mySubmission: sub || null,
        studyStatus,
      });
    }

    const access = await resolveTeacherClassAccess(req, task.classId);
    if (access.errorStatus) {
      return res.status(access.errorStatus).json({ error: access.errorMsg });
    }
    return res.json(task);
  } catch (err) {
    console.error('Error in GET /api/tasks/:id:', err);
    return res.status(500).json({ error: 'Failed to load task.' });
  }
});

// @route   GET /api/tasks/:id/completion
// @desc    Per-student completion table for a task (sourced from Student.classId)
// @access  Private (Class Teacher / Read-only Admin)
router.get('/:id/completion', auth, async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ error: 'Invalid task id.' });
    }
    const task = await Task.findById(req.params.id).lean();
    if (!task) {
      return res.status(404).json({ error: 'Task not found.' });
    }

    const access = await resolveTeacherClassAccess(req, task.classId);
    if (access.errorStatus) {
      return res.status(access.errorStatus).json({ error: access.errorMsg });
    }

    const allStudents = await Student.find({ classId: task.classId })
      .select('_id name email grade band')
      .sort({ name: 1 })
      .lean();

    const assignedSet =
      task.assignScope === 'selected' && Array.isArray(task.assignedTo) && task.assignedTo.length > 0
        ? new Set(task.assignedTo.map(String))
        : null;
    const targetStudents = assignedSet
      ? allStudents.filter((s) => assignedSet.has(String(s._id)))
      : allStudents;

    const subs = await Submission.find({ task: task._id }).lean();
    const subByStudent = new Map(subs.map((s) => [String(s.student), s]));

    const rows = targetStudents.map((s) => {
      const sub = subByStudent.get(String(s._id));
      return {
        studentId: s._id,
        name: s.name,
        email: s.email,
        band: s.band,
        submissionId: sub?._id || null,
        status: sub
          ? sub.status === 'pending'
            ? 'submitted'
            : sub.status === 'reviewed'
              ? 'approved'
              : sub.status === 'rejected'
                ? 'returned'
                : sub.status
          : 'not_submitted',
        submittedAt: sub?.submittedDate || sub?.createdAt || null,
        isLate: Boolean(sub?.isLate),
        scorePercent: sub?.scorePercent ?? null,
        pointsAwarded: sub?.pointsAwarded ?? 0,
      };
    });

    return res.json({ task, rows });
  } catch (err) {
    console.error('Error in GET /api/tasks/:id/completion:', err);
    return res.status(500).json({ error: 'Failed to load task completion.' });
  }
});

// @route   PUT /api/tasks/:id
// @desc    Update a task owned by the teacher
// @access  Private (Teacher Only)
router.put('/:id', auth, async (req, res) => {
  try {
    if (!req.user || req.user.role !== 'teacher') {
      return res.status(403).json({ error: 'Only teachers can update tasks.' });
    }
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ error: 'Invalid task id.' });
    }

    const task = await Task.findById(req.params.id);
    if (!task) return res.status(404).json({ error: 'Task not found.' });

    const access = await resolveTeacherClassAccess(req, task.classId);
    if (access.errorStatus) {
      return res.status(access.errorStatus).json({ error: access.errorMsg });
    }

    const {
      title,
      description,
      instructions,
      answerType,
      config,
      dueDate,
      allowLate,
      points,
      assignScope,
      assignedTo,
      status,
      resubmitAllowed,
    } = req.body || {};

    if (title !== undefined) {
      if (!String(title).trim()) return res.status(400).json({ error: 'Title cannot be empty.' });
      task.title = String(title).trim();
    }
    if (instructions !== undefined || description !== undefined) {
      const clean = String(instructions ?? description ?? '').trim();
      if (!clean) return res.status(400).json({ error: 'Instructions cannot be empty.' });
      task.instructions = clean;
      task.description = clean;
    }
    if (dueDate !== undefined) {
      const parsedDue = new Date(dueDate);
      if (Number.isNaN(parsedDue.getTime())) {
        return res.status(400).json({ error: 'Invalid dueDate.' });
      }
      task.dueDate = parsedDue;
    }
    if (points !== undefined) {
      const parsedPoints = Number(points);
      if (
        !Number.isInteger(parsedPoints) ||
        parsedPoints < tasksConfig.MIN_TASK_POINTS ||
        parsedPoints > tasksConfig.MAX_TASK_POINTS
      ) {
        return res.status(400).json({ error: 'Points must be between 1 and 500.' });
      }
      task.points = parsedPoints;
    }
    if (allowLate !== undefined) task.allowLate = Boolean(allowLate);
    if (resubmitAllowed !== undefined) task.resubmitAllowed = Boolean(resubmitAllowed);

    if (answerType !== undefined || config !== undefined) {
      const nextType = answerType ?? task.answerType;
      task.config = await validateAndNormalizeTaskConfig(nextType, config ?? task.config);
      task.answerType = nextType;
    }

    if (assignedTo !== undefined || assignScope !== undefined) {
      const list = Array.isArray(assignedTo) ? assignedTo : task.assignedTo;
      if (Array.isArray(list) && list.length > 0 && assignScope !== 'class') {
        const classStudents = await Student.find({ classId: task.classId }).select('_id').lean();
        const validIds = new Set(classStudents.map((s) => String(s._id)));
        const bad = list.find((id) => !validIds.has(String(id)));
        if (bad) {
          return res.status(400).json({ error: 'Assigned students must belong to this class.' });
        }
        task.assignedTo = Array.from(new Set(list.map(String)));
        task.assignScope = 'selected';
      } else {
        task.assignedTo = [];
        task.assignScope = 'class';
      }
    }

    if (status !== undefined && tasksConfig.TASK_STATUSES.includes(status)) {
      task.status = status;
      if (status === 'published' && !task.publishedAt) task.publishedAt = new Date();
      if (status === 'closed') task.closedAt = new Date();
    }

    await task.save();
    return res.json(task);
  } catch (err) {
    if (err.statusCode) {
      return res.status(err.statusCode).json({ error: err.message });
    }
    console.error('Error in PUT /api/tasks/:id:', err);
    return res.status(500).json({ error: 'Server error updating task.' });
  }
});

router.post('/:id/publish', auth, async (req, res) => {
  try {
    if (!req.user || req.user.role !== 'teacher') {
      return res.status(403).json({ error: 'Only teachers can publish tasks.' });
    }
    const task = await Task.findById(req.params.id);
    if (!task) return res.status(404).json({ error: 'Task not found.' });
    const access = await resolveTeacherClassAccess(req, task.classId);
    if (access.errorStatus) return res.status(access.errorStatus).json({ error: access.errorMsg });

    task.status = 'published';
    task.publishedAt = task.publishedAt || new Date();
    await task.save();
    return res.json(task);
  } catch (err) {
    console.error('Error in POST /api/tasks/:id/publish:', err);
    return res.status(500).json({ error: 'Failed to publish task.' });
  }
});

router.post('/:id/close', auth, async (req, res) => {
  try {
    if (!req.user || req.user.role !== 'teacher') {
      return res.status(403).json({ error: 'Only teachers can close tasks.' });
    }
    const task = await Task.findById(req.params.id);
    if (!task) return res.status(404).json({ error: 'Task not found.' });
    const access = await resolveTeacherClassAccess(req, task.classId);
    if (access.errorStatus) return res.status(access.errorStatus).json({ error: access.errorMsg });

    task.status = 'closed';
    task.closedAt = new Date();
    await task.save();
    return res.json(task);
  } catch (err) {
    console.error('Error in POST /api/tasks/:id/close:', err);
    return res.status(500).json({ error: 'Failed to close task.' });
  }
});

router.post('/:id/duplicate', auth, async (req, res) => {
  try {
    if (!req.user || req.user.role !== 'teacher') {
      return res.status(403).json({ error: 'Only teachers can duplicate tasks.' });
    }
    const task = await Task.findById(req.params.id).lean();
    if (!task) return res.status(404).json({ error: 'Task not found.' });
    const access = await resolveTeacherClassAccess(req, task.classId);
    if (access.errorStatus) return res.status(access.errorStatus).json({ error: access.errorMsg });

    const futureDue =
      new Date(task.dueDate) > new Date()
        ? task.dueDate
        : new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);

    const copy = await Task.create({
      title: `${task.title} (Copy)`,
      description: task.description,
      instructions: task.instructions || task.description,
      answerType: task.answerType,
      config: task.config || {},
      dueDate: futureDue,
      allowLate: task.allowLate,
      points: task.points,
      classId: task.classId,
      teacher: req.user.id,
      assignScope: task.assignScope || 'class',
      assignedTo: task.assignedTo || [],
      status: 'draft',
      resubmitAllowed: task.resubmitAllowed !== false,
    });

    await Class.findByIdAndUpdate(task.classId, { $addToSet: { tasks: copy._id } });
    return res.status(201).json(copy);
  } catch (err) {
    console.error('Error in POST /api/tasks/:id/duplicate:', err);
    return res.status(500).json({ error: 'Failed to duplicate task.' });
  }
});

// @route   DELETE /api/tasks/:id
// @desc    Delete a task owned by this teacher
// @access  Private (Teacher Only)
router.delete('/:id', auth, async (req, res) => {
  try {
    if (!req.user || req.user.role !== 'teacher') {
      return res.status(403).json({ error: 'Only teachers can delete tasks.' });
    }
    const task = await Task.findById(req.params.id);
    if (!task) return res.status(404).json({ error: 'Task not found.' });

    const access = await resolveTeacherClassAccess(req, task.classId);
    if (access.errorStatus) {
      return res.status(access.errorStatus).json({ error: access.errorMsg });
    }

    const classId = task.classId;
    await Task.findByIdAndDelete(req.params.id);
    if (classId) {
      await Class.findByIdAndUpdate(classId, { $pull: { tasks: req.params.id } });
    }
    return res.json({ msg: 'Task removed', deleted: true });
  } catch (err) {
    console.error('Error in DELETE /api/tasks/:id:', err);
    return res.status(500).json({ error: 'Server Error' });
  }
});

module.exports = router;
