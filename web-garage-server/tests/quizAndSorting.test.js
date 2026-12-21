process.env.JWT_SECRET = 'test-jwt-secret-key';
process.env.MONGO_URI = 'mongodb://127.0.0.1:27017/ecolearn-test';
process.env.GEMINI_API_KEY = 'test-gemini-key';
process.env.CLIENT_ORIGIN = 'http://localhost:5173';

const request = require('supertest');
const mongoose = require('mongoose');
const jwt = require('jsonwebtoken');
const { MongoMemoryServer } = require('mongodb-memory-server');

const app = require('../app');
const Student = require('../models/Student');
const PointsEntry = require('../models/PointsEntry');
const GameResult = require('../models/GameResult');
const Question = require('../models/Question');
const QuizSession = require('../models/QuizSession');
const wasteItems = require('../data/wasteItems.json');

let mongoServer;

function signToken(id, role = 'student') {
  return jwt.sign({ user: { id: id.toString(), role } }, process.env.JWT_SECRET, {
    expiresIn: '1h',
  });
}

async function createStudent(overrides = {}) {
  return Student.create({
    name: 'Test Student',
    email: `student-${Date.now()}-${Math.random()}@test.com`,
    password: 'password123',
    educationType: 'school',
    grade: 6,
    band: 'explorer',
    school: 'Green Valley School',
    mentor: new mongoose.Types.ObjectId(),
    classId: new mongoose.Types.ObjectId(),
    ...overrides,
  });
}

async function seedSampleQuestions({ count = 6, band = 'explorer', reviewed = true } = {}) {
  const docs = [];
  for (let i = 0; i < count; i += 1) {
    docs.push({
      text: { en: `Sample ${reviewed ? 'reviewed' : 'unreviewed'} question ${i}-${Math.random()}` },
      options: [
        { en: 'Option A' },
        { en: 'Option B' },
        { en: 'Option C' },
        { en: 'Option D' },
      ],
      correctIndex: 1,
      explanation: { en: 'Option B is the right environmental fact.' },
      topic: 'climate',
      bands: [band],
      difficulty: 1,
      reviewed,
    });
  }
  return Question.insertMany(docs);
}

describe('Quiz engine, Waste Sorting Sprint, and Legacy game caps', () => {
  beforeAll(async () => {
    mongoServer = await MongoMemoryServer.create();
    await mongoose.connect(mongoServer.getUri());
    await Promise.all([
      Student.init(),
      PointsEntry.init(),
      GameResult.init(),
      Question.init(),
      QuizSession.init(),
    ]);
  });

  afterAll(async () => {
    await mongoose.disconnect();
    if (mongoServer) {
      await mongoServer.stop();
    }
  });

  beforeEach(async () => {
    await Promise.all([
      Student.deleteMany({}),
      PointsEntry.deleteMany({}),
      GameResult.deleteMany({}),
      Question.deleteMany({}),
      QuizSession.deleteMany({}),
    ]);
  });

  test('unreviewed questions are never served and quiz session hides correctIndex and explanation', async () => {
    await seedSampleQuestions({ count: 3, band: 'explorer', reviewed: false });
    await seedSampleQuestions({ count: 5, band: 'explorer', reviewed: true });

    const student = await createStudent({ band: 'explorer' });
    const token = signToken(student._id, 'student');

    const res = await request(app)
      .get('/api/quiz/session?mode=practice')
      .set('x-auth-token', token);

    expect(res.status).toBe(200);
    expect(res.body.questions).toHaveLength(5);
    for (const q of res.body.questions) {
      expect(q.correctIndex).toBeUndefined();
      expect(q.explanation).toBeUndefined();
      expect(q.text.en).not.toMatch(/unreviewed/);
    }
  });

  test('POST /api/quiz/answer grades correctly and server recomputes score ignoring client counts', async () => {
    await seedSampleQuestions({ count: 5, band: 'explorer', reviewed: true });
    const student = await createStudent({ band: 'explorer' });
    const token = signToken(student._id, 'student');

    const sessionRes = await request(app)
      .get('/api/quiz/session?mode=practice')
      .set('x-auth-token', token);
    const { sessionId, questions } = sessionRes.body;

    // Answer 3 out of 5 correctly (correctIndex is 1)
    for (let i = 0; i < questions.length; i += 1) {
      const selectedIndex = i < 3 ? 1 : 0;
      const ansRes = await request(app)
        .post('/api/quiz/answer')
        .set('x-auth-token', token)
        .send({ sessionId, questionId: questions[i]._id, selectedIndex });

      expect(ansRes.status).toBe(200);
      expect(ansRes.body.correct).toBe(i < 3);
      expect(ansRes.body.correctIndex).toBe(1);
      expect(ansRes.body.explanation.en).toBeTruthy();
    }

    // Client tries to spoof 5/5 correct and 999 points
    const submitRes = await request(app)
      .post('/api/game-results')
      .set('x-auth-token', token)
      .send({
        gameId: 'eco-quiz',
        sessionId,
        correct: 5,
        total: 5,
        points: 999,
        runId: 'quiz-recompute-1',
      });

    expect(submitRes.status).toBe(201);
    // Practice maxPoints = 50, server accuracy = 3/5 => 30 points
    expect(submitRes.body).toMatchObject({
      level: 1,
      passed: false,
      stars: 0,
      bonusPoints: 0,
      unlockedLevel: 1,
      pointsAwarded: 30,
      newTotalPoints: 30,
    });
  });

  test('daily mode awards points at most once per calendar day per student', async () => {
    await seedSampleQuestions({ count: 6, band: 'explorer', reviewed: true });
    const student = await createStudent({ band: 'explorer' });
    const token = signToken(student._id, 'student');

    // First daily run
    const s1 = await request(app)
      .get('/api/quiz/session?mode=daily')
      .set('x-auth-token', token);
    expect(s1.status).toBe(200);
    expect(s1.body.questions).toHaveLength(5);

    for (const q of s1.body.questions) {
      await request(app)
        .post('/api/quiz/answer')
        .set('x-auth-token', token)
        .send({ sessionId: s1.body.sessionId, questionId: q._id, selectedIndex: 1 });
    }

    const r1 = await request(app)
      .post('/api/game-results')
      .set('x-auth-token', token)
      .send({
        gameId: 'eco-quiz',
        sessionId: s1.body.sessionId,
        runId: 'daily-run-1',
      });
    expect(r1.status).toBe(201);
    expect(r1.body.pointsAwarded).toBe(30);

    // Clear cooldown timestamp by setting createdAt back >15s so we specifically test the daily cap
    await GameResult.updateMany({}, { $set: { createdAt: new Date(Date.now() - 2 * 60 * 1000) } });

    const s2 = await request(app)
      .get('/api/quiz/session?mode=daily')
      .set('x-auth-token', token);
    expect(s2.status).toBe(200);
    expect(s2.body.dailyAlreadyAwarded).toBe(true);

    const r2 = await request(app)
      .post('/api/game-results')
      .set('x-auth-token', token)
      .send({
        gameId: 'eco-quiz',
        sessionId: s2.body.sessionId,
        runId: 'daily-run-2',
      });
    expect(r2.status).toBe(409);
    expect(r2.body.error).toMatch(/once per day/i);
  });

  test('waste-sorting-sprint grades from answers and rejects unknown items or unexpected total', async () => {
    const student = await createStudent({ band: 'explorer' });
    const token = signToken(student._id, 'student');

    const explorerItems = wasteItems.filter((item) => item.bands.includes('explorer')).slice(0, 10);

    // Reject unknown itemId
    const badItemAnswers = explorerItems.map((item, idx) => ({
      itemId: idx === 0 ? 'unknown-item-xyz' : item.id,
      chosenBin: item.explorerBin,
    }));
    const badRes = await request(app)
      .post('/api/game-results')
      .set('x-auth-token', token)
      .send({
        gameId: 'waste-sorting-sprint',
        answers: badItemAnswers,
        total: 10,
        runId: 'waste-bad-1',
      });
    expect(badRes.status).toBe(400);
    expect(badRes.body.error).toMatch(/unknown or invalid itemId/i);

    // Reject unexpected total
    const shortRes = await request(app)
      .post('/api/game-results')
      .set('x-auth-token', token)
      .send({
        gameId: 'waste-sorting-sprint',
        answers: badItemAnswers.slice(1, 4),
        total: 3,
        runId: 'waste-short-1',
      });
    expect(shortRes.status).toBe(400);
    expect(shortRes.body.error).toMatch(/unexpected total/i);

    // Valid 10-item round with 8 correct, 2 wrong (server ignores spoofed correct: 10)
    const validAnswers = explorerItems.map((item, idx) => ({
      itemId: item.id,
      chosenBin: idx < 8 ? item.explorerBin : 'wrong-bin',
    }));
    const okRes = await request(app)
      .post('/api/game-results')
      .set('x-auth-token', token)
      .send({
        gameId: 'waste-sorting-sprint',
        answers: validAnswers,
        correct: 10,
        total: 10,
        runId: 'waste-ok-1',
      });
    expect(okRes.status).toBe(201);
    // 40 * (8/10) = 32
    expect(okRes.body).toMatchObject({
      level: 1,
      passed: true,
      stars: 1,
      firstClear: true,
      bonusPoints: 10,
      unlockedLevel: 2,
      pointsAwarded: 32,
      newTotalPoints: 42,
    });
  });

  test('games enforce maxPoints cap and 3 rewarded plays per day', async () => {
    const student = await createStudent({ band: 'explorer' });
    const token = signToken(student._id, 'student');

    for (let i = 1; i <= 3; i += 1) {
      // Backdate prior results by 1 minute so per-run cooldown doesn't block before daily cap
      if (i > 1) {
        await GameResult.updateMany({}, { $set: { createdAt: new Date(Date.now() - 60 * 1000) } });
      }
      const res = await request(app)
        .post('/api/game-results')
        .set('x-auth-token', token)
        .send({
          gameId: 'ocean-cleanup',
          correct: 6,
          total: 6,
          animalsHelped: 4,
          totalAnimals: 4,
          points: 5000,
          runId: `cap-run-${i}`,
        });
      expect(res.status).toBe(201);
      expect(res.body.pointsAwarded).toBe(40);
    }

    await GameResult.updateMany({}, { $set: { createdAt: new Date(Date.now() - 60 * 1000) } });

    const fourth = await request(app)
      .post('/api/game-results')
      .set('x-auth-token', token)
      .send({
        gameId: 'ocean-cleanup',
        correct: 6,
        total: 6,
        animalsHelped: 4,
        totalAnimals: 4,
        runId: 'cap-run-4',
      });
    expect(fourth.status).toBe(201);
    expect(fourth.body.pointsAwarded).toBe(0);
    expect(fourth.body.bonusPoints).toBe(0);
    expect(fourth.body.stars).toBe(3);
  });

  test('quiz session prefers low-accuracy topics and avoids questions answered correctly in last 7 days', async () => {
    const recentWaterQ = await Question.create({
      text: { en: 'Water Q recently answered correctly' },
      options: [{ en: 'A' }, { en: 'B' }, { en: 'C' }],
      correctIndex: 0,
      explanation: { en: 'A' },
      topic: 'water',
      bands: ['explorer'],
      difficulty: 1,
      reviewed: true,
    });

    const lowAccClimateQs = await Question.insertMany(
      Array.from({ length: 10 }, (_, idx) => ({
        text: { en: `Climate focus Q ${idx}` },
        options: [{ en: 'A' }, { en: 'B' }, { en: 'C' }],
        correctIndex: 0,
        explanation: { en: 'A' },
        topic: 'climate',
        bands: ['explorer'],
        difficulty: 1,
        reviewed: true,
      }))
    );

    const student = await createStudent({ band: 'explorer' });
    const token = signToken(student._id, 'student');

    await GameResult.create({
      student: student._id,
      gameId: 'eco-quiz',
      topic: 'climate',
      band: 'explorer',
      correct: 1,
      total: 10,
      runId: 'prior-low-acc',
      pointsAwarded: 5,
    });

    await QuizSession.create({
      student: student._id,
      mode: 'practice',
      band: 'explorer',
      topic: 'water',
      questions: [{ question: recentWaterQ._id, selectedIndex: 0, correct: true, answeredAt: new Date() }],
      completed: true,
    });

    const res = await request(app)
      .get('/api/quiz/session?mode=practice')
      .set('x-auth-token', token);

    expect(res.status).toBe(200);
    expect(res.body.questions).toHaveLength(10);
    const returnedIds = new Set(res.body.questions.map((q) => q._id));
    expect(returnedIds.has(String(recentWaterQ._id))).toBe(false);
    expect(returnedIds.has(String(lowAccClimateQs[0]._id))).toBe(true);
  });

  test('auto-generates via RAG LLM and saves reviewed:true questions for other students once all existing questions are played', async () => {
    const existing = await seedSampleQuestions({ count: 2, band: 'explorer', reviewed: true });
    const studentA = await createStudent({ band: 'explorer', grade: 7 });
    const studentB = await createStudent({ band: 'explorer', grade: 6 });
    const tokenA = signToken(studentA._id, 'student');
    const tokenB = signToken(studentB._id, 'student');

    await QuizSession.create({
      student: studentA._id,
      mode: 'practice',
      band: 'explorer',
      topic: 'climate',
      questions: existing.map((q) => ({
        question: q._id,
        selectedIndex: 1,
        correct: true,
        answeredAt: new Date(),
      })),
      completed: true,
    });

    const originalFetch = global.fetch;
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        generated_count: 2,
        questions: [
          {
            text: { en: 'Why does planting mangroves protect coastal villages during cyclones?' },
            options: [
              { en: 'They absorb wave energy and reduce storm surge' },
              { en: 'They block sunlight from hitting the sea' },
              { en: 'They increase ocean salinity rapidly' },
              { en: 'They stop rainfall over coastal towns' },
            ],
            correctIndex: 0,
            explanation: { en: 'Mangrove roots dissipate wave energy and stabilize coastal soil.' },
            topic: 'climate',
            subtopic: 'coastal-resilience',
            bands: ['explorer'],
            difficulty: 1,
            source: 'EcoLearn-RAG NCERT',
            reviewed: true,
          },
          {
            text: { en: 'Which human activity adds the largest amount of methane from landfills?' },
            options: [
              { en: 'Stacking clean glass bottles' },
              { en: 'Burying food and wet organic waste without air' },
              { en: 'Sorting aluminum cans for recycling' },
              { en: 'Washing rainwater tanks' },
            ],
            correctIndex: 1,
            explanation: { en: 'Anaerobic decomposition of wet organic waste releases methane gas.' },
            topic: 'climate',
            subtopic: 'landfill-methane',
            bands: ['explorer'],
            difficulty: 1,
            source: 'EcoLearn-RAG NCERT',
            reviewed: true,
          },
        ],
      }),
    });

    try {
      // Student A exhausted all existing questions -> triggers RAG LLM and saves to DB
      const resA = await request(app)
        .get('/api/quiz/session?mode=practice&topic=climate')
        .set('x-auth-token', tokenA);
      expect(resA.status).toBe(200);
      expect(global.fetch).toHaveBeenCalledTimes(1);

      const savedAll = await Question.find({ reviewed: true });
      expect(savedAll).toHaveLength(4);

      const returnedTextsA = resA.body.questions.map((q) => q.text.en);
      expect(returnedTextsA).toContain('Why does planting mangroves protect coastal villages during cyclones?');

      // Student B now gets the newly saved reviewed questions directly from MongoDB without extra LLM calls
      const resB = await request(app)
        .get('/api/quiz/session?mode=practice&topic=climate')
        .set('x-auth-token', tokenB);
      expect(resB.status).toBe(200);
      expect(global.fetch).toHaveBeenCalledTimes(1);
      expect(resB.body.questions).toHaveLength(4);
    } finally {
      global.fetch = originalFetch;
    }
  });
});
