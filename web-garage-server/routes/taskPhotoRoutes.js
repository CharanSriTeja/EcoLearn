const express = require('express');
const mongoose = require('mongoose');
const rateLimit = require('express-rate-limit');
const auth = require('../middleware/authMiddleware');
const tasksConfig = require('../config/tasks');
const Student = require('../models/Student');
const Class = require('../models/Class');
const Task = require('../models/Task');
const TaskPhoto = require('../models/TaskPhoto');
const Submission = require('../models/Submission');
const { isStudentAssignedToTask } = require('../utils/taskScoring');
const {
  detectImageMimeType,
  storePrivatePhoto,
  openPhotoDownloadStream,
  deleteStoredPhoto,
} = require('../utils/taskPhotos');

const router = express.Router();

const photoUploadLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 40,
  standardHeaders: true,
  legacyHeaders: false,
  skip: () => process.env.NODE_ENV === 'test',
  message: { error: 'Too many photo uploads, please try again shortly.' },
});

const rawPhotoParser = express.raw({
  type: '*/*',
  limit: tasksConfig.PHOTO_MAX_BYTES,
});

// @route   POST /api/task-photos?taskId=...
// @desc    Upload one private compressed photo for a photo task (magic-byte validated, no original name stored)
// @access  Private (Student)
router.post('/', auth, photoUploadLimiter, (req, res, next) => {
  rawPhotoParser(req, res, (err) => {
    if (err) {
      if (err.type === 'entity.too.large' || err.status === 413) {
        return res.status(413).json({
          error: `Photo exceeds maximum allowed size of ${Math.round(tasksConfig.PHOTO_MAX_BYTES / (1024 * 1024))} MB.`,
        });
      }
      return res.status(400).json({ error: err.message || 'Invalid upload payload.' });
    }
    return next();
  });
}, async (req, res) => {
  try {
    if (!req.user || req.user.role !== 'student') {
      return res.status(403).json({ error: 'Only students can upload task photos.' });
    }

    const taskId = String(req.query.taskId || req.header('x-task-id') || '').trim();
    if (!mongoose.isValidObjectId(taskId)) {
      return res.status(400).json({ error: 'Valid taskId is required.' });
    }

    const [student, task] = await Promise.all([
      Student.findById(req.user.id).select('_id classId').lean(),
      Task.findById(taskId).lean(),
    ]);

    if (!student) {
      return res.status(404).json({ error: 'Student not found.' });
    }
    if (!task) {
      return res.status(404).json({ error: 'Task not found.' });
    }
    if (!isStudentAssignedToTask(task, student)) {
      return res.status(403).json({ error: 'You are not assigned to this task.' });
    }
    if (task.status !== 'published') {
      return res.status(400).json({ error: 'Task is not accepting submissions.' });
    }
    if (task.answerType !== 'photo') {
      return res.status(400).json({ error: 'This task does not accept photo uploads.' });
    }
    if (new Date() > new Date(task.dueDate) && !task.allowLate) {
      return res.status(400).json({ error: 'Deadline has passed and late submissions are not allowed.' });
    }

    const buffer = req.body;
    if (!Buffer.isBuffer(buffer) || buffer.length === 0) {
      return res.status(400).json({ error: 'Empty file upload.' });
    }
    if (buffer.length > tasksConfig.PHOTO_MAX_BYTES) {
      return res.status(413).json({
        error: `Photo exceeds maximum allowed size of ${Math.round(tasksConfig.PHOTO_MAX_BYTES / (1024 * 1024))} MB.`,
      });
    }

    const mimeType = detectImageMimeType(buffer);
    if (!mimeType) {
      return res.status(400).json({
        error: 'Invalid image file. Only JPEG, PNG, and WebP images are allowed.',
      });
    }

    const photoDoc = await storePrivatePhoto({
      buffer,
      mimeType,
      studentId: student._id,
      taskId: task._id,
      classId: task.classId,
    });

    return res.status(201).json({
      fileId: photoDoc._id,
      mimeType: photoDoc.mimeType,
      sizeBytes: photoDoc.sizeBytes,
      uploadedAt: photoDoc.createdAt,
    });
  } catch (err) {
    console.error('Error in POST /api/task-photos:', err);
    return res.status(500).json({ error: 'Failed to store photo.' });
  }
});

// @route   GET /api/task-photos/:fileId
// @desc    Stream a private task photo after strict ownership verification
// @access  Private (Submitting Student, Class Teacher, or Same-School Admin)
router.get('/:fileId', auth, async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.fileId)) {
      return res.status(400).json({ error: 'Invalid photo id.' });
    }

    const photo = await TaskPhoto.findById(req.params.fileId).lean();
    if (!photo) {
      return res.status(404).json({ error: 'Photo not found.' });
    }

    let authorized = false;
    if (req.user?.role === 'student') {
      authorized = String(photo.student) === String(req.user.id);
    } else if (req.user?.role === 'teacher') {
      const cls = await Class.findOne({ _id: photo.classId, teacher: req.user.id }).select('_id').lean();
      authorized = Boolean(cls);
    } else if (req.user?.role === 'school_admin') {
      const cls = await Class.findById(photo.classId).select('schoolName').lean();
      if (cls && req.user.schoolName) {
        authorized =
          String(cls.schoolName).trim().toLowerCase() ===
          String(req.user.schoolName).trim().toLowerCase();
      }
    }

    if (!authorized) {
      return res.status(403).json({ error: 'Access denied for this photo.' });
    }

    res.setHeader('Content-Type', photo.mimeType);
    res.setHeader('Cache-Control', 'private, no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');

    const stream = openPhotoDownloadStream(photo.gridFsId);
    stream.on('error', () => {
      if (!res.headersSent) {
        res.status(404).json({ error: 'Photo data unavailable.' });
      } else {
        res.end();
      }
    });
    return stream.pipe(res);
  } catch (err) {
    console.error('Error in GET /api/task-photos/:fileId:', err);
    return res.status(500).json({ error: 'Failed to load photo.' });
  }
});

// @route   DELETE /api/task-photos/:fileId
// @desc    Delete an uploaded photo while submission is still editable
// @access  Private (Submitting Student)
router.delete('/:fileId', auth, async (req, res) => {
  try {
    if (!req.user || req.user.role !== 'student') {
      return res.status(403).json({ error: 'Only students can delete uploaded photos.' });
    }
    if (!mongoose.isValidObjectId(req.params.fileId)) {
      return res.status(400).json({ error: 'Invalid photo id.' });
    }

    const photo = await TaskPhoto.findById(req.params.fileId);
    if (!photo) {
      return res.status(404).json({ error: 'Photo not found.' });
    }
    if (String(photo.student) !== String(req.user.id)) {
      return res.status(403).json({ error: 'You do not own this photo.' });
    }

    if (photo.submission) {
      const sub = await Submission.findById(photo.submission);
      if (sub && sub.status !== 'returned') {
        return res.status(409).json({
          error: 'Cannot remove a photo from a submitted or approved submission.',
        });
      }
      if (sub) {
        sub.payload.photos = (sub.payload.photos || []).filter(
          (p) => String(p.fileId) !== String(photo._id)
        );
        await sub.save();
      }
    }

    await deleteStoredPhoto(photo);
    return res.json({ deleted: true, fileId: req.params.fileId });
  } catch (err) {
    console.error('Error in DELETE /api/task-photos/:fileId:', err);
    return res.status(500).json({ error: 'Failed to delete photo.' });
  }
});

module.exports = router;
