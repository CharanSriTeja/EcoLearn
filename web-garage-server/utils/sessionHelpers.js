const Student = require('../models/Student');
const { deriveBand, VALID_BANDS } = require('./studentBand');
const { parseRequestedLevel, assertLevelUnlocked } = require('./levelProgress');
const games = require('../config/games');

function localize(obj) {
  if (typeof obj === 'string') {
    return { en: obj, te: obj, hi: obj };
  }
  const en = obj?.en || '';
  return {
    en,
    te: obj?.te || en,
    hi: obj?.hi || en,
  };
}

function shuffle(items) {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

async function resolveStudentBand(req, res, allowedBands = VALID_BANDS) {
  if (!req.user || req.user.role !== 'student') {
    res.status(403).json({ error: 'Only students can play this game.' });
    return null;
  }
  const student = await Student.findById(req.user.id);
  if (!student) {
    res.status(404).json({ error: 'Student not found.' });
    return null;
  }
  const band = student.band || deriveBand(student.educationType, student.grade) || 'explorer';
  if (!allowedBands.includes(band)) {
    res.status(403).json({
      error: `This game is not available for band "${band}".`,
    });
    return null;
  }
  return { student, band };
}

async function resolveStartContext(req, res, gameId, allowedBands = VALID_BANDS) {
  const ctx = await resolveStudentBand(req, res, allowedBands);
  if (!ctx) return null;
  try {
    const rawLevel = req.body?.level !== undefined ? req.body.level : req.query?.level;
    const { level } = await assertLevelUnlocked(ctx.student._id, gameId, ctx.band, rawLevel);
    const levelConfig = games.getLevelConfig(gameId, ctx.band, level);
    return { ...ctx, level, levelConfig };
  } catch (err) {
    res.status(err.statusCode || 400).json({ error: err.message });
    return null;
  }
}

module.exports = {
  localize,
  shuffle,
  resolveStudentBand,
  resolveStartContext,
};
