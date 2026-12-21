const mongoose = require('mongoose');
const { Schema } = mongoose;
const { VALID_BANDS } = require('../utils/studentBand');

const LevelRecordSchema = new Schema(
  {
    level: {
      type: Number,
      required: true,
      min: 1,
      max: 5,
    },
    stars: {
      type: Number,
      default: 0,
      min: 0,
      max: 3,
    },
    bestScoreFraction: {
      type: Number,
      default: 0,
      min: 0,
      max: 1,
    },
    attempts: {
      type: Number,
      default: 0,
      min: 0,
    },
    clearedAt: {
      type: Date,
      default: null,
    },
    bonusAwarded: {
      type: Boolean,
      default: false,
    },
  },
  { _id: false }
);

const GameProgressSchema = new Schema({
  student: {
    type: Schema.Types.ObjectId,
    ref: 'Student',
    required: true,
  },
  gameId: {
    type: String,
    required: true,
  },
  band: {
    type: String,
    enum: VALID_BANDS,
    required: true,
  },
  levels: {
    type: [LevelRecordSchema],
    default: [],
  },
  highestUnlocked: {
    type: Number,
    default: 1,
    min: 1,
    max: 5,
  },
  updatedAt: {
    type: Date,
    default: Date.now,
  },
});

GameProgressSchema.index({ student: 1, gameId: 1, band: 1 }, { unique: true });

module.exports = mongoose.model('GameProgress', GameProgressSchema);
