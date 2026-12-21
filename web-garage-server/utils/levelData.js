const fs = require('fs');
const path = require('path');

const cache = new Map();

/**
 * Loads level-specific JSON configuration from data/<gameId>/<band>/level-<N>.json.
 * Returns null if no file exists for that game/band/level.
 */
function loadLevelData(gameId, band, level = 1) {
  const safeLevel = Math.max(1, Math.min(5, Number(level) || 1));
  const key = `${gameId}:${band}:${safeLevel}`;
  if (cache.has(key)) {
    return cache.get(key);
  }
  const filePath = path.join(__dirname, '..', 'data', gameId, band, `level-${safeLevel}.json`);
  if (!fs.existsSync(filePath)) {
    cache.set(key, null);
    return null;
  }
  const parsed = JSON.parse(fs.readFileSync(filePath, 'utf-8'));
  cache.set(key, parsed);
  return parsed;
}

module.exports = {
  loadLevelData,
};
