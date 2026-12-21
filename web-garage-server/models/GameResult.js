const mongoose = require('mongoose');
const { Schema } = mongoose;
const { VALID_BANDS } = require('../utils/studentBand');

const GameResultSchema = new Schema({
  student: {
    type: Schema.Types.ObjectId,
    ref: 'Student',
    required: true,
  },
  gameId: {
    type: String,
    required: true,
  },
  topic: {
    type: String,
    default: '',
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
  correct: {
    type: Number,
    default: 0,
    min: 0,
  },
  total: {
    type: Number,
    default: 0,
    min: 0,
  },
  efficiency: {
    type: Number,
    default: null,
    min: 0,
    max: 100,
  },
  predictionAccuracy: {
    type: Number,
    default: null,
    min: 0,
    max: 100,
  },
  runId: {
    type: String,
    required: true,
  },
  mode: {
    type: String,
    default: null,
  },
  dateKey: {
    type: String,
    default: null,
  },
  sessionId: {
    type: Schema.Types.ObjectId,
    default: null,
  },
  pointsAwarded: {
    type: Number,
    required: true,
    min: 0,
  },
  createdAt: {
    type: Date,
    default: Date.now,
  },
});

GameResultSchema.index({ student: 1, runId: 1 }, { unique: true });
GameResultSchema.index({ student: 1, gameId: 1, createdAt: -1 });
GameResultSchema.index(
  { student: 1, gameId: 1, sessionId: 1 },
  {
    unique: true,
    partialFilterExpression: { sessionId: { $type: 'objectId' } },
  }
);

module.exports = mongoose.model('GameResult', GameResultSchema);
