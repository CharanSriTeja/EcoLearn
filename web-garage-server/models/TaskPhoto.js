const mongoose = require('mongoose');

const { Schema } = mongoose;

const TaskPhotoSchema = new Schema(
  {
    gridFsId: { type: Schema.Types.ObjectId, required: true, unique: true },
    randomKey: { type: String, required: true, unique: true, trim: true },
    student: { type: Schema.Types.ObjectId, ref: 'Student', required: true, index: true },
    task: { type: Schema.Types.ObjectId, ref: 'Task', required: true, index: true },
    classId: { type: Schema.Types.ObjectId, ref: 'Class', required: true, index: true },
    submission: { type: Schema.Types.ObjectId, ref: 'Submission', default: null, index: true },
    mimeType: { type: String, required: true, enum: ['image/jpeg', 'image/png', 'image/webp'] },
    sizeBytes: { type: Number, required: true, min: 1 },
  },
  { timestamps: true }
);

TaskPhotoSchema.index({ createdAt: 1 });

module.exports = mongoose.model('TaskPhoto', TaskPhotoSchema);
