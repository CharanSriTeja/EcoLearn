const mongoose = require('mongoose');
const { VALID_BANDS } = require('../utils/studentBand');

const { Schema } = mongoose;

const StudyChapterSchema = new Schema(
  {
    documentId: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },
    title: {
      type: String,
      required: true,
      trim: true,
    },
    subject: {
      type: String,
      default: '',
      trim: true,
    },
    classLevel: {
      type: Number,
      default: null,
    },
    band: {
      type: String,
      enum: VALID_BANDS,
      required: true,
    },
    textbook: {
      type: String,
      default: '',
      trim: true,
    },
    cardCount: {
      type: Number,
      default: 0,
      min: 0,
    },
    publishedCardCount: {
      type: Number,
      default: 0,
      min: 0,
    },
    status: {
      type: String,
      enum: ['draft', 'published'],
      default: 'draft',
    },
    sourceMeta: {
      model: { type: String, default: '' },
      generatedAt: { type: Date, default: null },
      sourceStatus: { type: String, default: '' },
      totalSourceChunks: { type: Number, default: 0 },
    },
  },
  { timestamps: true }
);

StudyChapterSchema.index({ band: 1, classLevel: 1, status: 1 });
StudyChapterSchema.index({ status: 1, subject: 1 });

module.exports = mongoose.model('StudyChapter', StudyChapterSchema);
