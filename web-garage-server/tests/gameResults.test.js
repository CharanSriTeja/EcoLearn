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
const HeadlineSession = require('../models/HeadlineSession');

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

async function createAnsweredQuizSession(studentId, correctCount = 8, totalCount = 10) {
  const qs = [];
  for (let i = 0; i < totalCount; i += 1) {
    qs.push({
      text: { en: `Quiz Q ${i}-${Math.random()}` },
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

describe('POST /api/game-results', () => {
  beforeAll(async () => {
    mongoServer = await MongoMemoryServer.create();
    await mongoose.connect(mongoServer.getUri());
    await Promise.all([
      Student.init(),
      PointsEntry.init(),
      GameResult.init(),
      Question.init(),
      QuizSession.init(),
      HeadlineSession.init(),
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
      HeadlineSession.deleteMany({}),
    ]);
  });

  test('valid result awards points, stores GameResult and PointsEntry, and updates Student.ecoPoints', async () => {
    const student = await createStudent({ band: 'explorer', ecoPoints: 10 });
    const token = signToken(student._id, 'student');
    const session = await createAnsweredQuizSession(student._id, 8, 10);

    const res = await request(app)
      .post('/api/game-results')
      .set('x-auth-token', token)
      .send({
        gameId: 'eco-quiz',
        sessionId: session._id.toString(),
        topic: 'climate',
        timeTaken: 45,
        runId: 'run-valid-1',
      });

    expect(res.status).toBe(201);
    // Practice eco-quiz: round(50 * (8/10)) = 40 + first-clear L1 bonus 10 -> total 10 + 40 + 10 = 60
    expect(res.body).toMatchObject({
      level: 1,
      passed: true,
      stars: 1,
      bestStars: 1,
      firstClear: true,
      bonusPoints: 10,
      unlockedLevel: 2,
      pointsAwarded: 40,
      newTotalPoints: 60,
    });
    expect(Array.isArray(res.body.newBadges)).toBe(true);

    const updatedStudent = await Student.findById(student._id);
    expect(updatedStudent.ecoPoints).toBe(60);

    const entries = await PointsEntry.find({ student: student._id }).sort({ createdAt: 1 });
    expect(entries).toHaveLength(2);
    expect(entries[0].points).toBe(40);
    expect(entries[0].gameId).toBe('eco-quiz');
    expect(entries[0].source).toBe('quiz');
    expect(entries[1].points).toBe(10);
    expect(entries[1].source).toBe('bonus');

    const results = await GameResult.find({ student: student._id });
    expect(results).toHaveLength(1);
    expect(results[0].correct).toBe(8);
    expect(results[0].total).toBe(10);
    expect(results[0].band).toBe('explorer');
  });

  test('unknown game is rejected with 404', async () => {
    const student = await createStudent({ band: 'explorer' });
    const token = signToken(student._id, 'student');

    const res = await request(app)
      .post('/api/game-results')
      .set('x-auth-token', token)
      .send({
        gameId: 'non-existent-game',
        correct: 5,
        total: 5,
        runId: 'run-unknown-1',
      });

    expect(res.status).toBe(404);
    expect(res.body).toEqual({ error: 'Unknown game.' });
  });

  test('wrong band is rejected with 403', async () => {
    // greenwash-buster only allows achiever, not explorer
    const explorerStudent = await createStudent({ band: 'explorer' });
    const token = signToken(explorerStudent._id, 'student');

    const res = await request(app)
      .post('/api/game-results')
      .set('x-auth-token', token)
      .send({
        gameId: 'greenwash-buster',
        sessionId: new mongoose.Types.ObjectId().toString(),
        runId: 'run-wrong-band-1',
      });

    expect(res.status).toBe(403);
    expect(res.body.error).toMatch(/not allowed for band/i);
  });

  test('duplicate runId is rejected with 409', async () => {
    const student = await createStudent({ band: 'explorer' });
    const token = signToken(student._id, 'student');
    const session = await createAnsweredQuizSession(student._id, 5, 10);

    const first = await request(app)
      .post('/api/game-results')
      .set('x-auth-token', token)
      .send({
        gameId: 'eco-quiz',
        sessionId: session._id.toString(),
        runId: 'run-dup-1',
      });
    expect(first.status).toBe(201);

    const duplicate = await request(app)
      .post('/api/game-results')
      .set('x-auth-token', token)
      .send({
        gameId: 'eco-quiz',
        sessionId: session._id.toString(),
        runId: 'run-dup-1',
      });
    expect(duplicate.status).toBe(409);
    expect(duplicate.body).toEqual({ error: 'Duplicate runId.' });

    const updatedStudent = await Student.findById(student._id);
    expect(updatedStudent.ecoPoints).toBe(25);
  });

  test('cooldown is enforced with 429', async () => {
    const student = await createStudent({ band: 'explorer', grade: 6 });
    const token = signToken(student._id, 'student');

    const first = await request(app)
      .post('/api/game-results')
      .set('x-auth-token', token)
      .send({
        gameId: 'ocean-cleanup',
        correct: 5,
        total: 6,
        animalsHelped: 3,
        totalAnimals: 4,
        runId: 'run-cd-1',
      });
    expect(first.status).toBe(201);

    const second = await request(app)
      .post('/api/game-results')
      .set('x-auth-token', token)
      .send({
        gameId: 'ocean-cleanup',
        correct: 6,
        total: 6,
        animalsHelped: 4,
        totalAnimals: 4,
        runId: 'run-cd-2',
      });
    expect(second.status).toBe(429);
    expect(second.body.error).toMatch(/cooldown/i);
  });

  test('client-sent points and timeTaken are ignored and server caps at maxPoints', async () => {
    const student = await createStudent({
      educationType: 'ug',
      grade: undefined,
      band: 'innovator',
    });
    const token = signToken(student._id, 'student');
    const session = await HeadlineSession.create({
      student: student._id,
      band: 'innovator',
      seed: 'cap-seed',
      cardIds: Array.from({ length: 25 }, (_, i) => `inn-${String(i + 1).padStart(2, '0')}`),
      meters: { carbon: 55, livelihoods: 55, water: 55, trust: 55 },
      history: Array.from({ length: 25 }, (_, i) => ({
        stepIndex: i,
        year: 2025 + i,
        cardId: `inn-${String(i + 1).padStart(2, '0')}`,
        cardText: { en: 'Prompt' },
        choiceId: 'c1',
        choiceLabel: { en: 'Choice' },
        effects: { carbon: 5, livelihoods: 5, water: 0, trust: 0 },
        insight: { en: 'Insight' },
        metersAfter: { carbon: 55, livelihoods: 55, water: 55, trust: 55 },
        isMultisolve: true,
        delayedNegativeTotal: 0,
      })),
      reflectionCorrect: true,
      finished: true,
    });

    const res = await request(app)
      .post('/api/game-results')
      .set('x-auth-token', token)
      .send({
        gameId: 'headline-2050',
        sessionId: session._id.toString(),
        timeTaken: 1,
        points: 999999,
        runId: 'run-server-score-1',
      });

    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({
      level: 1,
      passed: true,
      stars: 3,
      firstClear: true,
      bonusPoints: 10,
      unlockedLevel: 2,
      pointsAwarded: 60,
      newTotalPoints: 70,
    });
  });

  test('non-student user is rejected with 403', async () => {
    const teacherId = new mongoose.Types.ObjectId();
    const teacherToken = signToken(teacherId, 'teacher');

    const res = await request(app)
      .post('/api/game-results')
      .set('x-auth-token', teacherToken)
      .send({
        gameId: 'eco-quiz',
        correct: 5,
        total: 10,
        runId: 'run-teacher-1',
      });

    expect(res.status).toBe(403);
    expect(res.body).toEqual({ error: 'Only students can submit game results.' });
  });

  test('PATCH /api/profile/points is disabled', async () => {
    const student = await createStudent({ band: 'explorer' });
    const token = signToken(student._id, 'student');

    const res = await request(app)
      .patch('/api/profile/points')
      .set('x-auth-token', token)
      .send({ points: 5000 });

    expect(res.status).toBe(410);
    expect(res.body.error).toMatch(/disabled/i);
  });

  test('all 15 target game IDs are registered and target stubs enforce band and server scoring', async () => {
    const gamesConfig = require('../config/games');
    const targetIds = [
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
    expect(gamesConfig).toHaveLength(15);
    for (const id of targetIds) {
      expect(gamesConfig.find((g) => g.id === id)).toBeDefined();
    }

    const explorer = await createStudent({ band: 'explorer' });
    const explorerToken = signToken(explorer._id, 'student');

    // Wrong band stub rejected
    const wrongBand = await request(app)
      .post('/api/game-results')
      .set('x-auth-token', explorerToken)
      .send({
        gameId: 'carbon-budget-city',
        correct: 5,
        total: 5,
        efficiency: 100,
        runId: 'run-stub-wrong-band',
      });
    expect(wrongBand.status).toBe(403);

    // Valid band stub awards server-computed points and ignores client points
    const valid = await request(app)
      .post('/api/game-results')
      .set('x-auth-token', explorerToken)
      .send({
        gameId: 'ocean-cleanup',
        correct: 4,
        total: 5,
        efficiency: 80,
        predictionAccuracy: 75,
        points: 99999,
        runId: 'run-stub-valid-1',
      });
    expect(valid.status).toBe(201);
    expect(valid.body.pointsAwarded).toBeLessThanOrEqual(40);
    expect(valid.body.pointsAwarded).toBeGreaterThan(0);
  });
});
