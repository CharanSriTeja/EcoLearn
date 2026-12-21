const mongoose = require('mongoose');
const tasksConfig = require('../config/tasks');

const { Schema } = mongoose;

const TaskSchema = new Schema(
  {
    title: { type: String, required: true, trim: true },
    description: { type: String, required: true, trim: true },
    instructions: { type: String, default: '', trim: true },
    answerType: {
      type: String,
      enum: tasksConfig.ANSWER_TYPES,
      default: 'text',
      required: true,
    },
    config: {
      type: Schema.Types.Mixed,
      default: {},
    },
    dueDate: { type: Date, required: true },
    allowLate: { type: Boolean, default: false },
    points: {
      type: Number,
      required: true,
      min: tasksConfig.MIN_TASK_POINTS,
      max: tasksConfig.MAX_TASK_POINTS,
    },
    classId: { type: Schema.Types.ObjectId, ref: 'Class', required: true },
    teacher: { type: Schema.Types.ObjectId, ref: 'Teacher', required: true },
    assignScope: {
      type: String,
      enum: ['class', 'selected'],
      default: 'class',
    },
    assignedTo: [{ type: Schema.Types.ObjectId, ref: 'Student' }],
    status: {
      type: String,
      enum: tasksConfig.TASK_STATUSES,
      default: 'published',
    },
    resubmitAllowed: { type: Boolean, default: true },
    publishedAt: { type: Date, default: null },
    closedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

TaskSchema.pre('validate', function syncDescriptionAndInstructions(next) {
  if (!this.description && this.instructions) {
    this.description = this.instructions;
  }
  if (!this.instructions && this.description) {
    this.instructions = this.description;
  }
  if (this.status === 'published' && !this.publishedAt) {
    this.publishedAt = this.createdAt || new Date();
  }
  next();
});

TaskSchema.index({ classId: 1, status: 1, dueDate: 1 });
TaskSchema.index({ teacher: 1, status: 1, createdAt: -1 });
TaskSchema.index({ assignedTo: 1, status: 1 });
TaskSchema.index({ answerType: 1, 'config.documentId': 1, status: 1 });

module.exports = mongoose.model('Task', TaskSchema);
