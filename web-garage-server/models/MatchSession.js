const mongoose = require('mongoose');
const { Schema } = mongoose;
const { VALID_BANDS } = require('../utils/studentBand');

const MatchSessionSchema = new Schema({
  student: {
    type: Schema.Types.ObjectId,
    ref: 'Student',
    required: true,
    index: true,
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
  packId: {
    type: String,
    required: true,
  },
  topic: {
    type: String,
    required: true,
  },
  totalPairs: {
    type: Number,
    required: true,
    min: 1,
  },
  leftMap: {
    type: Map,
    of: String,
    required: true,
  },
  rightMap: {
    type: Map,
    of: String,
    required: true,
  },
  matchedPairIds: {
    type: [String],
    default: [],
  },
  attempts: {
    type: Number,
    default: 0,
    min: 0,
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

module.exports = mongoose.model('MatchSession', MatchSessionSchema);
