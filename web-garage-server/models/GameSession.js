const mongoose = require('mongoose');
const { Schema } = mongoose;
const { VALID_BANDS } = require('../utils/studentBand');

/**
 * Shared session store for Phase 4 & Phase 5 interactive deduction and simulation games.
 * Keeps full hidden game state on the server so clients cannot inspect answers or forge scores.
 */
const GameSessionSchema = new Schema({
  student: {
    type: Schema.Types.ObjectId,
    ref: 'Student',
    required: true,
    index: true,
  },
  gameId: {
    type: String,
    required: true,
    index: true,
  },
  band: {
    type: String,
    enum: VALID_BANDS,
    required: true,
  },
  topic: {
    type: String,
    default: '',
  },
  state: {
    type: Schema.Types.Mixed,
    required: true,
    default: {},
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

GameSessionSchema.index({ student: 1, gameId: 1, createdAt: -1 });

module.exports = mongoose.model('GameSession', GameSessionSchema);
