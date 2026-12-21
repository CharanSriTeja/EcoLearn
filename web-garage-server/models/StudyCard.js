const mongoose = require('mongoose');
const { VALID_BANDS } = require('../utils/studentBand');

const { Schema } = mongoose;

const LocalizedStringSchema = new Schema(
  {
    en: { type: String, default: '' },
    te: { type: String, default: '' },
    hi: { type: String, default: '' },
  },
  { _id: false }
);

const McqSchema = new Schema(
  {
    question: { type: String, required: true, trim: true },
    options: {
      type: [String],
      required: true,
      validate: {
        validator: (arr) => Array.isArray(arr) && arr.length >= 2,
        message: 'Each MCQ must have at least 2 options.',
      },
    },
    correctIndex: { type: Number, required: true, min: 0 },
    explanation: { type: String, required: true, trim: true },
  },
  { _id: false }
);

const SourceRefSchema = new Schema(
  {
    pageStart: { type: Number, default: null },
    pageEnd: { type: Number, default: null },
    headingPath: { type: String, default: '', trim: true },
    chunkId: { type: String, default: '', trim: true },
    raw: { type: Schema.Types.Mixed, default: undefined },
  },
  { _id: false }
);

const StudyCardSchema = new Schema(
  {
    chapter: {
      type: Schema.Types.ObjectId,
      ref: 'StudyChapter',
      required: true,
      index: true,
    },
    documentId: {
      type: String,
      required: true,
      trim: true,
      index: true,
    },
    cardId: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },
    order: {
      type: Number,
      required: true,
      min: 1,
    },
    title: {
      type: LocalizedStringSchema,
      required: true,
    },
    hook: {
      type: LocalizedStringSchema,
      required: true,
    },
    keyIdea: {
      type: LocalizedStringSchema,
      required: true,
    },
    localExample: {
      type: LocalizedStringSchema,
      default: () => ({ en: '', te: '', hi: '' }),
    },
    mcqs: {
      type: [McqSchema],
      required: true,
      validate: {
        validator: (arr) => Array.isArray(arr) && arr.length >= 1,
        message: 'StudyCard must have at least one MCQ.',
      },
    },
    sources: {
      type: [SourceRefSchema],
      default: [],
    },
    gameId: {
      type: String,
      default: null,
      trim: true,
    },
    band: {
      type: String,
      enum: VALID_BANDS,
      required: true,
    },
    reviewed: {
      type: Boolean,
      default: false,
    },
    status: {
      type: String,
      enum: ['draft', 'published'],
      default: 'draft',
    },
    version: {
      type: Number,
      default: 1,
      min: 1,
    },
    contentHash: {
      type: String,
      default: '',
    },
    importedAt: {
      type: Date,
      default: Date.now,
    },
  },
  { timestamps: true }
);

StudyCardSchema.index({ chapter: 1, order: 1 }, { unique: true });
StudyCardSchema.index({ chapter: 1, status: 1, order: 1 });
StudyCardSchema.index({ band: 1, status: 1 });

module.exports = mongoose.model('StudyCard', StudyCardSchema);
