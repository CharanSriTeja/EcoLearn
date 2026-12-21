import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import esbuild from 'esbuild';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const frontendRoot = path.resolve(__dirname, '..', '..', '..', '..');
const tempRoot = path.join(frontendRoot, 'node_modules', '.student-tasks-tmp');

after(() => {
  fs.rmSync(tempRoot, { recursive: true, force: true });
});

async function loadStudentTasksBundle() {
  fs.mkdirSync(tempRoot, { recursive: true });
  const outDir = fs.mkdtempSync(path.join(tempRoot, 'mod-'));
  const outfile = path.join(outDir, 'bundle.mjs');
  await esbuild.build({
    stdin: {
      contents: `
        export { default as i18n } from './src/i18n/index.js';
        export { default as StudentTasksPage } from './src/pages/tasks/StudentTasksPage.jsx';
        export { default as StudentTaskDetail } from './src/pages/tasks/StudentTaskDetail.jsx';
        export { compressAndStripPhoto } from './src/utils/photoCompression.js';
        export { formatLocalDateTimeWithTz } from './src/pages/tasks/tasksApi.js';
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

test('StudentTasksPage and StudentTaskDetail render cleanly and photoCompression validates non-images', async () => {
  const [reactMod, rdomServer, routerMod, i18nextReactMod, bundle] = await Promise.all([
    import('react'),
    import('react-dom/server'),
    import('react-router-dom'),
    import('react-i18next'),
    loadStudentTasksBundle(),
  ]);

  const React = reactMod.default;
  const { renderToStaticMarkup } = rdomServer;
  const { MemoryRouter } = routerMod;
  const { I18nextProvider } = i18nextReactMod;
  const { i18n, StudentTasksPage, StudentTaskDetail, compressAndStripPhoto, formatLocalDateTimeWithTz } =
    bundle;

  assert.equal(formatLocalDateTimeWithTz(null), '—');
  assert.ok(formatLocalDateTimeWithTz('2026-12-20T12:00:00Z').includes('2026'));

  await assert.rejects(
    () => compressAndStripPhoto({ type: 'text/plain', name: 'bad.txt' }),
    /valid image file/
  );

  for (const Comp of [StudentTasksPage, StudentTaskDetail]) {
    const html = renderToStaticMarkup(
      React.createElement(
        I18nextProvider,
        { i18n },
        React.createElement(MemoryRouter, null, React.createElement(Comp))
      )
    );
    assert.ok(html.includes('My Tasks'));
    assert.ok(html.includes('/student/tasks'));
  }
});
