const mongoose = require('mongoose');
const { Schema } = mongoose;
const bcrypt = require('bcryptjs');

const { VALID_BANDS } = require('../utils/studentBand');

const StudentSchema = new Schema({
  name: { type: String, required: true },
  email: { type: String, required: true, unique: true },
  password: { type: String, required: true },
  age: { type: Number },
  address: { type: String },
  educationType: { type: String },
  grade: { type: Number, min: 5, max: 12 },
  band: { type: String, enum: VALID_BANDS, default: 'explorer' },
  school: { type: String, required: true },
  profilePicture: { type: String, default: '' },
  ecoPoints: { type: Number, default: 0 },
  streak: { type: Number, default: 0 },
  lastActive: { type: Date },
  
  mentor: { 
    type: Schema.Types.ObjectId, 
    ref: 'Teacher', 
    required: true 
  },
  
  // --- THIS IS THE FIX ---
  // Add the reference to the Class model.
  classId: {
    type: Schema.Types.ObjectId,
    ref: 'Class',
    required: true
  },

}, { timestamps: true });

// Password hashing middleware
StudentSchema.pre('save', async function(next) {
  if (!this.isModified('password')) return next();
  try {
    const salt = await bcrypt.genSalt(10);
    this.password = await bcrypt.hash(this.password, salt);
    next();
  } catch (error) {
    next(error);
  }
});

module.exports = mongoose.model('Student', StudentSchema);
