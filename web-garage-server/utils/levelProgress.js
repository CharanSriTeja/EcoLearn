const GameProgress = require('../models/GameProgress');
const games = require('../config/games');

const {
  MAX_LEVEL,
  PROGRESSION_THRESHOLDS,
  LEVEL_BONUS_POINTS,
  computeStars,
} = games;

function parseRequestedLevel(rawLevel) {
  if (rawLevel === undefined || rawLevel === null || rawLevel === '') {
    return 1;
  }
  const n = typeof rawLevel === 'string' ? Number(rawLevel.trim()) : Number(rawLevel);
  if (!Number.isInteger(n) || n < 1 || n > MAX_LEVEL) {
    const err = new Error(`Invalid level "${rawLevel}". Level must be an integer between 1 and ${MAX_LEVEL}.`);
    err.statusCode = 400;
    throw err;
  }
  return n;
}

async function getOrCreateProgress(studentId, gameId, band) {
  let doc = await GameProgress.findOne({ student: studentId, gameId, band });
  if (!doc) {
    doc = await GameProgress.create({
      student: studentId,
      gameId,
      band,
      highestUnlocked: 1,
      levels: [],
    });
  }
  return doc;
}

async function assertLevelUnlocked(studentId, gameId, band, rawLevel) {
  const level = parseRequestedLevel(rawLevel);
  if (level === 1) {
    return { level, highestUnlocked: 1 };
  }
  const progress = await GameProgress.findOne({ student: studentId, gameId, band }).select('highestUnlocked');
  const highestUnlocked = progress?.highestUnlocked || 1;
  if (level > highestUnlocked) {
    const err = new Error(`Level ${level} is locked. Clear Level ${highestUnlocked} first.`);
    err.statusCode = 403;
    throw err;
  }
  return { level, highestUnlocked };
}

async function recordLevelCompletion({
  studentId,
  game,
  band,
  level,
  scoreFraction,
  dailyCapReached = false,
}) {
  const safeLevel = parseRequestedLevel(level);
  const clampedFraction = Math.max(0, Math.min(1, Number(scoreFraction) || 0));
  const stars = computeStars(clampedFraction);
  const passed = clampedFraction >= PROGRESSION_THRESHOLDS.pass;

  const progress = await getOrCreateProgress(studentId, game.id, band);
  let entry = progress.levels.find((l) => l.level === safeLevel);
  const prevStars = entry ? entry.stars : 0;
  const previouslyCleared = Boolean(entry?.clearedAt);

  if (!entry) {
    progress.levels.push({
      level: safeLevel,
      stars: 0,
      bestScoreFraction: 0,
      attempts: 0,
      clearedAt: null,
      bonusAwarded: false,
    });
    entry = progress.levels[progress.levels.length - 1];
  }

  entry.attempts += 1;
  if (clampedFraction > entry.bestScoreFraction) {
    entry.bestScoreFraction = Number(clampedFraction.toFixed(4));
  }
  if (stars > entry.stars) {
    entry.stars = stars;
  }

  const firstClear = passed && !previouslyCleared;
  if (passed && !entry.clearedAt) {
    entry.clearedAt = new Date();
  }

  if (passed && safeLevel >= progress.highestUnlocked && safeLevel < MAX_LEVEL) {
    progress.highestUnlocked = safeLevel + 1;
  }

  let bonusPoints = 0;
  if (passed && !dailyCapReached && !entry.bonusAwarded) {
    bonusPoints = LEVEL_BONUS_POINTS[safeLevel] || 10;
    entry.bonusAwarded = true;
  }

  progress.updatedAt = new Date();
  await progress.save();

  const newBadges = [];
  if (firstClear && safeLevel === MAX_LEVEL) {
    newBadges.push({
      id: `${game.id}-master`,
      label: `${game.title} Master`,
    });
  } else if (stars === 3 && prevStars < 3) {
    newBadges.push({
      id: `${game.id}-l${safeLevel}-3star`,
      label: `${game.title} Level ${safeLevel} 3-Star`,
    });
  }

  return {
    level: safeLevel,
    passed,
    stars,
    bestStars: entry.stars,
    firstClear,
    bonusPoints,
    unlockedLevel: progress.highestUnlocked,
    newBadges,
  };
}

function summarizeProgressDoc(game, progressDoc) {
  const levelsMap = new Map();
  for (const lvl of progressDoc?.levels || []) {
    levelsMap.set(lvl.level, lvl);
  }
  const levels = [];
  let totalStars = 0;
  let levelsCleared = 0;
  for (let i = 1; i <= MAX_LEVEL; i += 1) {
    const rec = levelsMap.get(i);
    const stars = rec?.stars || 0;
    totalStars += stars;
    if (rec?.clearedAt) levelsCleared += 1;
    levels.push({
      level: i,
      stars,
      bestScoreFraction: rec?.bestScoreFraction || 0,
      attempts: rec?.attempts || 0,
      cleared: Boolean(rec?.clearedAt),
      bonusAwarded: Boolean(rec?.bonusAwarded),
    });
  }
  return {
    gameId: game.id,
    highestUnlocked: progressDoc?.highestUnlocked || 1,
    totalStars,
    maxStars: MAX_LEVEL * 3,
    levelsCleared,
    levels,
  };
}

module.exports = {
  parseRequestedLevel,
  getOrCreateProgress,
  assertLevelUnlocked,
  recordLevelCompletion,
  summarizeProgressDoc,
};
