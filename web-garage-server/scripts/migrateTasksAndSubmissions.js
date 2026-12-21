require('dotenv').config();
const mongoose = require('mongoose');
const Task = require('../models/Task');
const Submission = require('../models/Submission');

async function migrateTasksAndSubmissions({ dryRun = false, logger = console } = {}) {
  const tasks = await Task.find({}).lean();
  let tasksUpdated = 0;

  for (const task of tasks) {
    let dirty = false;
    const setFields = {};

    if (!task.answerType) {
      setFields.answerType = 'text';
      dirty = true;
    }
    if (!task.instructions && task.description) {
      setFields.instructions = task.description;
      dirty = true;
    }
    if (!task.status) {
      setFields.status = 'published';
      setFields.publishedAt = task.createdAt || new Date();
      dirty = true;
    }
    if (!task.assignScope) {
      setFields.assignScope =
        Array.isArray(task.assignedTo) && task.assignedTo.length > 0 ? 'selected' : 'class';
      dirty = true;
    }

    if (dirty) {
      tasksUpdated += 1;
      if (!dryRun) {
        await Task.updateOne({ _id: task._id }, { $set: setFields });
      }
    }
  }

  const submissions = await Submission.find({}).lean();
  let subsUpdated = 0;

  for (const sub of submissions) {
    let dirty = false;
    const setFields = {};

    if (!sub.answerType) {
      setFields.answerType = 'text';
      dirty = true;
    }
    if (sub.status === 'pending') {
      setFields.status = 'submitted';
      dirty = true;
    } else if (sub.status === 'reviewed') {
      setFields.status = 'approved';
      dirty = true;
    } else if (sub.status === 'rejected') {
      setFields.status = 'returned';
      dirty = true;
    }

    const effectiveAnswerType = sub.answerType || 'text';
    if (effectiveAnswerType === 'text' && (!sub.payload || !sub.payload.text) && sub.content) {
      setFields['payload.text'] = sub.content;
      dirty = true;
    }
    if (!sub.pointsAwarded && sub.score > 0) {
      setFields.pointsAwarded = sub.score;
      setFields.pointsAwardedAt = sub.updatedAt || sub.createdAt || new Date();
      dirty = true;
    }
    if (!sub.teacherFeedback && sub.feedback) {
      setFields.teacherFeedback = sub.feedback;
      dirty = true;
    }
    if ((!sub.attempts || sub.attempts.length === 0) && sub.content) {
      setFields.attempts = [
        {
          payload: { text: sub.content },
          submittedAt: sub.submittedDate || sub.createdAt || new Date(),
          isLate: false,
          action: setFields.status || sub.status,
          teacherFeedback: sub.feedback || '',
          reviewedAt: sub.status === 'reviewed' || sub.status === 'rejected' ? sub.updatedAt : null,
          pointsAwarded: sub.score || 0,
        },
      ];
      dirty = true;
    }

    if (dirty) {
      subsUpdated += 1;
      if (!dryRun) {
        await Submission.updateOne({ _id: sub._id }, { $set: setFields });
      }
    }
  }

  logger.log(
    `[migrateTasksAndSubmissions] ${dryRun ? '(DRY RUN) ' : ''}tasksUpdated=${tasksUpdated}, submissionsUpdated=${subsUpdated}`
  );

  return { dryRun, tasksUpdated, submissionsUpdated: subsUpdated };
}

async function main() {
  if (!process.env.MONGO_URI) {
    console.error('Missing MONGO_URI environment variable.');
    process.exit(1);
  }
  const dryRun = process.argv.includes('--dry-run');
  await mongoose.connect(process.env.MONGO_URI);
  try {
    await migrateTasksAndSubmissions({ dryRun });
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

module.exports = { migrateTasksAndSubmissions };
