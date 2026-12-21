import assert from 'node:assert/strict';
import test from 'node:test';
import {
  THEME_STORAGE_KEY,
  normalizeThemeMode,
  readStoredTheme,
  resolveTheme,
  writeStoredTheme,
} from '../themeUtils.js';

test('normalizeThemeMode defaults invalid values to system', () => {
  assert.equal(normalizeThemeMode('light'), 'light');
  assert.equal(normalizeThemeMode('dark'), 'dark');
  assert.equal(normalizeThemeMode('system'), 'system');
  assert.equal(normalizeThemeMode('invalid'), 'system');
  assert.equal(normalizeThemeMode(null), 'system');
  assert.equal(normalizeThemeMode(undefined), 'system');
});

test('resolveTheme resolves light, dark, and system correctly', () => {
  assert.equal(resolveTheme('light', true), 'light');
  assert.equal(resolveTheme('light', false), 'light');
  assert.equal(resolveTheme('dark', true), 'dark');
  assert.equal(resolveTheme('dark', false), 'dark');
  assert.equal(resolveTheme('system', true), 'dark');
  assert.equal(resolveTheme('system', false), 'light');
  assert.equal(resolveTheme('bogus', true), 'dark');
});

test('readStoredTheme and writeStoredTheme persist under ecolearn-theme', () => {
  const map = new Map();
  const mockStorage = {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, v),
  };

  assert.equal(readStoredTheme(mockStorage), 'system');
  assert.equal(writeStoredTheme(mockStorage, 'dark'), true);
  assert.equal(map.get(THEME_STORAGE_KEY), 'dark');
  assert.equal(readStoredTheme(mockStorage), 'dark');
  assert.equal(writeStoredTheme(mockStorage, 'invalid'), true);
  assert.equal(map.get(THEME_STORAGE_KEY), 'system');
});

test('readStoredTheme and writeStoredTheme handle blocked storage without throwing', () => {
  const blocked = {
    getItem: () => {
      throw new Error('SecurityError');
    },
    setItem: () => {
      throw new Error('QuotaExceededError');
    },
  };

  assert.equal(readStoredTheme(blocked), 'system');
  assert.equal(writeStoredTheme(blocked, 'dark'), false);
  assert.equal(readStoredTheme(null), 'system');
  assert.equal(writeStoredTheme(null, 'light'), false);
});
