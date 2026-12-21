require('dotenv').config();
const mongoose = require('mongoose');
const tasksConfig = require('../config/tasks');
const TaskPhoto = require('../models/TaskPhoto');
const Submission = require('../models/Submission');
const { deleteStoredPhoto } = require('../utils/taskPhotos');

async function cleanupExpiredTaskPhotos({
  retentionDays = tasksConfig.PHOTO_RETENTION_DAYS,
  dryRun = false,
  now = new Date(),
  logger = console,
} = {}) {
  const cutoff = new Date(now.getTime() - retentionDays * 24 * 60 * 60 * 1000);
  const expiredPhotos = await TaskPhoto.find({ createdAt: { $lt: cutoff } });

  let deletedCount = 0;
  for (const photo of expiredPhotos) {
    if (!dryRun) {
      if (photo.submission) {
        await Submission.updateOne(
          { _id: photo.submission },
          { $pull: { 'payload.photos': { fileId: photo._id } } }
        ).catch(() => {});
      }
      await deleteStoredPhoto(photo);
    }
    deletedCount += 1;
  }

  logger.log(
    `[cleanupExpiredTaskPhotos] ${dryRun ? '(DRY RUN) ' : ''}retentionDays=${retentionDays}, cutoff=${cutoff.toISOString()}, deleted=${deletedCount}`
  );

  return { dryRun, retentionDays, cutoff, deletedCount };
}

async function main() {
  if (!process.env.MONGO_URI) {
    console.error('Missing MONGO_URI environment variable.');
    process.exit(1);
  }
  const dryRun = process.argv.includes('--dry-run');
  const daysIdx = process.argv.indexOf('--days');
  const retentionDays =
    daysIdx !== -1 && process.argv[daysIdx + 1]
      ? Number.parseInt(process.argv[daysIdx + 1], 10)
      : tasksConfig.PHOTO_RETENTION_DAYS;

  await mongoose.connect(process.env.MONGO_URI);
  try {
    await cleanupExpiredTaskPhotos({ retentionDays, dryRun });
  } finally {
    await mongoose.disconnect().catch(() => {});
  }
}

if (require.main === module) {
  main().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}

module.exports = { cleanupExpiredTaskPhotos };
