const mongoose = require('mongoose');
const PointsEntry = require('../models/PointsEntry');
const Student = require('../models/Student');

function isTransactionUnsupportedError(err) {
  if (!err) return false;
  return (
    err.code === 20 ||
    err.codeName === 'IllegalOperation' ||
    /Transaction numbers are only allowed on a replica set|Transactions are not supported/i.test(
      err.message || ''
    )
  );
}

async function applyAward(studentId, entryData, session = null) {
  const options = session ? { session } : {};

  // Verify student exists before inserting a ledger entry when not using a transaction
  if (!session) {
    const exists = await Student.exists({ _id: studentId });
    if (!exists) {
      const notFoundError = new Error('Student not found.');
      notFoundError.statusCode = 404;
      throw notFoundError;
    }
  }

  const [entry] = await PointsEntry.create([entryData], options);

  const student = await Student.findByIdAndUpdate(
    studentId,
    { $inc: { ecoPoints: entryData.points } },
    { new: true, ...options }
  );

  if (!student) {
    if (!session && entry && entry._id) {
      await PointsEntry.deleteOne({ _id: entry._id }).catch(() => {});
    }
    const notFoundError = new Error('Student not found.');
    notFoundError.statusCode = 404;
    throw notFoundError;
  }

  return {
    entry,
    newTotalPoints: student.ecoPoints,
  };
}

/**
 * Records a PointsEntry and atomically updates Student.ecoPoints.
 * Uses a MongoDB transaction when supported (replica set), falling back to atomic $inc after insert.
 *
 * @param {string|import('mongoose').Types.ObjectId} studentId
 * @param {{ source: 'game'|'task'|'quiz'|'bonus', sourceId?: any, gameId?: string|null, points: number, meta?: object }} details
 * @returns {Promise<{ entry: object, newTotalPoints: number }>}
 */
async function awardPoints(studentId, { source, sourceId = null, gameId = null, points, meta = {} }) {
  if (typeof points !== 'number' || !Number.isFinite(points) || points < 0) {
    const err = new Error('Invalid points value.');
    err.statusCode = 400;
    throw err;
  }

  const entryData = {
    student: studentId,
    source,
    sourceId,
    gameId,
    points,
    meta,
  };

  let session;
  try {
    session = await mongoose.startSession();
    let result;
    await session.withTransaction(async () => {
      result = await applyAward(studentId, entryData, session);
    });
    return result;
  } catch (err) {
    if (isTransactionUnsupportedError(err)) {
      return applyAward(studentId, entryData, null);
    }
    throw err;
  } finally {
    if (session) {
      await session.endSession().catch(() => {});
    }
  }
}

module.exports = {
  awardPoints,
};
