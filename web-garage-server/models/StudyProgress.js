const mongoose = require('mongoose');

const { Schema } = mongoose;

const CardAnswerSchema = new Schema(
  {
    questionIndex: { type: Number, required: true, min: 0 },
    selectedIndex: { type: Number, required: true, min: 0 },
    correct: { type: Boolean, required: true },
    answeredAt: { type: Date, default: Date.now },
  },
  { _id: false }
);

const CardProgressSchema = new Schema(
  {
    cardId: { type: String, required: true, trim: true },
    cardRef: { type: Schema.Types.ObjectId, ref: 'StudyCard', default: null },
    answers: { type: [CardAnswerSchema], default: [] },
    gradedAttempts: { type: Number, default: 0, min: 0 },
    accuracy: { type: Number, default: null, min: 0, max: 1 },
    completedAt: { type: Date, default: null },
    pointsAwarded: { type: Number, default: 0, min: 0 },
  },
  { _id: false }
);

const StudyProgressSchema = new Schema(
  {
    student: {
      type: Schema.Types.ObjectId,
      ref: 'Student',
      required: true,
    },
    chapter: {
      type: Schema.Types.ObjectId,
      ref: 'StudyChapter',
      required: true,
    },
    cards: {
      type: [CardProgressSchema],
      default: [],
    },
    lastCardOrder: {
      type: Number,
      default: 1,
      min: 1,
    },
    chapterCompletedAt: {
      type: Date,
      default: null,
    },
    chapterBonusAwarded: {
      type: Number,
      default: 0,
      min: 0,
    },
  },
  { timestamps: true }
);

StudyProgressSchema.index({ student: 1, chapter: 1 }, { unique: true });
StudyProgressSchema.index({ student: 1, updatedAt: -1 });

module.exports = mongoose.model('StudyProgress', StudyProgressSchema);
