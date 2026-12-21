const mongoose = require('mongoose');
const { Schema } = mongoose;
const { VALID_BANDS } = require('../utils/studentBand');

const QUIZ_TOPICS = [
  'climate',
  'water',
  'waste',
  'energy',
  'biodiversity',
  'pollution',
  'sustainable-living',
];

const LocalizedTextSchema = new Schema(
  {
    en: {
      type: String,
      required: [true, 'English text is required.'],
      trim: true,
    },
    te: { type: String, trim: true, default: '' },
    hi: { type: String, trim: true, default: '' },
  },
  { _id: false }
);

const QuestionSchema = new Schema({
  text: {
    type: LocalizedTextSchema,
    required: true,
  },
  options: {
    type: [LocalizedTextSchema],
    required: true,
    validate: [
      {
        validator(opts) {
          return Array.isArray(opts) && opts.length >= 3 && opts.length <= 4;
        },
        message: 'Questions must have 3 or 4 options.',
      },
      {
        validator(opts) {
          if (!Array.isArray(opts)) return false;
          const normalized = opts.map((o) => (o?.en || '').trim().toLowerCase());
          return normalized.every(Boolean) && new Set(normalized).size === normalized.length;
        },
        message: 'Options must be non-empty and must not contain duplicates.',
      },
    ],
  },
  correctIndex: {
    type: Number,
    required: true,
    validate: {
      validator(value) {
        return (
          Number.isInteger(value) &&
          Array.isArray(this.options) &&
          value >= 0 &&
          value < this.options.length
        );
      },
      message: 'correctIndex must reference exactly one valid option.',
    },
  },
  explanation: {
    type: LocalizedTextSchema,
    required: true,
  },
  topic: {
    type: String,
    required: true,
    enum: QUIZ_TOPICS,
  },
  subtopic: {
    type: String,
    trim: true,
    default: '',
  },
  bands: {
    type: [
      {
        type: String,
        enum: VALID_BANDS,
      },
    ],
    required: true,
    validate: {
      validator(arr) {
        return Array.isArray(arr) && arr.length > 0;
      },
      message: 'At least one student band is required.',
    },
  },
  difficulty: {
    type: Number,
    enum: [1, 2, 3],
    default: 1,
  },
  source: {
    type: String,
    trim: true,
    default: '',
  },
  reviewed: {
    type: Boolean,
    default: false,
    index: true,
  },
  createdAt: {
    type: Date,
    default: Date.now,
  },
});

QuestionSchema.index({ 'text.en': 1 }, { unique: true });
QuestionSchema.index({ reviewed: 1, bands: 1, topic: 1 });

const Question = mongoose.model('Question', QuestionSchema);

module.exports = Question;
module.exports.QUIZ_TOPICS = QUIZ_TOPICS;
