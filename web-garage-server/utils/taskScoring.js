const mongoose = require('mongoose');
const tasksConfig = require('../config/tasks');
const StudyChapter = require('../models/StudyChapter');
const StudyProgress = require('../models/StudyProgress');
const Submission = require('../models/Submission');
const Task = require('../models/Task');
const TaskPhoto = require('../models/TaskPhoto');
const Student = require('../models/Student');
const { awardPoints } = require('./awardPoints');

function makeValidationError(message, statusCode = 400) {
  const err = new Error(message);
  err.statusCode = statusCode;
  return err;
}

function toOptionalNumber(val) {
  if (val === undefined || val === null || val === '') return null;
  const num = Number(val);
  return Number.isFinite(num) ? num : NaN;
}

function toOptionalInt(val) {
  if (val === undefined || val === null || val === '') return null;
  const num = Number(val);
  return Number.isInteger(num) ? num : NaN;
}

function countWords(text) {
  const trimmed = String(text || '').trim();
  if (!trimmed) return 0;
  return trimmed.split(/\s+/).length;
}

function countDecimalPlaces(num) {
  const str = String(num);
  if (!str.includes('.')) return 0;
  return str.split('.')[1].length;
}

async function validateAndNormalizeTaskConfig(answerType, rawConfig = {}) {
  if (!tasksConfig.ANSWER_TYPES.includes(answerType)) {
    throw makeValidationError(`Invalid answerType "${answerType}".`);
  }
  const cfg = rawConfig && typeof rawConfig === 'object' ? rawConfig : {};

  if (answerType === 'photo') {
    const prompt = String(cfg.prompt || '').trim();
    const minPhotos =
      cfg.minPhotos !== undefined && cfg.minPhotos !== null && cfg.minPhotos !== ''
        ? Number(cfg.minPhotos)
        : tasksConfig.PHOTO_DEFAULT_MIN;
    const maxPhotos =
      cfg.maxPhotos !== undefined && cfg.maxPhotos !== null && cfg.maxPhotos !== ''
        ? Number(cfg.maxPhotos)
        : tasksConfig.PHOTO_DEFAULT_MAX;

    if (!Number.isInteger(minPhotos) || minPhotos < 1 || minPhotos > tasksConfig.PHOTO_ALLOWED_MAX) {
      throw makeValidationError(`minPhotos must be an integer between 1 and ${tasksConfig.PHOTO_ALLOWED_MAX}.`);
    }
    if (
      !Number.isInteger(maxPhotos) ||
      maxPhotos < minPhotos ||
      maxPhotos > tasksConfig.PHOTO_ALLOWED_MAX
    ) {
      throw makeValidationError(`maxPhotos must be between minPhotos (${minPhotos}) and ${tasksConfig.PHOTO_ALLOWED_MAX}.`);
    }
    return { prompt, minPhotos, maxPhotos };
  }

  if (answerType === 'text') {
    const prompt = String(cfg.prompt || '').trim();
    const minWords = toOptionalInt(cfg.minWords);
    const maxWords = toOptionalInt(cfg.maxWords);

    if (minWords !== null && (Number.isNaN(minWords) || minWords < 0)) {
      throw makeValidationError('minWords must be a non-negative integer.');
    }
    if (maxWords !== null && (Number.isNaN(maxWords) || maxWords < 1)) {
      throw makeValidationError('maxWords must be a positive integer.');
    }
    if (minWords !== null && maxWords !== null && maxWords < minWords) {
      throw makeValidationError('maxWords cannot be smaller than minWords.');
    }
    return { prompt, minWords, maxWords };
  }

  if (answerType === 'number') {
    const unit = String(cfg.unit || '').trim();
    if (!unit) {
      throw makeValidationError('unit is required for number tasks (for example: kWh, L, kg).');
    }
    const minValue = toOptionalNumber(cfg.minValue);
    const maxValue = toOptionalNumber(cfg.maxValue);
    const decimals = toOptionalInt(cfg.decimals);

    if (minValue !== null && Number.isNaN(minValue)) {
      throw makeValidationError('minValue must be a valid number.');
    }
    if (maxValue !== null && Number.isNaN(maxValue)) {
      throw makeValidationError('maxValue must be a valid number.');
    }
    if (minValue !== null && maxValue !== null && maxValue < minValue) {
      throw makeValidationError('maxValue cannot be smaller than minValue.');
    }
    if (decimals !== null && (Number.isNaN(decimals) || decimals < 0 || decimals > 6)) {
      throw makeValidationError('decimals must be an integer between 0 and 6.');
    }
    return { unit, minValue, maxValue, decimals };
  }

  if (answerType === 'choice') {
    const question = String(cfg.question || '').trim();
    if (!question) {
      throw makeValidationError('question is required for choice tasks.');
    }
    if (!Array.isArray(cfg.options) || cfg.options.length < 2 || cfg.options.length > 6) {
      throw makeValidationError('choice tasks require 2 to 6 options.');
    }
    const options = cfg.options.map((opt) => String(opt || '').trim());
    if (options.some((o) => !o)) {
      throw makeValidationError('All choice options must be non-empty.');
    }
    const correctIndex = Number(cfg.correctIndex);
    if (!Number.isInteger(correctIndex) || correctIndex < 0 || correctIndex >= options.length) {
      throw makeValidationError('correctIndex must point to a valid option.');
    }
    const explanation = String(cfg.explanation || '').trim();
    return { question, options, correctIndex, explanation };
  }

  if (answerType === 'study') {
    const ref = cfg.chapterId || cfg.documentId;
    if (!ref) {
      throw makeValidationError('chapterId is required for study tasks.');
    }
    const ors = [{ documentId: String(ref) }];
    if (mongoose.isValidObjectId(ref)) {
      ors.push({ _id: ref });
    }
    const chapter = await StudyChapter.findOne({ $or: ors }).lean();
    if (!chapter) {
      throw makeValidationError('Referenced study chapter does not exist.');
    }
    return {
      chapterId: chapter._id,
      documentId: chapter.documentId,
      chapterTitle: chapter.title,
    };
  }

  return {};
}

function sanitizeTaskForStudent(taskDoc, hasSubmitted = false) {
  if (!taskDoc) return null;
  const plain = typeof taskDoc.toObject === 'function' ? taskDoc.toObject() : { ...taskDoc };
  if (plain.answerType === 'choice' && plain.config && !hasSubmitted) {
    const { correctIndex: _c, explanation: _e, ...safeConfig } = plain.config;
    plain.config = safeConfig;
  }
  return plain;
}

function isStudentAssignedToTask(task, student) {
  if (!task || !student || !student.classId) return false;
  if (String(task.classId) !== String(student.classId)) return false;
  if (task.assignScope === 'class') return true;
  if (!Array.isArray(task.assignedTo) || task.assignedTo.length === 0) return true;
  return task.assignedTo.some((id) => String(id) === String(student._id));
}

async function buildAndValidateSubmissionPayload(task, rawBody = {}, { studentId, submissionId = null, now = new Date() }) {
  const answerType = task.answerType || 'text';
  const bodyPayload = rawBody.payload && typeof rawBody.payload === 'object' ? rawBody.payload : rawBody;
  const cfg = task.config || {};

  if (answerType === 'photo') {
    const photoIds = Array.isArray(bodyPayload.photoIds)
      ? bodyPayload.photoIds.map(String)
      : Array.isArray(bodyPayload.photos)
        ? bodyPayload.photos.map((p) => String(p.fileId || p._id || p))
        : [];
    const uniqueIds = Array.from(new Set(photoIds)).filter((id) => mongoose.isValidObjectId(id));
    const minPhotos = cfg.minPhotos ?? tasksConfig.PHOTO_DEFAULT_MIN;
    const maxPhotos = cfg.maxPhotos ?? tasksConfig.PHOTO_DEFAULT_MAX;

    if (uniqueIds.length < minPhotos || uniqueIds.length > maxPhotos) {
      throw makeValidationError(
        `Please attach between ${minPhotos} and ${maxPhotos} photo(s).`
      );
    }

    const ownedPhotos = await TaskPhoto.find({
      _id: { $in: uniqueIds },
      student: studentId,
      task: task._id,
    }).lean();

    if (ownedPhotos.length !== uniqueIds.length) {
      throw makeValidationError('One or more attached photos are invalid or belong to another task/user.', 403);
    }

    const conflict = ownedPhotos.find(
      (p) => p.submission && submissionId && String(p.submission) !== String(submissionId)
    );
    if (conflict) {
      throw makeValidationError('Attached photo is already bound to another submission.');
    }

    const byId = new Map(ownedPhotos.map((p) => [String(p._id), p]));
    const normalizedPhotos = uniqueIds.map((id) => {
      const p = byId.get(id);
      return {
        fileId: p._id,
        mimeType: p.mimeType,
        sizeBytes: p.sizeBytes,
        uploadedAt: p.createdAt || now,
      };
    });

    const caption = String(bodyPayload.caption ?? rawBody.caption ?? '').trim();
    return {
      payload: {
        photos: normalizedPhotos,
        caption,
        text: '',
        number: null,
        selectedIndex: null,
      },
      contentSummary: caption || `${normalizedPhotos.length} photo(s) submitted`,
      photoIdsToBind: uniqueIds,
    };
  }

  if (answerType === 'text') {
    const text = String(bodyPayload.text ?? rawBody.content ?? '').trim();
    if (!text) {
      throw makeValidationError('Response text is required.');
    }
    const words = countWords(text);
    if (cfg.minWords !== null && cfg.minWords !== undefined && words < cfg.minWords) {
      throw makeValidationError(`Response must contain at least ${cfg.minWords} words (currently ${words}).`);
    }
    if (cfg.maxWords !== null && cfg.maxWords !== undefined && words > cfg.maxWords) {
      throw makeValidationError(`Response must not exceed ${cfg.maxWords} words (currently ${words}).`);
    }
    return {
      payload: { text, caption: '', photos: [], number: null, selectedIndex: null },
      contentSummary: text,
      photoIdsToBind: [],
    };
  }

  if (answerType === 'number') {
    const rawNum = bodyPayload.number ?? bodyPayload.value;
    if (rawNum === undefined || rawNum === null || rawNum === '') {
      throw makeValidationError('A numeric measurement is required.');
    }
    const num = Number(rawNum);
    if (!Number.isFinite(num)) {
      throw makeValidationError('Measurement must be a valid number.');
    }
    if (cfg.minValue !== null && cfg.minValue !== undefined && num < cfg.minValue) {
      throw makeValidationError(`Value must be at least ${cfg.minValue}${cfg.unit ? ` ${cfg.unit}` : ''}.`);
    }
    if (cfg.maxValue !== null && cfg.maxValue !== undefined && num > cfg.maxValue) {
      throw makeValidationError(`Value must be at most ${cfg.maxValue}${cfg.unit ? ` ${cfg.unit}` : ''}.`);
    }
    if (cfg.decimals !== null && cfg.decimals !== undefined && countDecimalPlaces(num) > cfg.decimals) {
      throw makeValidationError(`Value may have at most ${cfg.decimals} decimal place(s).`);
    }
    return {
      payload: { number: num, text: '', caption: '', photos: [], selectedIndex: null },
      contentSummary: `${num}${cfg.unit ? ` ${cfg.unit}` : ''}`,
      photoIdsToBind: [],
    };
  }

  if (answerType === 'choice') {
    const idx = bodyPayload.selectedIndex;
    const options = Array.isArray(cfg.options) ? cfg.options : [];
    if (!Number.isInteger(idx) || idx < 0 || idx >= options.length) {
      throw makeValidationError('Please select a valid answer option.');
    }
    return {
      payload: { selectedIndex: idx, text: '', caption: '', photos: [], number: null },
      contentSummary: options[idx],
      photoIdsToBind: [],
    };
  }

  if (answerType === 'study') {
    const assignedAfter = task.publishedAt || task.createdAt;
    const progress = await StudyProgress.findOne({
      student: studentId,
      chapter: cfg.chapterId,
    }).lean();

    if (!progress || !progress.chapterCompletedAt) {
      throw makeValidationError('Complete the assigned study chapter first to finish this task.');
    }
    if (new Date(progress.chapterCompletedAt) < new Date(assignedAfter)) {
      throw makeValidationError('The study chapter was completed before this task was assigned.');
    }
    return {
      payload: {
        studyProgressRef: progress._id,
        studyCompletedAt: progress.chapterCompletedAt,
        text: '',
        caption: '',
        photos: [],
        number: null,
        selectedIndex: null,
      },
      contentSummary: `Completed chapter: ${cfg.chapterTitle || cfg.documentId}`,
      photoIdsToBind: [],
    };
  }

  throw makeValidationError(`Unsupported answerType "${answerType}".`);
}

async function awardTaskPointsOnce({ submissionId, studentId, taskId, points, meta = {} }) {
  const safePoints = Math.max(0, Math.round(Number(points) || 0));
  const now = new Date();

  const claimed = await Submission.findOneAndUpdate(
    { _id: submissionId, pointsAwardedAt: null },
    {
      $set: {
        pointsAwardedAt: now,
        pointsAwarded: safePoints,
        score: safePoints,
      },
    },
    { new: true }
  );

  if (!claimed) {
    return { awarded: false, points: 0, newTotalPoints: null };
  }

  if (safePoints === 0) {
    const s = await Student.findById(studentId).select('ecoPoints').lean();
    return { awarded: true, points: 0, newTotalPoints: s?.ecoPoints ?? 0 };
  }

  const res = await awardPoints(studentId, {
    source: 'task',
    sourceId: taskId,
    points: safePoints,
    meta,
  });

  return {
    awarded: true,
    points: safePoints,
    newTotalPoints: res.newTotalPoints,
  };
}

/**
 * Automatically checks and completes active `study` tasks whose referenced StudyChapter
 * was completed after task creation/publication.
 */
async function autoCompleteStudyTasksForStudent({ studentId, chapterId = null, now = new Date() }) {
  const student = await Student.findById(studentId).select('_id classId').lean();
  if (!student || !student.classId) return [];

  const taskFilter = {
    classId: student.classId,
    answerType: 'study',
    status: 'published',
  };
  if (chapterId) {
    taskFilter['config.chapterId'] = chapterId;
  }

  const candidateTasks = await Task.find(taskFilter).lean();
  const completedTasks = [];

  for (const task of candidateTasks) {
    if (!isStudentAssignedToTask(task, student)) continue;
    const assignedAfter = task.publishedAt || task.createdAt;
    const refChapterId = task.config?.chapterId;
    if (!refChapterId) continue;

    const progress = await StudyProgress.findOne({
      student: student._id,
      chapter: refChapterId,
    }).lean();

    if (!progress || !progress.chapterCompletedAt) continue;
    const completedAt = new Date(progress.chapterCompletedAt);
    if (completedAt < new Date(assignedAfter)) continue;

    const isLate = completedAt > new Date(task.dueDate);
    if (isLate && !task.allowLate) continue;

    const existing = await Submission.findOne({ task: task._id, student: student._id });
    if (existing && existing.status === 'approved') continue;

    const payload = {
      studyProgressRef: progress._id,
      studyCompletedAt: progress.chapterCompletedAt,
      text: '',
      caption: '',
      photos: [],
      number: null,
      selectedIndex: null,
    };
    const attemptEntry = {
      payload,
      submittedAt: completedAt,
      isLate,
      action: 'approved',
      teacherFeedback: 'Automatically completed via study chapter progress.',
      reviewedAt: now,
      scorePercent: 100,
      pointsAwarded: task.points,
    };

    let subDoc = existing;
    if (!subDoc) {
      try {
        subDoc = await Submission.create({
          task: task._id,
          student: student._id,
          class: task.classId,
          answerType: 'study',
          payload,
          content: `Completed chapter: ${task.config?.chapterTitle || task.config?.documentId || ''}`,
          status: 'approved',
          attempts: [attemptEntry],
          isLate,
          scorePercent: 100,
          teacherFeedback: attemptEntry.teacherFeedback,
          reviewedAt: now,
          submittedDate: completedAt,
        });
      } catch (err) {
        if (err.code === 11000) {
          subDoc = await Submission.findOne({ task: task._id, student: student._id });
        } else {
          throw err;
        }
      }
    } else if (subDoc.status !== 'approved') {
      subDoc.payload = payload;
      subDoc.status = 'approved';
      subDoc.scorePercent = 100;
      subDoc.isLate = isLate;
      subDoc.reviewedAt = now;
      subDoc.teacherFeedback = attemptEntry.teacherFeedback;
      subDoc.attempts.push(attemptEntry);
      await subDoc.save();
    }

    if (subDoc) {
      const awardRes = await awardTaskPointsOnce({
        submissionId: subDoc._id,
        studentId: student._id,
        taskId: task._id,
        points: task.points,
        meta: { answerType: 'study', chapterId: String(refChapterId) },
      });
      completedTasks.push({
        taskId: task._id,
        pointsAwarded: awardRes.points,
      });
    }
  }

  return completedTasks;
}

module.exports = {
  makeValidationError,
  countWords,
  countDecimalPlaces,
  validateAndNormalizeTaskConfig,
  sanitizeTaskForStudent,
  isStudentAssignedToTask,
  buildAndValidateSubmissionPayload,
  awardTaskPointsOnce,
  autoCompleteStudyTasksForStudent,
};
