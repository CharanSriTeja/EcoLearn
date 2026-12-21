import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import esbuild from 'esbuild';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const frontendRoot = path.resolve(__dirname, '..', '..', '..');
const tempRoot = path.join(frontendRoot, 'node_modules', '.smoke-tmp');

after(() => {
  fs.rmSync(tempRoot, { recursive: true, force: true });
});

const cssStubPlugin = {
  name: 'css-module-stub',
  setup(build) {
    build.onResolve({ filter: /\.css$/ }, (args) => ({
      path: args.path,
      namespace: 'css-stub',
    }));
    build.onLoad({ filter: /.*/, namespace: 'css-stub' }, () => ({
      contents: 'export default new Proxy({}, { get: (_, prop) => String(prop) });',
      loader: 'js',
    }));
  },
};

async function loadFromVirtualEntry(contents) {
  fs.mkdirSync(tempRoot, { recursive: true });
  const outDir = fs.mkdtempSync(path.join(tempRoot, 'mod-'));
  const outfile = path.join(outDir, 'bundle.mjs');
  await esbuild.build({
    stdin: {
      contents,
      resolveDir: frontendRoot,
      loader: 'jsx',
    },
    bundle: true,
    format: 'esm',
    platform: 'node',
    outfile,
    packages: 'external',
    loader: { '.jsx': 'jsx', '.js': 'js', '.json': 'json' },
    plugins: [cssStubPlugin],
    define: {
      'import.meta.env': JSON.stringify({ VITE_API_BASE_URL: '/api' }),
    },
  });
  return import(pathToFileURL(outfile).href);
}

test('every registered game id resolves to a React component', async () => {
  const registryMod = await loadFromVirtualEntry(
    `export { default as registry, getGameById } from './src/games/registry.js';`
  );
  const { registry, getGameById } = registryMod;

  const TARGET_15_IDS = [
    'eco-quiz',
    'waste-sorting-sprint',
    'headline-2050',
    'river-forensic',
    'hidden-water',
    'trophic-domino',
    'eco-match',
    'ocean-cleanup',
    'garden-planner',
    'smog-sleuth',
    'mangrove-shield',
    'greenwash-buster',
    'carbon-budget-city',
    'monsoon-aquifer',
    'carbon-xray',
  ];

  assert.equal(registry.length, 15, 'Expected strictly 15 registered games');
  for (const targetId of TARGET_15_IDS) {
    assert.ok(getGameById(targetId), `Expected target game "${targetId}" in registry`);
  }

  const lazyCache = new Set();
  for (const game of registry) {
    assert.ok(game.id, 'Game entry must have an id');
    const found = getGameById(game.id);
    assert.equal(found?.id, game.id);
    assert.ok(found.component, `Missing component for ${game.id}`);

    if (typeof found.component._init === 'function' && !lazyCache.has(found.component)) {
      lazyCache.add(found.component);
      const resolved = await found.component._payload._result();
      const Comp = resolved?.default || resolved;
      assert.equal(typeof Comp, 'function', `Lazy component for ${game.id} did not resolve to a component`);
    }
  }
});

test('StudentDashboard renders registry games for each band (explorer, achiever, innovator)', async () => {
  const [reactMod, rdomServer, routerMod, i18nextReactMod, appBundle] = await Promise.all([
    import('react'),
    import('react-dom/server'),
    import('react-router-dom'),
    import('react-i18next'),
    loadFromVirtualEntry(`
      export { default as i18n } from './src/i18n/index.js';
      export { default as UserContext } from './src/context/UserContext.jsx';
      export { default as StudentDashboard } from './src/components/StudentDashboard/StudentDashboard.jsx';
      export { default as StudyTasksPage } from './src/pages/StudyTasksPage.jsx';
      export { getGamesForBand } from './src/games/registry.js';
    `),
  ]);

  const React = reactMod.default;
  const { renderToStaticMarkup } = rdomServer;
  const { MemoryRouter } = routerMod;
  const { I18nextProvider } = i18nextReactMod;
  const { i18n, UserContext, StudentDashboard, StudyTasksPage, getGamesForBand } = appBundle;

  for (const band of ['explorer', 'achiever', 'innovator']) {
    const expectedGames = getGamesForBand(band);
    assert.equal(expectedGames.length, 9, `Expected 9 games (6 shared + 3 band) for "${band}"`);

    const html = renderToStaticMarkup(
      React.createElement(
        I18nextProvider,
        { i18n },
        React.createElement(
          MemoryRouter,
          null,
          React.createElement(
            UserContext.Provider,
            {
              value: {
                studentData: {
                  _id: 'student-1',
                  name: 'Aarav',
                  ecoPoints: 120,
                  band,
                  streak: 2,
                },
                isLoading: false,
                refreshStudentData: async () => {},
                lang: 'en',
                setLang: () => {},
              },
            },
            React.createElement(StudentDashboard)
          )
        )
      )
    );

    for (const game of expectedGames) {
      assert.ok(
        html.includes(`/student/play/${game.id}`),
        `Expected dashboard HTML for band "${band}" to link to /student/play/${game.id}`
      );
    }
    assert.ok(
      html.includes('/student/study'),
      `Expected dashboard HTML for band "${band}" to link to /student/study`
    );
    assert.ok(
      !html.includes('Understanding Carbon Footprints'),
      'Expected study task section to be removed from StudentDashboard'
    );
  }

  const studyHtml = renderToStaticMarkup(
    React.createElement(
      I18nextProvider,
      { i18n },
      React.createElement(
        MemoryRouter,
        null,
        React.createElement(
          UserContext.Provider,
          {
            value: {
              studentData: { _id: 'student-1', name: 'Aarav', band: 'explorer' },
              isLoading: false,
              lang: 'en',
              setLang: () => {},
            },
          },
          React.createElement(StudyTasksPage)
        )
      )
    )
  );
  assert.ok(studyHtml.includes('Understanding Carbon Footprints'));
  assert.ok(studyHtml.includes('Mark as Completed'));
});
