const mongoose = require('mongoose');
const tasksConfig = require('../config/tasks');

const { Schema } = mongoose;

const PhotoRefSchema = new Schema(
  {
    fileId: { type: Schema.Types.ObjectId, required: true },
    mimeType: { type: String, required: true },
    sizeBytes: { type: Number, required: true, min: 1 },
    uploadedAt: { type: Date, default: Date.now },
  },
  { _id: false }
);

const AttemptSchema = new Schema(
  {
    payload: { type: Schema.Types.Mixed, required: true },
    submittedAt: { type: Date, default: Date.now },
    isLate: { type: Boolean, default: false },
    action: { type: String, enum: ['submitted', 'returned', 'approved'], default: 'submitted' },
    teacherFeedback: { type: String, default: '' },
    reviewedAt: { type: Date, default: null },
    scorePercent: { type: Number, default: null },
    pointsAwarded: { type: Number, default: null },
  },
  { _id: false }
);

const SubmissionSchema = new Schema(
  {
    task: { type: Schema.Types.ObjectId, ref: 'Task', required: true },
    student: { type: Schema.Types.ObjectId, ref: 'Student', required: true },
    class: { type: Schema.Types.ObjectId, ref: 'Class', required: true },
    answerType: {
      type: String,
      enum: tasksConfig.ANSWER_TYPES,
      default: 'text',
      required: true,
    },
    // Structured payload for photo, text, number, choice, or study submissions
    payload: {
      text: { type: String, default: '' },
      number: { type: Number, default: null },
      selectedIndex: { type: Number, default: null },
      caption: { type: String, default: '' },
      photos: { type: [PhotoRefSchema], default: [] },
      studyProgressRef: { type: Schema.Types.ObjectId, ref: 'StudyProgress', default: null },
      studyCompletedAt: { type: Date, default: null },
    },
    // Legacy compatibility field (populated for text answers / AnalyticsChart)
    content: { type: String, default: '' },
    status: {
      type: String,
      enum: [...tasksConfig.SUBMISSION_STATUSES, 'pending', 'reviewed', 'rejected'],
      default: 'submitted',
    },
    attempts: { type: [AttemptSchema], default: [] },
    isLate: { type: Boolean, default: false },
    scorePercent: { type: Number, default: null, min: 0, max: 100 },
    pointsAwarded: { type: Number, default: 0, min: 0 },
    pointsAwardedAt: { type: Date, default: null },
    // Legacy score alias
    score: { type: Number, default: 0 },
    feedback: { type: String, default: '' },
    teacherFeedback: { type: String, default: '' },
    reviewedAt: { type: Date, default: null },
    reviewedBy: { type: Schema.Types.ObjectId, ref: 'Teacher', default: null },
    submittedDate: { type: Date, default: Date.now },
    // Reserved nullable slot for potential future vision pre-check (not implemented)
    aiCheck: { type: Schema.Types.Mixed, default: null },
  },
  { timestamps: true }
);

SubmissionSchema.index({ student: 1, task: 1 }, { unique: true });
SubmissionSchema.index({ class: 1, status: 1, task: 1 });
SubmissionSchema.index({ task: 1, status: 1, createdAt: 1 });
SubmissionSchema.index({ student: 1, status: 1, updatedAt: -1 });

module.exports = mongoose.model('Submission', SubmissionSchema);
