const mongoose = require('mongoose');
const { Schema } = mongoose;
const { VALID_BANDS } = require('../utils/studentBand');

const CaseProgressSchema = new Schema(
  {
    caseId: { type: String, required: true },
    openedEvidenceIds: { type: [String], default: [] },
    verdict: { type: String, default: null },
    reasonCode: { type: String, default: null },
    verdictCorrect: { type: Boolean, default: null },
    reasonCorrect: { type: Boolean, default: null },
    ruledAt: { type: Date, default: null },
  },
  { _id: false }
);

const GreenwashSessionSchema = new Schema({
  student: {
    type: Schema.Types.ObjectId,
    ref: 'Student',
    required: true,
  },
  band: {
    type: String,
    enum: VALID_BANDS,
    required: true,
  },
  level: {
    type: Number,
    default: 1,
    min: 1,
    max: 5,
  },
  cases: {
    type: [CaseProgressSchema],
    required: true,
  },
  maxEvidencePerCase: {
    type: Number,
    default: 3,
    min: 1,
    max: 5,
  },
  completed: {
    type: Boolean,
    default: false,
  },
  createdAt: {
    type: Date,
    default: Date.now,
  },
});

GreenwashSessionSchema.index({ student: 1, createdAt: -1 });

module.exports = mongoose.model('GreenwashSession', GreenwashSessionSchema);
