import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import esbuild from 'esbuild';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const frontendRoot = path.resolve(__dirname, '..', '..', '..');
const tempRoot = path.join(frontendRoot, 'node_modules', '.celebration-tmp');

after(() => {
  fs.rmSync(tempRoot, { recursive: true, force: true });
});

async function loadCelebrationBundle() {
  fs.mkdirSync(tempRoot, { recursive: true });
  const outDir = fs.mkdtempSync(path.join(tempRoot, 'mod-'));
  const outfile = path.join(outDir, 'bundle.mjs');
  await esbuild.build({
    stdin: {
      contents: `
        export { default as i18n } from './src/i18n/index.js';
        export { default as ResultCelebration } from './src/games/ResultCelebration.jsx';
        export * as sound from './src/games/sound.js';
      `,
      resolveDir: frontendRoot,
      loader: 'jsx',
    },
    bundle: true,
    format: 'esm',
    platform: 'node',
    outfile,
    packages: 'external',
    loader: { '.jsx': 'jsx', '.js': 'js', '.json': 'json' },
  });
  return import(pathToFileURL(outfile).href);
}

const SAMPLE_GAME = {
  id: 'eco-quiz',
  topic: 'climate',
  title: { en: 'Eco Quiz' },
};

test('sound utility does nothing and never throws when AudioContext or window is unavailable', async () => {
  const { sound } = await loadCelebrationBundle();

  assert.equal(sound.getSoundMuted(), false);
  assert.equal(sound.playStarChime(0), false);
  assert.equal(sound.playWinJingle(3, { unlockedNext: true }), false);
  assert.equal(sound.playLevelUpFanfare(), false);
  assert.equal(sound.playSoftRetryTone(), false);
  assert.equal(sound.triggerStarHaptic(3), false);

  // Also test when window exists without AudioContext
  globalThis.window = {
    localStorage: {
      getItem: () => null,
      setItem: () => {},
    },
  };
  try {
    assert.equal(sound.playWinJingle(2, { unlockedNext: false }), false);
    assert.equal(sound.playSoftRetryTone(), false);
  } finally {
    delete globalThis.window;
  }
});

test('ResultCelebration renders all 4 tiers (retry, pass, 2 stars, 3 stars) with status announcement and controls', async () => {
  const [reactMod, rdomServer, i18nextReactMod, bundle] = await Promise.all([
    import('react'),
    import('react-dom/server'),
    import('react-i18next'),
    loadCelebrationBundle(),
  ]);

  const React = reactMod.default;
  const { renderToStaticMarkup } = rdomServer;
  const { I18nextProvider } = i18nextReactMod;
  const { i18n, ResultCelebration } = bundle;

  const scenarios = [
    {
      name: 'retry',
      response: {
        level: 1,
        passed: false,
        stars: 0,
        firstClear: false,
        bonusPoints: 0,
        unlockedLevel: 1,
        pointsAwarded: 20,
        newTotalPoints: 20,
      },
      lastResult: {
        correct: 4,
        total: 10,
        debrief: [{ title: 'Carbon sinks', text: 'Forests absorb CO2.' }],
      },
      expectedParticles: 0,
      expectedSnippet: 'Keep Growing!',
    },
    {
      name: 'pass',
      response: {
        level: 1,
        passed: true,
        stars: 1,
        firstClear: true,
        bonusPoints: 10,
        unlockedLevel: 2,
        pointsAwarded: 35,
        newTotalPoints: 45,
      },
      expectedParticles: 12,
      expectedSnippet: 'Level 2 unlocked!',
    },
    {
      name: 'two',
      response: {
        level: 2,
        passed: true,
        stars: 2,
        firstClear: false,
        bonusPoints: 0,
        unlockedLevel: 3,
        pointsAwarded: 42,
        newTotalPoints: 87,
      },
      expectedParticles: 20,
      expectedSnippet: 'Great Work!',
    },
    {
      name: 'three',
      response: {
        level: 3,
        passed: true,
        stars: 3,
        firstClear: true,
        bonusPoints: 20,
        unlockedLevel: 4,
        pointsAwarded: 50,
        newTotalPoints: 157,
        newBadges: [{ id: 'eco-quiz-l3-3star', label: 'Eco Quiz Level 3 3-Star' }],
      },
      expectedParticles: 30,
      expectedSnippet: 'Eco Master!',
    },
  ];

  for (const s of scenarios) {
    const html = renderToStaticMarkup(
      React.createElement(
        I18nextProvider,
        { i18n },
        React.createElement(ResultCelebration, {
          game: SAMPLE_GAME,
          localizedTitle: 'Eco Quiz',
          response: s.response,
          lastResult: s.lastResult || { correct: 9, total: 10 },
          selectedLevel: s.response.level,
          highestUnlocked: s.response.unlockedLevel,
          onStartLevel: () => {},
          onBackToLevels: () => {},
          onBackToGames: () => {},
        })
      )
    );

    assert.match(html, /role="status"/);
    assert.match(html, /aria-live="polite"/);
    assert.match(html, /aria-pressed="false"/); // visible mute toggle
    assert.match(html, /min-h-11/); // 44px touch targets
    assert.match(html, /flex-wrap/); // safe 360px wrapping
    assert.ok(html.includes(`data-tier="${s.name}"`), `Missing data-tier="${s.name}"`);
    assert.ok(html.includes(s.expectedSnippet), `Missing "${s.expectedSnippet}" for ${s.name}`);

    const particleCount = (html.match(/data-confetti-particle="true"/g) || []).length;
    assert.equal(particleCount, s.expectedParticles, `Confetti mismatch on ${s.name}`);
  }
});

test('reduced-motion preference renders zero confetti particles on passing celebration', async () => {
  const [reactMod, rdomServer, i18nextReactMod, bundle] = await Promise.all([
    import('react'),
    import('react-dom/server'),
    import('react-i18next'),
    loadCelebrationBundle(),
  ]);

  const React = reactMod.default;
  const { renderToStaticMarkup } = rdomServer;
  const { I18nextProvider } = i18nextReactMod;
  const { i18n, ResultCelebration } = bundle;

  globalThis.window = {
    matchMedia: (query) => ({
      matches: query === '(prefers-reduced-motion: reduce)',
    }),
  };

  try {
    const html = renderToStaticMarkup(
      React.createElement(
        I18nextProvider,
        { i18n },
        React.createElement(ResultCelebration, {
          game: SAMPLE_GAME,
          localizedTitle: 'Eco Quiz',
          response: {
            level: 3,
            passed: true,
            stars: 3,
            firstClear: true,
            bonusPoints: 20,
            unlockedLevel: 4,
            pointsAwarded: 50,
            newTotalPoints: 150,
          },
          lastResult: { correct: 10, total: 10 },
          selectedLevel: 3,
          highestUnlocked: 4,
          onStartLevel: () => {},
          onBackToLevels: () => {},
          onBackToGames: () => {},
        })
      )
    );

    const particleCount = (html.match(/data-confetti-particle="true"/g) || []).length;
    assert.equal(particleCount, 0, 'Expected zero confetti particles under prefers-reduced-motion');
    assert.match(html, /\+70/); // Points appear statically without 0 count-up flash
  } finally {
    delete globalThis.window;
  }
});
