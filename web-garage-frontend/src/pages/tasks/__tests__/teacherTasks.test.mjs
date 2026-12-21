import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import esbuild from 'esbuild';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const frontendRoot = path.resolve(__dirname, '..', '..', '..', '..');
const tempRoot = path.join(frontendRoot, 'node_modules', '.tasks-tmp');

after(() => {
  fs.rmSync(tempRoot, { recursive: true, force: true });
});

async function loadTeacherTasksBundle() {
  fs.mkdirSync(tempRoot, { recursive: true });
  const outDir = fs.mkdtempSync(path.join(tempRoot, 'mod-'));
  const outfile = path.join(outDir, 'bundle.mjs');
  await esbuild.build({
    stdin: {
      contents: `
        export { default as i18n } from './src/i18n/index.js';
        export { default as TeacherTasksPanel } from './src/pages/tasks/TeacherTasksPanel.jsx';
        export { default as TeacherReviewQueue } from './src/pages/tasks/TeacherReviewQueue.jsx';
        export { default as SubmissionModal } from './src/components/SubmissionModal/SubmissionModal.jsx';
        export { default as TaskForm } from './src/components/TaskForm/TaskForm.jsx';
        export { default as TeacherDashboard } from './src/components/TeacherDashboard/TeacherDashboard.jsx';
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

test('TeacherTasksPanel and TeacherReviewQueue render tasks, counts, and submissions cleanly', async () => {
  const [reactMod, rdomServer, routerMod, i18nextReactMod, bundle] = await Promise.all([
    import('react'),
    import('react-dom/server'),
    import('react-router-dom'),
    import('react-i18next'),
    loadTeacherTasksBundle(),
  ]);

  const React = reactMod.default;
  const { renderToStaticMarkup } = rdomServer;
  const { MemoryRouter } = routerMod;
  const { I18nextProvider } = i18nextReactMod;
  const { i18n, TeacherTasksPanel, TeacherReviewQueue, SubmissionModal, TaskForm, TeacherDashboard } = bundle;

  const sampleClasses = [{ _id: 'c1', name: 'Class 10A', students: [{ _id: 's1', name: 'Asha' }] }];
  const sampleTasks = [
    {
      _id: 't1',
      title: 'Water Meter Audit',
      instructions: 'Record home meter reading.',
      answerType: 'number',
      config: { unit: 'kL' },
      dueDate: '2026-12-20T12:00:00.000Z',
      points: 40,
      classId: 'c1',
      status: 'published',
      counts: { submitted: 1, returned: 0, approved: 0, notSubmitted: 0 },
    },
  ];
  const sampleSubs = [
    {
      _id: 'sub1',
      student: { _id: 's1', name: 'Asha' },
      task: { _id: 't1', title: 'Water Meter Audit', answerType: 'number', points: 40 },
      class: { _id: 'c1', name: 'Class 10A' },
      answerType: 'number',
      status: 'submitted',
      payload: { number: 18 },
      submittedDate: '2026-12-16T08:00:00.000Z',
    },
  ];

  const tasksHtml = renderToStaticMarkup(
    React.createElement(
      I18nextProvider,
      { i18n },
      React.createElement(
        MemoryRouter,
        null,
        React.createElement(TeacherTasksPanel, { tasks: sampleTasks, classes: sampleClasses })
      )
    )
  );
  assert.ok(tasksHtml.includes('Water Meter Audit'));
  assert.ok(tasksHtml.includes('To review: 1'));

  const queueHtml = renderToStaticMarkup(
    React.createElement(
      I18nextProvider,
      { i18n },
      React.createElement(
        MemoryRouter,
        null,
        React.createElement(TeacherReviewQueue, {
          submissions: sampleSubs,
          classes: sampleClasses,
          tasks: sampleTasks,
        })
      )
    )
  );
  assert.ok(queueHtml.includes('Asha'));
  assert.ok(queueHtml.includes('Water Meter Audit'));

  const formHtml = renderToStaticMarkup(
    React.createElement(
      I18nextProvider,
      { i18n },
      React.createElement(TaskForm, {
        onSubmit: () => {},
        onClose: () => {},
        classes: sampleClasses,
        students: sampleClasses[0].students,
      })
    )
  );
  assert.ok(formHtml.includes('Preview as Student'));

  const modalHtml = renderToStaticMarkup(
    React.createElement(
      I18nextProvider,
      { i18n },
      React.createElement(SubmissionModal, {
        submission: sampleSubs[0],
        onClose: () => {},
        onApprove: () => {},
        onReturn: () => {},
      })
    )
  );
  assert.ok(modalHtml.includes('Approve Full (40 pts)'));
  assert.ok(modalHtml.includes('Return with Feedback'));

  const dashHtml = renderToStaticMarkup(
    React.createElement(
      I18nextProvider,
      { i18n },
      React.createElement(MemoryRouter, null, React.createElement(TeacherDashboard))
    )
  );
  assert.ok(dashHtml.includes('Loading Dashboard...'));
});
