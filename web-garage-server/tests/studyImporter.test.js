process.env.JWT_SECRET = 'test-jwt-secret-key';
process.env.MONGO_URI = 'mongodb://127.0.0.1:27017/ecolearn-test';

const fs = require('fs');
const os = require('os');
const path = require('path');
const mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server');

const StudyChapter = require('../models/StudyChapter');
const StudyCard = require('../models/StudyCard');
const StudyProgress = require('../models/StudyProgress');
const PointsEntry = require('../models/PointsEntry');
const { importStudyCards } = require('../scripts/importStudyCards');

let mongoServer;
let tmpDirs = [];

function createTempDir() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ecolearn-study-test-'));
  tmpDirs.push(dir);
  return dir;
}

function makeSampleChapter(overrides = {}) {
  return {
    chapter_id: 'class_10_sample',
    chapter: 'Sample Eco Chapter',
    class_level: 10,
    band: 'achiever',
    model: 'test-model',
    generated_at: '2026-12-15T23:00:00Z',
    status: 'in_progress',
    total_source_chunks: 5,
    cards: [
      {
        card_id: 'class_10_sample-001',
        chapter_id: 'class_10_sample',
        band: 'achiever',
        order: 1,
        title: { en: 'Soil Conservation' },
        hook: { en: 'How can farming protect topsoil?' },
        key_idea: { en: 'Contour ploughing slows water runoff on slopes.' },
        local_example: { en: 'Used across Himalayan hill terraces.' },
        check: [
          {
            question: 'What does contour ploughing slow down?',
            options: ['Water runoff', 'Wind speed', 'Plant growth'],
            correctIndex: 0,
            explanation: 'Ploughing along contour lines slows water flow down slopes.',
          },
          {
            question: 'Where is terrace farming common?',
            options: ['Deserts', 'Hills', 'Oceans', 'Arctic'],
            correctIndex: 1,
            explanation: 'Steep hills benefit from step terraces.',
          },
          {
            question: 'Why protect topsoil?',
            options: ['Contains humus', 'Turns into rock', 'Causes floods'],
            correctIndex: 0,
            explanation: 'Topsoil holds nutrients needed for crops.',
          },
        ],
        do_next: { game_id: 'eco-quiz' },
        sources: [
          {
            chunk_id: 'sample_chunk_001',
            breadcrumb: 'Resources > Soil',
            page_start: 4,
            page_end: 5,
            extra_note: 'kept-in-raw',
          },
        ],
        reviewed: false,
      },
      {
        card_id: 'class_10_sample-002',
        chapter_id: 'class_10_sample',
        band: 'achiever',
        order: 2,
        title: { en: 'Reviewed Card' },
        hook: { en: 'What makes a resource renewable?' },
        key_idea: { en: 'Natural processes replenish solar and wind flows continuously.' },
        local_example: { en: '' },
        check: [
          {
            question: 'Which source is renewable?',
            options: ['Solar', 'Coal', 'Petroleum'],
            correctIndex: 0,
            explanation: 'Sunlight continuously reaches Earth.',
          },
        ],
        do_next: null,
        sources: [{ chunk_id: 'sample_chunk_002', breadcrumb: 'Energy', page_start: 8, page_end: 8 }],
        reviewed: true,
      },
    ],
    ...overrides,
  };
}

beforeAll(async () => {
  mongoServer = await MongoMemoryServer.create();
  await mongoose.connect(mongoServer.getUri());
  await Promise.all([
    StudyChapter.init(),
    StudyCard.init(),
    StudyProgress.init(),
    PointsEntry.init(),
  ]);
});

afterEach(async () => {
  await Promise.all([
    StudyChapter.deleteMany({}),
    StudyCard.deleteMany({}),
    StudyProgress.deleteMany({}),
    PointsEntry.deleteMany({}),
  ]);
  for (const dir of tmpDirs) {
    fs.rmSync(dir, { recursive: true, force: true });
  }
  tmpDirs = [];
});

afterAll(async () => {
  await mongoose.disconnect();
  if (mongoServer) await mongoServer.stop();
});

describe('Study Cards Importer & Models', () => {
  const quietLogger = { log: jest.fn(), warn: jest.fn() };

  test('imports real EcoLearn-RAG/study_cards JSON files accurately with draft default for reviewed:false', async () => {
    const ragDir = path.resolve(__dirname, '..', '..', 'EcoLearn-RAG', 'study_cards');
    const summary = await importStudyCards({ dirPath: ragDir, logger: quietLogger });

    expect(summary.filesProcessed).toBeGreaterThanOrEqual(2);
    expect(summary.created).toBeGreaterThan(0);
    expect(summary.invalid).toBe(0);

    const chapters = await StudyChapter.find({}).sort({ documentId: 1 }).lean();
    expect(chapters.some((c) => c.documentId === 'class_10_agriculture')).toBe(true);
    expect(chapters.some((c) => c.documentId === 'class_10_minerals_and_energy_resources')).toBe(true);

    const draftCards = await StudyCard.find({ reviewed: false }).lean();
    expect(draftCards.length).toBeGreaterThan(0);
    expect(draftCards.every((c) => c.status === 'draft')).toBe(true);
  });

  test('dry-run validates and summarizes without writing to DB', async () => {
    const dir = createTempDir();
    fs.writeFileSync(path.join(dir, 'sample.json'), JSON.stringify(makeSampleChapter()));

    const summary = await importStudyCards({ dirPath: dir, dryRun: true, logger: quietLogger });
    expect(summary.dryRun).toBe(true);
    expect(summary.created).toBe(2);
    expect(summary.warnings.some((w) => w.includes('extra_note'))).toBe(true);

    expect(await StudyChapter.countDocuments()).toBe(0);
    expect(await StudyCard.countDocuments()).toBe(0);
  });

  test('respects reviewed flag and --publish-all override', async () => {
    const dir = createTempDir();
    fs.writeFileSync(path.join(dir, 'sample.json'), JSON.stringify(makeSampleChapter()));

    await importStudyCards({ dirPath: dir, logger: quietLogger });
    const card1 = await StudyCard.findOne({ cardId: 'class_10_sample-001' }).lean();
    const card2 = await StudyCard.findOne({ cardId: 'class_10_sample-002' }).lean();
    const ch = await StudyChapter.findOne({ documentId: 'class_10_sample' }).lean();

    expect(card1.status).toBe('draft');
    expect(card2.status).toBe('published');
    expect(ch.status).toBe('published');
    expect(ch.publishedCardCount).toBe(1);
    expect(ch.cardCount).toBe(2);

    const pubSummary = await importStudyCards({ dirPath: dir, publishAll: true, logger: quietLogger });
    expect(pubSummary.updated).toBe(1);
    const card1After = await StudyCard.findOne({ cardId: 'class_10_sample-001' }).lean();
    expect(card1After.status).toBe('published');
  });

  test('sanitizes invalid or band-mismatched gameId to null and reports warning', async () => {
    const dir = createTempDir();
    const data = makeSampleChapter();
    data.cards[0].do_next = { game_id: 'non-existent-game' };
    data.cards[1].do_next = { game_id: 'ocean-cleanup' }; // explorer-only game in achiever card
    fs.writeFileSync(path.join(dir, 'sample.json'), JSON.stringify(data));

    const summary = await importStudyCards({ dirPath: dir, logger: quietLogger });
    expect(summary.warnings.some((w) => w.includes('unknown game_id "non-existent-game"'))).toBe(true);
    expect(summary.warnings.some((w) => w.includes('not enabled for band "achiever"'))).toBe(true);

    const cards = await StudyCard.find({ documentId: 'class_10_sample' }).lean();
    expect(cards.every((c) => c.gameId === null)).toBe(true);
  });

  test('fails loudly with file and card details on malformed card without partial writes', async () => {
    const dir = createTempDir();
    const bad = makeSampleChapter();
    bad.cards[1].check[0].correctIndex = 9;
    fs.writeFileSync(path.join(dir, 'bad_chapter.json'), JSON.stringify(bad));

    await expect(importStudyCards({ dirPath: dir, logger: quietLogger })).rejects.toThrow(
      /bad_chapter\.json card #2 \(class_10_sample-002\) MCQ #1: invalid correctIndex 9/
    );
    expect(await StudyChapter.countDocuments()).toBe(0);
    expect(await StudyCard.countDocuments()).toBe(0);

    const dup = makeSampleChapter();
    dup.cards[1].card_id = dup.cards[0].card_id;
    fs.writeFileSync(path.join(dir, 'bad_chapter.json'), JSON.stringify(dup));
    await expect(importStudyCards({ dirPath: dir, logger: quietLogger })).rejects.toThrow(/duplicate card_id/);
  });

  test('is idempotent on duplicate runs and bumps version without overwriting student progress on edits', async () => {
    const dir = createTempDir();
    const filePath = path.join(dir, 'sample.json');
    fs.writeFileSync(filePath, JSON.stringify(makeSampleChapter()));

    const first = await importStudyCards({ dirPath: dir, publishAll: true, logger: quietLogger });
    expect(first.created).toBe(2);

    const chapter = await StudyChapter.findOne({ documentId: 'class_10_sample' });
    const card1 = await StudyCard.findOne({ cardId: 'class_10_sample-001' });

    const studentId = new mongoose.Types.ObjectId();
    await StudyProgress.create({
      student: studentId,
      chapter: chapter._id,
      lastCardOrder: 2,
      cards: [
        {
          cardId: card1.cardId,
          cardRef: card1._id,
          answers: [{ questionIndex: 0, selectedIndex: 0, correct: true }],
          gradedAttempts: 1,
          completedAt: new Date(),
          pointsAwarded: 10,
          accuracy: 1,
        },
      ],
    });

    // Duplicate run -> skipped, same version
    const second = await importStudyCards({ dirPath: dir, publishAll: true, logger: quietLogger });
    expect(second.created).toBe(0);
    expect(second.updated).toBe(0);
    expect(second.skipped).toBe(2);

    // Edit card 1 content -> bumps card 1 version to 2, skips card 2, keeps progress intact
    const edited = makeSampleChapter();
    edited.cards[0].key_idea.en = 'Updated: Contour ploughing and bunds slow runoff on hills.';
    fs.writeFileSync(filePath, JSON.stringify(edited));

    const third = await importStudyCards({ dirPath: dir, publishAll: true, logger: quietLogger });
    expect(third.created).toBe(0);
    expect(third.updated).toBe(1);
    expect(third.skipped).toBe(1);

    const updatedCard1 = await StudyCard.findOne({ cardId: 'class_10_sample-001' }).lean();
    const unchangedCard2 = await StudyCard.findOne({ cardId: 'class_10_sample-002' }).lean();
    expect(updatedCard1.version).toBe(2);
    expect(unchangedCard2.version).toBe(1);

    const progress = await StudyProgress.findOne({ student: studentId, chapter: chapter._id }).lean();
    expect(progress.cards).toHaveLength(1);
    expect(progress.cards[0].pointsAwarded).toBe(10);
    expect(progress.lastCardOrder).toBe(2);
  });

  test('supports study source in PointsEntry schema', async () => {
    const entry = await PointsEntry.create({
      student: new mongoose.Types.ObjectId(),
      source: 'study',
      sourceId: new mongoose.Types.ObjectId(),
      points: 10,
      meta: { cardId: 'class_10_sample-001' },
    });
    expect(entry.source).toBe('study');
  });
});
