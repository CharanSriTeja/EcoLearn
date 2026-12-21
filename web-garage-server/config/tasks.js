module.exports = {
  ANSWER_TYPES: ['photo', 'text', 'number', 'choice', 'study'],
  TASK_STATUSES: ['draft', 'published', 'closed'],
  SUBMISSION_STATUSES: ['submitted', 'returned', 'approved'],

  MIN_TASK_POINTS: 1,
  MAX_TASK_POINTS: 500,
  SCORE_STEP_PERCENT: 10,

  PHOTO_DEFAULT_MIN: 1,
  PHOTO_DEFAULT_MAX: 3,
  PHOTO_ALLOWED_MAX: 5,
  PHOTO_MAX_BYTES: 3 * 1024 * 1024, // 3 MB per compressed photo

  // Configurable photo retention in days (used by scripts/cleanupExpiredTaskPhotos.js)
  PHOTO_RETENTION_DAYS: Number.parseInt(process.env.TASK_PHOTO_RETENTION_DAYS || '90', 10) || 90,
};
