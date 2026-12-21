import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import esbuild from 'esbuild';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const frontendRoot = path.resolve(__dirname, '..', '..', '..', '..');
const tempRoot = path.join(frontendRoot, 'node_modules', '.study-tmp');

after(() => {
  fs.rmSync(tempRoot, { recursive: true, force: true });
});

async function loadStudyBundle() {
  fs.mkdirSync(tempRoot, { recursive: true });
  const outDir = fs.mkdtempSync(path.join(tempRoot, 'mod-'));
  const outfile = path.join(outDir, 'bundle.mjs');
  await esbuild.build({
    stdin: {
      contents: `
        export { default as i18n } from './src/i18n/index.js';
        export { default as StudyHome } from './src/pages/study/StudyHome.jsx';
        export { default as ChapterOverview } from './src/pages/study/ChapterOverview.jsx';
        export { default as CardReader } from './src/pages/study/CardReader.jsx';
        export { default as ChapterComplete } from './src/pages/study/ChapterComplete.jsx';
        export { formatSourceLine, buildChapterSourceLine } from './src/pages/study/studyNav.js';
      `,
      resolveDir: frontendRoot,
      loader: 'jsx',
    },
    bundle: true,
    format: 'esm',
    platform: 'node',
    outfile,
    packages: 'external',
    define: {
      'import.meta.env': JSON.stringify({ VITE_API_BASE_URL: '/api' }),
    },
    loader: { '.jsx': 'jsx', '.js': 'js', '.json': 'json' },
  });
  return import(pathToFileURL(outfile).href);
}

test('StudyHome, ChapterOverview, CardReader, and ChapterComplete render cleanly and helpers format sources', async () => {
  const [reactMod, rdomServer, routerMod, i18nextReactMod, bundle] = await Promise.all([
    import('react'),
    import('react-dom/server'),
    import('react-router-dom'),
    import('react-i18next'),
    loadStudyBundle(),
  ]);

  const React = reactMod.default;
  const { renderToStaticMarkup } = rdomServer;
  const { MemoryRouter } = routerMod;
  const { I18nextProvider } = i18nextReactMod;
  const { i18n, StudyHome, ChapterOverview, CardReader, ChapterComplete, formatSourceLine, buildChapterSourceLine } =
    bundle;

  const t = i18n.getFixedT('en', 'common');
  assert.equal(
    formatSourceLine({ headingPath: '**TYPES OF FARMING**', pageStart: 1, pageEnd: 3 }, t),
    'TYPES OF FARMING • Pages 1–3'
  );
  assert.equal(
    buildChapterSourceLine({ textbook: 'NCERT', classLevel: 10, subject: 'Geography' }, t),
    'NCERT • Class 10 • Geography'
  );

  for (const PageComp of [StudyHome, ChapterOverview, CardReader]) {
    const html = renderToStaticMarkup(
      React.createElement(
        I18nextProvider,
        { i18n },
        React.createElement(MemoryRouter, null, React.createElement(PageComp))
      )
    );
    assert.ok(html.includes('Study Cards'), 'Should render page shell heading/title');
  }

  const completeHtml = renderToStaticMarkup(
    React.createElement(
      I18nextProvider,
      { i18n },
      React.createElement(
        MemoryRouter,
        null,
        React.createElement(ChapterComplete, {
          chapter: {
            documentId: 'class_10_agriculture',
            title: 'Agriculture',
            suggestedGames: ['eco-quiz'],
          },
          cards: [
            {
              cardId: 'class_10_agriculture-001',
              order: 1,
              title: { en: 'Subsistence Farming' },
              progress: { completedAt: '2026-01-01', accuracy: 0.67, pointsAwarded: 7 },
            },
          ],
          chapterBonus: 20,
          newTotalPoints: 27,
          studentBand: 'achiever',
        })
      )
    )
  );
  assert.ok(completeHtml.includes('Chapter Complete!'));
  assert.ok(completeHtml.includes('Subsistence Farming'));
  assert.ok(completeHtml.includes('Play Eco Quiz'));
});
