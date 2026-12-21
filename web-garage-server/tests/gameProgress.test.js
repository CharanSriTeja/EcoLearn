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
const GameProgress = require('../models/GameProgress');
const GameSession = require('../models/GameSession');
const Question = require('../models/Question');
const QuizSession = require('../models/QuizSession');

let mongoServer;

function signToken(id, role = 'student') {
  return jwt.sign({ user: { id: id.toString(), role } }, process.env.JWT_SECRET, {
    expiresIn: '1h',
  });
}

async function createStudent(overrides = {}) {
  return Student.create({
    name: 'Progress Student',
    email: `prog-${Date.now()}-${Math.random()}@test.com`,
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

async function createQuizSessionWithScore(studentId, level, correctCount, totalCount = 10) {
  const qs = [];
  for (let i = 0; i < totalCount; i += 1) {
    qs.push({
      text: { en: `Prog Q ${i}-${Math.random()}` },
      options: [{ en: 'A' }, { en: 'B' }, { en: 'C' }],
      correctIndex: 0,
      explanation: { en: 'A is correct' },
      topic: 'climate',
      bands: ['explorer', 'achiever', 'innovator'],
      difficulty: 1,
      reviewed: true,
    });
  }
  const inserted = await Question.insertMany(qs);
  return QuizSession.create({
    student: studentId,
    mode: 'practice',
    band: 'explorer',
    level,
    topic: 'climate',
    questions: inserted.map((q, idx) => ({
      question: q._id,
      selectedIndex: idx < correctCount ? 0 : 1,
      correct: idx < correctCount,
      answeredAt: new Date(),
    })),
    completed: true,
  });
}

describe('Level progression & GET /api/game-progress', () => {
  beforeAll(async () => {
    mongoServer = await MongoMemoryServer.create();
    await mongoose.connect(mongoServer.getUri());
    await Promise.all([
      Student.init(),
      PointsEntry.init(),
      GameResult.init(),
      GameProgress.init(),
      GameSession.init(),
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
      GameProgress.deleteMany({}),
      GameSession.deleteMany({}),
      Question.deleteMany({}),
      QuizSession.deleteMany({}),
    ]);
  });

  test('locked level is rejected with 403 on both session start and direct submit', async () => {
    const student = await createStudent({ band: 'explorer' });
    const token = signToken(student._id, 'student');

    const startLocked = await request(app)
      .post('/api/river-forensic/start')
      .set('x-auth-token', token)
      .send({ level: 2 });
    expect(startLocked.status).toBe(403);
    expect(startLocked.body.error).toMatch(/locked/i);

    const oceanLocked = await request(app)
      .post('/api/ocean-cleanup/start')
      .set('x-auth-token', token)
      .send({ level: 3 });
    expect(oceanLocked.status).toBe(403);

    const directLocked = await request(app)
      .post('/api/game-results')
      .set('x-auth-token', token)
      .send({
        gameId: 'ocean-cleanup',
        level: 2,
        correct: 6,
        total: 6,
        animalsHelped: 4,
        totalAnimals: 4,
        runId: 'locked-direct-1',
      });
    expect(directLocked.status).toBe(403);
    expect(directLocked.body.error).toMatch(/locked/i);
  });

  test('level unlocks only after server-computed pass (>= 0.70) and computes star thresholds accurately', async () => {
    const student = await createStudent({ band: 'explorer' });
    const token = signToken(student._id, 'student');

    // Failing run: 6/10 = 0.60 < 0.70
    const failSession = await createQuizSessionWithScore(student._id, 1, 6, 10);
    const failRes = await request(app)
      .post('/api/game-results')
      .set('x-auth-token', token)
      .send({ gameId: 'eco-quiz', sessionId: failSession._id.toString(), runId: 'prog-fail-1' });
    expect(failRes.status).toBe(201);
    expect(failRes.body).toMatchObject({
      level: 1,
      passed: false,
      stars: 0,
      bestStars: 0,
      firstClear: false,
      bonusPoints: 0,
      unlockedLevel: 1,
    });

    // Ensure Level 2 is still locked
    const stillLocked = await request(app)
      .post('/api/garden-planner/start')
      .set('x-auth-token', token)
      .send({ level: 2 });
    expect(stillLocked.status).toBe(403);

    await GameResult.updateMany({}, { $set: { createdAt: new Date(Date.now() - 60 * 1000) } });

    // Passing run: 9/10 = 0.90 -> 2 stars, bonus +10, unlocks Level 2
    const passSession = await createQuizSessionWithScore(student._id, 1, 9, 10);
    const passRes = await request(app)
      .post('/api/game-results')
      .set('x-auth-token', token)
      .send({ gameId: 'eco-quiz', sessionId: passSession._id.toString(), runId: 'prog-pass-1' });
    expect(passRes.status).toBe(201);
    expect(passRes.body).toMatchObject({
      level: 1,
      passed: true,
      stars: 2,
      bestStars: 2,
      firstClear: true,
      bonusPoints: 10,
      unlockedLevel: 2,
      pointsAwarded: 45,
      newTotalPoints: 85, // 30 from failed run + 45 + 10 bonus
    });

    await GameResult.updateMany({}, { $set: { createdAt: new Date(Date.now() - 60 * 1000) } });

    // Level 2 quiz session should now be allowed to start
    const s2 = await createQuizSessionWithScore(student._id, 2, 10, 10);
    const l2Res = await request(app)
      .post('/api/game-results')
      .set('x-auth-token', token)
      .send({ gameId: 'eco-quiz', sessionId: s2._id.toString(), runId: 'prog-pass-l2' });
    expect(l2Res.status).toBe(201);
    expect(l2Res.body).toMatchObject({
      level: 2,
      passed: true,
      stars: 3,
      bestStars: 3,
      firstClear: true,
      bonusPoints: 15,
      unlockedLevel: 3,
    });
  });

  test('level-clear bonus awarded once per (student, game, level) ever, and bestStars never decreases', async () => {
    const student = await createStudent({ band: 'explorer' });
    const token = signToken(student._id, 'student');

    const first = await request(app)
      .post('/api/game-results')
      .set('x-auth-token', token)
      .send({
        gameId: 'ocean-cleanup',
        level: 1,
        correct: 6,
        total: 6,
        animalsHelped: 4,
        totalAnimals: 4,
        runId: 'bonus-once-1',
      });
    expect(first.status).toBe(201);
    expect(first.body).toMatchObject({
      stars: 3,
      bestStars: 3,
      firstClear: true,
      bonusPoints: 10,
      pointsAwarded: 40,
      newTotalPoints: 50,
    });

    await GameResult.updateMany({}, { $set: { createdAt: new Date(Date.now() - 60 * 1000) } });

    // Replay Level 1 with lower passing score (5/6 & 3/4 -> ~0.80 = 1 star)
    const replay = await request(app)
      .post('/api/game-results')
      .set('x-auth-token', token)
      .send({
        gameId: 'ocean-cleanup',
        level: 1,
        correct: 5,
        total: 6,
        animalsHelped: 3,
        totalAnimals: 4,
        runId: 'bonus-once-2',
      });
    expect(replay.status).toBe(201);
    expect(replay.body).toMatchObject({
      stars: 1,
      bestStars: 3,
      firstClear: false,
      bonusPoints: 0,
      unlockedLevel: 2,
    });
  });

  test('daily point cap gives 0 points on 4th+ run while still recording stars and unlocking next level', async () => {
    const student = await createStudent({ band: 'explorer' });
    const token = signToken(student._id, 'student');

    // 3 point-awarding runs on Level 1 (below 3 stars each, passing)
    for (let i = 1; i <= 3; i += 1) {
      if (i > 1) {
        await GameResult.updateMany({}, { $set: { createdAt: new Date(Date.now() - 60 * 1000) } });
      }
      const res = await request(app)
        .post('/api/game-results')
        .set('x-auth-token', token)
        .send({
          gameId: 'ocean-cleanup',
          level: 1,
          correct: 5,
          total: 6,
          animalsHelped: 3,
          totalAnimals: 4,
          runId: `cap-prog-${i}`,
        });
      expect(res.status).toBe(201);
      expect(res.body.pointsAwarded).toBeGreaterThan(0);
    }

    await GameResult.updateMany({}, { $set: { createdAt: new Date(Date.now() - 60 * 1000) } });

    // 4th run clears Level 2 with 3 stars beyond daily cap -> 0 points, 0 bonus, still unlocks Level 3 & records stars
    const fourth = await request(app)
      .post('/api/game-results')
      .set('x-auth-token', token)
      .send({
        gameId: 'ocean-cleanup',
        level: 2,
        correct: 6,
        total: 6,
        animalsHelped: 4,
        totalAnimals: 4,
        runId: 'cap-prog-4',
      });
    expect(fourth.status).toBe(201);
    expect(fourth.body).toMatchObject({
      level: 2,
      passed: true,
      stars: 3,
      bestStars: 3,
      firstClear: true,
      bonusPoints: 0,
      pointsAwarded: 0,
      unlockedLevel: 3,
    });
  });

  test('tampered level, stars, passed, and points are ignored on session-backed submissions', async () => {
    const student = await createStudent({ band: 'explorer' });
    const token = signToken(student._id, 'student');

    const start = await request(app)
      .post('/api/ocean-cleanup/start')
      .set('x-auth-token', token)
      .send({ level: 1 });
    expect(start.status).toBe(201);
    const sessionId = start.body.sessionId;

    const submit = await request(app)
      .post('/api/game-results')
      .set('x-auth-token', token)
      .send({
        gameId: 'ocean-cleanup',
        sessionId,
        level: 5, // spoofed!
        stars: 3, // spoofed!
        passed: true, // spoofed!
        points: 99999, // spoofed!
        correct: 1,
        total: 6,
        animalsHelped: 0,
        totalAnimals: 4,
        runId: 'tamper-run-1',
      });
    expect(submit.status).toBe(201);
    expect(submit.body).toMatchObject({
      level: 1,
      passed: false,
      stars: 0,
      unlockedLevel: 1,
      bonusPoints: 0,
    });
    expect(submit.body.pointsAwarded).toBeLessThanOrEqual(40);
  });

  test('band isolation & GET /api/game-progress return accurate per-band totals', async () => {
    const student = await createStudent({ band: 'explorer' });
    const token = signToken(student._id, 'student');

    // Submit a clear in explorer band
    await request(app)
      .post('/api/game-results')
      .set('x-auth-token', token)
      .send({
        gameId: 'ocean-cleanup',
        level: 1,
        correct: 6,
        total: 6,
        animalsHelped: 4,
        totalAnimals: 4,
        runId: 'band-iso-1',
      });

    const progRes = await request(app)
      .get('/api/game-progress')
      .set('x-auth-token', token);
    expect(progRes.status).toBe(200);
    expect(progRes.body.band).toBe('explorer');
    const oceanProg = progRes.body.games.find((g) => g.gameId === 'ocean-cleanup');
    expect(oceanProg).toMatchObject({
      gameId: 'ocean-cleanup',
      highestUnlocked: 2,
      totalStars: 3,
      maxStars: 15,
      levelsCleared: 1,
    });

    // Move student to achiever band -> eco-quiz progress is isolated by band
    await Student.findByIdAndUpdate(student._id, { band: 'achiever', grade: 10 });
    const achieverProg = await request(app)
      .get('/api/game-progress')
      .set('x-auth-token', token);
    expect(achieverProg.status).toBe(200);
    expect(achieverProg.body.band).toBe('achiever');
    const quizProg = achieverProg.body.games.find((g) => g.gameId === 'eco-quiz');
    expect(quizProg.highestUnlocked).toBe(1);
    expect(quizProg.totalStars).toBe(0);
  });
});
