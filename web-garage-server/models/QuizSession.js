const mongoose = require('mongoose');
const { Schema } = mongoose;
const { VALID_BANDS } = require('../utils/studentBand');

const SessionQuestionSchema = new Schema(
  {
    question: {
      type: Schema.Types.ObjectId,
      ref: 'Question',
      required: true,
    },
    selectedIndex: {
      type: Number,
      default: null,
    },
    correct: {
      type: Boolean,
      default: null,
    },
    answeredAt: {
      type: Date,
      default: null,
    },
  },
  { _id: false }
);

const QuizSessionSchema = new Schema({
  student: {
    type: Schema.Types.ObjectId,
    ref: 'Student',
    required: true,
  },
  mode: {
    type: String,
    enum: ['daily', 'practice', 'lives'],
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
  topic: {
    type: String,
    default: '',
  },
  dateKey: {
    type: String,
    default: null,
  },
  questions: {
    type: [SessionQuestionSchema],
    required: true,
  },
  livesRemaining: {
    type: Number,
    default: 3,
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

QuizSessionSchema.index({ student: 1, createdAt: -1 });
QuizSessionSchema.index({ student: 1, mode: 1, dateKey: 1 });

module.exports = mongoose.model('QuizSession', QuizSessionSchema);
