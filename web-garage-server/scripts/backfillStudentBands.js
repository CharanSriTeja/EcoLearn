require('dotenv').config();
const mongoose = require('mongoose');
const Student = require('../models/Student');
const { deriveBand, VALID_BANDS } = require('../utils/studentBand');

async function backfillStudentBands() {
  if (!process.env.MONGO_URI) {
    console.error('Missing MONGO_URI environment variable.');
    process.exit(1);
  }

  await mongoose.connect(process.env.MONGO_URI);
  console.log('Connected to MongoDB for student band backfill.');

  const students = await Student.find({
    $or: [
      { band: { $exists: false } },
      { band: null },
      { band: { $nin: VALID_BANDS } },
    ],
  }).select('_id educationType grade band');

  let updatedCount = 0;
  for (const student of students) {
    const derived = deriveBand(student.educationType, student.grade) || 'explorer';
    await Student.updateOne(
      { _id: student._id },
      { $set: { band: derived } }
    );
    updatedCount += 1;
  }

  console.log(`Backfill complete. Updated ${updatedCount} student(s).`);
  await mongoose.disconnect();
}

if (require.main === module) {
  backfillStudentBands().catch(async (err) => {
    console.error('Backfill failed:', err);
    await mongoose.disconnect().catch(() => {});
    process.exit(1);
  });
}

module.exports = { backfillStudentBands };
