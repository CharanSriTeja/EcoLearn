require('dotenv').config();
const fs = require('fs');
const path = require('path');
const mongoose = require('mongoose');
const Question = require('../models/Question');

async function seedQuestions() {
  if (!process.env.MONGO_URI) {
    console.error('Missing MONGO_URI environment variable.');
    process.exit(1);
  }

  const seedPath = path.join(__dirname, '..', 'data', 'questions.seed.json');
  const raw = fs.readFileSync(seedPath, 'utf-8');
  const items = JSON.parse(raw);

  const countBySource = {};
  for (const item of items) {
    const src = item.source || 'unknown';
    countBySource[src] = (countBySource[src] || 0) + 1;
  }

  await mongoose.connect(process.env.MONGO_URI);
  await Question.init();

  let inserted = 0;
  let updated = 0;
  let skippedDuplicates = 0;
  let failed = 0;

  for (const item of items) {
    const normalizedText = (item.text?.en || '').trim();
    const shouldBeReviewed = Boolean(item.reviewed);
    const exists = await Question.findOne({ 'text.en': normalizedText }).select('_id reviewed');
    if (exists) {
      if (shouldBeReviewed && !exists.reviewed) {
        await Question.updateOne({ _id: exists._id }, { $set: { reviewed: true } });
        updated += 1;
      } else {
        skippedDuplicates += 1;
      }
      continue;
    }

    try {
      await Question.create({
        ...item,
        reviewed: shouldBeReviewed,
      });
      inserted += 1;
    } catch (err) {
      if (err.code === 11000) {
        skippedDuplicates += 1;
      } else {
        failed += 1;
        console.error(`Failed to insert question "${normalizedText}":`, err.message);
      }
    }
  }

  console.log('Questions found per source file:', countBySource);
  console.log(`Seed complete. Inserted: ${inserted}, Updated reviewed: ${updated}, Skipped duplicates: ${skippedDuplicates}, Failed: ${failed}`);

  await mongoose.disconnect();
}

if (require.main === module) {
  seedQuestions().catch(async (err) => {
    console.error('Seed script failed:', err);
    await mongoose.disconnect().catch(() => {});
    process.exit(1);
  });
}

module.exports = { seedQuestions };
