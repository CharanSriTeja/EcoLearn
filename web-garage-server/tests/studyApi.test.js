process.env.JWT_SECRET = 'test-jwt-secret-key';
process.env.MONGO_URI = 'mongodb://127.0.0.1:27017/ecolearn-test';
process.env.CLIENT_ORIGIN = 'http://localhost:5173';

const fs = require('fs');
const os = require('os');
const path = require('path');
const request = require('supertest');
const mongoose = require('mongoose');
const jwt = require('jsonwebtoken');
const { MongoMemoryServer } = require('mongodb-memory-server');

const app = require('../app');
const studyConfig = require('../config/study');
const Student = require('../models/Student');
const PointsEntry = require('../models/PointsEntry');
const StudyChapter = require('../models/StudyChapter');
const StudyCard = require('../models/StudyCard');
const StudyProgress = require('../models/StudyProgress');
const { importStudyCards } = require('../scripts/importStudyCards');

let mongoServer;
const originalAllowDraft = studyConfig.ALLOW_DRAFT_CARDS_FOR_REVIEW;

function signToken(id, role = 'student') {
  return jwt.sign({ user: { id: id.toString(), role } }, process.env.JWT_SECRET, {
    expiresIn: '1h',
  });
}

async function createStudent(overrides = {}) {
  return Student.create({
    name: 'Study Tester',
    email: `study-${Date.now()}-${Math.random()}@test.com`,
    password: 'password123',
    educationType: 'school',
    grade: 10,
    band: 'achiever',
    school: 'Eco High',
    ecoPoints: 0,
    mentor: new mongoose.Types.ObjectId(),
    classId: new mongoose.Types.ObjectId(),
    ...overrides,
  });
}

async function seedChapterWithCards({
  documentId = 'class_10_env',
  title = 'Environmental Resources',
  classLevel = 10,
  band = 'achiever',
  chapterStatus = 'published',
  cards = null,
} = {}) {
  const chapter = await StudyChapter.create({
    documentId,
    title,
    subject: 'Geography',
    classLevel,
    band,
    textbook: 'NCERT',
    cardCount: 2,
    publishedCardCount: chapterStatus === 'published' ? 2 : 0,
    status: chapterStatus,
  });

  const defaultCards = cards || [
    {
      cardId: `${documentId}-001`,
      order: 1,
      title: { en: 'Card One' },
      hook: { en: 'Hook One' },
      keyIdea: { en: 'Key Idea One' },
      localExample: { en: 'Local Example One' },
      mcqs: [
        {
          question: 'Q1 text?',
          options: ['Right A', 'Wrong B', 'Wrong C'],
          correctIndex: 0,
          explanation: 'Secret Explanation Q1',
        },
        {
          question: 'Q2 text?',
          options: ['Wrong A', 'Right B', 'Wrong C'],
          correctIndex: 1,
          explanation: 'Secret Explanation Q2',
        },
        {
          question: 'Q3 text?',
          options: ['Wrong A', 'Wrong B', 'Right C', 'Wrong D'],
          correctIndex: 2,
          explanation: 'Secret Explanation Q3',
        },
      ],
      sources: [{ chunkId: 'c1', headingPath: 'Intro', pageStart: 1, pageEnd: 2 }],
      gameId: 'eco-quiz',
      band,
      reviewed: chapterStatus === 'published',
      status: chapterStatus,
      version: 1,
    },
    {
      cardId: `${documentId}-002`,
      order: 2,
      title: { en: 'Card Two' },
      hook: { en: 'Hook Two' },
      keyIdea: { en: 'Key Idea Two' },
      localExample: { en: '' },
      mcqs: [
        {
          question: 'Q2-1 text?',
          options: ['Wrong A', 'Right B', 'Wrong C'],
          correctIndex: 1,
          explanation: 'Secret Explanation C2-Q1',
        },
        {
          question: 'Q2-2 text?',
          options: ['Right A', 'Wrong B', 'Wrong C'],
          correctIndex: 0,
          explanation: 'Secret Explanation C2-Q2',
        },
        {
          question: 'Q2-3 text?',
          options: ['Wrong A', 'Wrong B', 'Right C'],
          correctIndex: 2,
          explanation: 'Secret Explanation C2-Q3',
        },
      ],
      sources: [{ chunkId: 'c2', headingPath: 'Part 2', pageStart: 3, pageEnd: 3 }],
      gameId: null,
      band,
      reviewed: chapterStatus === 'published',
      status: chapterStatus,
      version: 1,
    },
  ];

  const createdCards = await StudyCard.insertMany(
    defaultCards.map((c) => ({
      chapter: chapter._id,
      documentId,
      ...c,
    }))
  );

  return { chapter, cards: createdCards };
}

beforeAll(async () => {
  mongoServer = await MongoMemoryServer.create();
  await mongoose.connect(mongoServer.getUri());
  await Promise.all([
    Student.init(),
    PointsEntry.init(),
    StudyChapter.init(),
    StudyCard.init(),
    StudyProgress.init(),
  ]);
});

afterEach(async () => {
  studyConfig.ALLOW_DRAFT_CARDS_FOR_REVIEW = originalAllowDraft;
  await Promise.all([
    Student.deleteMany({}),
    PointsEntry.deleteMany({}),
    StudyChapter.deleteMany({}),
    StudyCard.deleteMany({}),
    StudyProgress.deleteMany({}),
  ]);
});

afterAll(async () => {
  studyConfig.ALLOW_DRAFT_CARDS_FOR_REVIEW = originalAllowDraft;
  await mongoose.disconnect();
  if (mongoServer) await mongoServer.stop();
});

describe('Study Cards API (/api/study)', () => {
  test('enforces auth (401) and student-only role (403 for teacher and school_admin)', async () => {
    await request(app).get('/api/study/chapters').expect(401);
    await request(app).get('/api/study/progress').expect(401);

    const teacherToken = signToken(new mongoose.Types.ObjectId(), 'teacher');
    const adminToken = signToken(new mongoose.Types.ObjectId(), 'school_admin');

    await request(app).get('/api/study/chapters').set('x-auth-token', teacherToken).expect(403);
    await request(app).get('/api/study/chapters').set('x-auth-token', adminToken).expect(403);
    await request(app)
      .post('/api/study/cards/any-card/answer')
      .set('x-auth-token', teacherToken)
      .send({ questionIndex: 0, selectedIndex: 0 })
      .expect(403);
  });

  test('hides draft chapters and draft cards when ALLOW_DRAFT_CARDS_FOR_REVIEW is false', async () => {
    studyConfig.ALLOW_DRAFT_CARDS_FOR_REVIEW = false;

    const student = await createStudent();
    const token = signToken(student._id, 'student');

    await seedChapterWithCards({ documentId: 'draft_ch', chapterStatus: 'draft' });
    const pub = await seedChapterWithCards({ documentId: 'pub_ch', chapterStatus: 'published' });
    // Mark card 2 of pub_ch as draft
    await StudyCard.updateOne({ cardId: 'pub_ch-002' }, { $set: { status: 'draft', reviewed: false } });
    await StudyChapter.updateOne({ _id: pub.chapter._id }, { $set: { publishedCardCount: 1 } });

    const listRes = await request(app)
      .get('/api/study/chapters')
      .set('x-auth-token', token)
      .expect(200);

    expect(listRes.body.chapters).toHaveLength(1);
    expect(listRes.body.chapters[0].documentId).toBe('pub_ch');
    expect(listRes.body.chapters[0].cardCount).toBe(1);

    await request(app)
      .get('/api/study/chapters/draft_ch')
      .set('x-auth-token', token)
      .expect(404);

    await request(app)
      .post('/api/study/cards/pub_ch-002/answer')
      .set('x-auth-token', token)
      .send({ questionIndex: 0, selectedIndex: 0 })
      .expect(404);

    await request(app)
      .patch('/api/study/cards/pub_ch-002/review')
      .set('x-auth-token', token)
      .send({ reviewed: true })
      .expect(403);
  });

  test('orders chapters: own class first, then same band, then other bands', async () => {
    studyConfig.ALLOW_DRAFT_CARDS_FOR_REVIEW = false;

    const student = await createStudent({ grade: 10, band: 'achiever' });
    const token = signToken(student._id, 'student');

    await seedChapterWithCards({ documentId: 'other_band_6', title: 'Grade 6', classLevel: 6, band: 'explorer' });
    await seedChapterWithCards({ documentId: 'same_band_9', title: 'Grade 9', classLevel: 9, band: 'achiever' });
    await seedChapterWithCards({ documentId: 'own_class_10', title: 'Grade 10', classLevel: 10, band: 'achiever' });

    const res = await request(app)
      .get('/api/study/chapters')
      .set('x-auth-token', token)
      .expect(200);

    expect(res.body.chapters.map((c) => c.documentId)).toEqual([
      'own_class_10',
      'same_band_9',
      'other_band_6',
    ]);
  });

  test('never leaks correctIndex or explanation before answering; grades idempotently', async () => {
    studyConfig.ALLOW_DRAFT_CARDS_FOR_REVIEW = false;

    const student = await createStudent();
    const token = signToken(student._id, 'student');
    await seedChapterWithCards({ documentId: 'c10_test' });

    const beforeRes = await request(app)
      .get('/api/study/chapters/c10_test')
      .set('x-auth-token', token)
      .expect(200);

    const card1Before = beforeRes.body.cards[0];
    expect(JSON.stringify(card1Before.mcqs)).not.toContain('correctIndex');
    expect(JSON.stringify(card1Before.mcqs)).not.toContain('Secret Explanation');

    // Attempt to complete early before answering all MCQs
    await request(app)
      .post('/api/study/cards/c10_test-001/complete')
      .set('x-auth-token', token)
      .send({ points: 999 })
      .expect(400);

    // Answer Q0 wrongly first (selectedIndex 2, correctIndex is 0)
    const a0First = await request(app)
      .post('/api/study/cards/c10_test-001/answer')
      .set('x-auth-token', token)
      .send({ questionIndex: 0, selectedIndex: 2 })
      .expect(200);

    expect(a0First.body.correct).toBe(false);
    expect(a0First.body.correctIndex).toBe(0);
    expect(a0First.body.explanation).toBe('Secret Explanation Q1');
    expect(a0First.body.alreadyAnswered).toBe(false);

    // Replay Q0 with correct index — must return FIRST stored wrong answer!
    const a0Replay = await request(app)
      .post('/api/study/cards/c10_test-001/answer')
      .set('x-auth-token', token)
      .send({ questionIndex: 0, selectedIndex: 0 })
      .expect(200);

    expect(a0Replay.body.alreadyAnswered).toBe(true);
    expect(a0Replay.body.selectedIndex).toBe(2);
    expect(a0Replay.body.correct).toBe(false);

    // Now GET chapter reveals Q0 answer, still hides Q1 & Q2 explanations
    const midRes = await request(app)
      .get('/api/study/chapters/c10_test')
      .set('x-auth-token', token)
      .expect(200);

    const mcqsMid = midRes.body.cards[0].mcqs;
    expect(mcqsMid[0].userAnswer.correctIndex).toBe(0);
    expect(mcqsMid[1].correctIndex).toBeUndefined();
    expect(mcqsMid[1].explanation).toBeUndefined();
    expect(mcqsMid[2].explanation).toBeUndefined();
  });

  test('awards points once via ledger, ignores tampered client points, handles concurrent completes and chapter bonus', async () => {
    studyConfig.ALLOW_DRAFT_CARDS_FOR_REVIEW = false;

    const student = await createStudent();
    const token = signToken(student._id, 'student');
    await seedChapterWithCards({ documentId: 'c10_pts' });

    // Card 1: 2 of 3 correct -> accuracy = 0.6667 -> round(10 * 0.6667) = 7 points
    await request(app)
      .post('/api/study/cards/c10_pts-001/answer')
      .set('x-auth-token', token)
      .send({ questionIndex: 0, selectedIndex: 0 })
      .expect(200);
    await request(app)
      .post('/api/study/cards/c10_pts-001/answer')
      .set('x-auth-token', token)
      .send({ questionIndex: 1, selectedIndex: 1 })
      .expect(200);
    await request(app)
      .post('/api/study/cards/c10_pts-001/answer')
      .set('x-auth-token', token)
      .send({ questionIndex: 2, selectedIndex: 0 }) // wrong (correctIndex 2)
      .expect(200);

    // Fire 3 concurrent complete calls with tampered client score/points
    const concurrent = await Promise.all([
      request(app)
        .post('/api/study/cards/c10_pts-001/complete')
        .set('x-auth-token', token)
        .send({ points: 5000, accuracy: 1 }),
      request(app)
        .post('/api/study/cards/c10_pts-001/complete')
        .set('x-auth-token', token)
        .send({ points: 5000, accuracy: 1 }),
      request(app)
        .post('/api/study/cards/c10_pts-001/complete')
        .set('x-auth-token', token)
        .send({ points: 5000, accuracy: 1 }),
    ]);

    expect(concurrent.every((r) => r.status === 200)).toBe(true);
    const totalAwardedAcrossConcurrent = concurrent.reduce((sum, r) => sum + r.body.pointsAwarded, 0);
    expect(totalAwardedAcrossConcurrent).toBe(7);
    expect(concurrent.filter((r) => !r.body.alreadyCompleted)).toHaveLength(1);
    expect(concurrent.filter((r) => r.body.alreadyCompleted)).toHaveLength(2);
    expect(concurrent[0].body.nextCard.cardId).toBe('c10_pts-002');

    // Replay later gives 0 points
    const replay = await request(app)
      .post('/api/study/cards/c10_pts-001/complete')
      .set('x-auth-token', token)
      .expect(200);
    expect(replay.body.pointsAwarded).toBe(0);
    expect(replay.body.alreadyCompleted).toBe(true);

    // Complete Card 2 cleanly (3/3 -> 10 pts) + triggers chapter completion bonus (20 pts)
    await request(app)
      .post('/api/study/cards/c10_pts-002/answer')
      .set('x-auth-token', token)
      .send({ questionIndex: 0, selectedIndex: 1 })
      .expect(200);
    await request(app)
      .post('/api/study/cards/c10_pts-002/answer')
      .set('x-auth-token', token)
      .send({ questionIndex: 1, selectedIndex: 0 })
      .expect(200);
    await request(app)
      .post('/api/study/cards/c10_pts-002/answer')
      .set('x-auth-token', token)
      .send({ questionIndex: 2, selectedIndex: 2 })
      .expect(200);

    const completeC2 = await request(app)
      .post('/api/study/cards/c10_pts-002/complete')
      .set('x-auth-token', token)
      .expect(200);

    expect(completeC2.body.pointsAwarded).toBe(10);
    expect(completeC2.body.chapterCompleted).toBe(true);
    expect(completeC2.body.chapterBonus).toBe(20);
    expect(completeC2.body.newTotalPoints).toBe(37); // 7 + 10 + 20
    expect(completeC2.body.nextCard).toBeNull();

    const entries = await PointsEntry.find({ student: student._id }).lean();
    expect(entries).toHaveLength(3);
    expect(entries.every((e) => e.source === 'study')).toBe(true);
    expect(entries.reduce((s, e) => s + e.points, 0)).toBe(37);

    const progRes = await request(app)
      .get('/api/study/progress')
      .set('x-auth-token', token)
      .expect(200);

    expect(progRes.body.cardsCompleted).toBe(2);
    expect(progRes.body.chaptersCompleted).toBe(1);
    expect(progRes.body.totalStudyPoints).toBe(37);
  });

  test('student progress survives card re-import and temporary review toggle updates status cleanly', async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ecolearn-api-reimport-'));
    try {
      const jsonFile = path.join(tmpDir, 'reimport.json');
      const payload = {
        chapter_id: 'c10_reimp',
        chapter: 'Reimport Chapter',
        class_level: 10,
        band: 'achiever',
        cards: [
          {
            card_id: 'c10_reimp-001',
            chapter_id: 'c10_reimp',
            band: 'achiever',
            order: 1,
            title: { en: 'Initial Title' },
            hook: { en: 'Initial Hook' },
            key_idea: { en: 'Initial Key Idea' },
            local_example: { en: '' },
            check: [
              { question: 'Q1', options: ['A', 'B'], correctIndex: 0, explanation: 'Exp 1' },
            ],
            do_next: { game_id: 'eco-quiz' },
            sources: [],
            reviewed: false,
          },
        ],
      };
      fs.writeFileSync(jsonFile, JSON.stringify(payload));
      await importStudyCards({ dirPath: tmpDir, logger: { log: jest.fn(), warn: jest.fn() } });

      const student = await createStudent();
      const token = signToken(student._id, 'student');

      // ALLOW_DRAFT_CARDS_FOR_REVIEW is true by default: temporary review toggle works
      const toggleRes = await request(app)
        .patch('/api/study/cards/c10_reimp-001/review')
        .set('x-auth-token', token)
        .send({ reviewed: true })
        .expect(200);
      expect(toggleRes.body.reviewed).toBe(true);
      expect(toggleRes.body.status).toBe('published');

      // Complete the card
      await request(app)
        .post('/api/study/cards/c10_reimp-001/answer')
        .set('x-auth-token', token)
        .send({ questionIndex: 0, selectedIndex: 0 })
        .expect(200);
      const comp1 = await request(app)
        .post('/api/study/cards/c10_reimp-001/complete')
        .set('x-auth-token', token)
        .expect(200);
      expect(comp1.body.pointsAwarded).toBe(10);

      // Re-import edited card
      payload.cards[0].key_idea.en = 'Edited Key Idea';
      fs.writeFileSync(jsonFile, JSON.stringify(payload));
      await importStudyCards({ dirPath: tmpDir, logger: { log: jest.fn(), warn: jest.fn() } });

      const cardAfter = await StudyCard.findOne({ cardId: 'c10_reimp-001' }).lean();
      expect(cardAfter.version).toBe(2);

      // Re-completing after re-import gives 0 points (progress survived)
      const comp2 = await request(app)
        .post('/api/study/cards/c10_reimp-001/complete')
        .set('x-auth-token', token)
        .expect(200);
      expect(comp2.body.alreadyCompleted).toBe(true);
      expect(comp2.body.pointsAwarded).toBe(0);
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });
});
