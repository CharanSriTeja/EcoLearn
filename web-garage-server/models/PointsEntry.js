const mongoose = require('mongoose');
const { Schema } = mongoose;

const PointsEntrySchema = new Schema({
  student: {
    type: Schema.Types.ObjectId,
    ref: 'Student',
    required: true,
  },
  source: {
    type: String,
    enum: ['game', 'task', 'quiz', 'study', 'bonus'],
    required: true,
  },
  sourceId: {
    type: Schema.Types.ObjectId,
    default: null,
  },
  gameId: {
    type: String,
    default: null,
  },
  points: {
    type: Number,
    required: true,
    min: 0,
  },
  meta: {
    type: Schema.Types.Mixed,
    default: {},
  },
  createdAt: {
    type: Date,
    default: Date.now,
  },
});

PointsEntrySchema.index({ student: 1, createdAt: -1 });

module.exports = mongoose.model('PointsEntry', PointsEntrySchema);
