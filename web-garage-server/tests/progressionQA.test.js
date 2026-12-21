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
const GameProgress = require('../models/GameProgress');
const GameSession = require('../models/GameSession');
const GameResult = require('../models/GameResult');
const PointsEntry = require('../models/PointsEntry');

let mongoServer;

function signToken(id, role = 'student') {
  return jwt.sign({ user: { id: id.toString(), role } }, process.env.JWT_SECRET, { expiresIn: '1h' });
}

async function createStudent(overrides = {}) {
  return Student.create({
    name: 'QA Student',
    email: `qa-${Date.now()}-${Math.random()}@test.com`,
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

describe('Phase 4 QA: anti-cheat, replay farming, tampering & concurrent race checks', () => {
  beforeAll(async () => {
    mongoServer = await MongoMemoryServer.create();
    await mongoose.connect(mongoServer.getUri());
    await Promise.all([
      Student.init(),
      GameProgress.init(),
      GameSession.init(),
      GameResult.init(),
      PointsEntry.init(),
    ]);
  });

  afterAll(async () => {
    await mongoose.disconnect();
    if (mongoServer) await mongoServer.stop();
  });

  beforeEach(async () => {
    await Promise.all([
      Student.deleteMany({}),
      GameProgress.deleteMany({}),
      GameSession.deleteMany({}),
      GameResult.deleteMany({}),
      PointsEntry.deleteMany({}),
    ]);
  });

  test('concurrent submissions for the same sessionId with different runIds award points exactly once', async () => {
    const student = await createStudent({ band: 'explorer', ecoPoints: 0 });
    const token = signToken(student._id);

    const start = await request(app)
      .post('/api/ocean-cleanup/start')
      .set('x-auth-token', token)
      .send({ level: 1 });
    expect(start.status).toBe(201);

    const payloadBase = {
      gameId: 'ocean-cleanup',
      sessionId: start.body.sessionId,
      correct: 6,
      total: 6,
      animalsHelped: 4,
      totalAnimals: 4,
    };

    const [r1, r2] = await Promise.all([
      request(app).post('/api/game-results').set('x-auth-token', token).send({ ...payloadBase, runId: 'race-a' }),
      request(app).post('/api/game-results').set('x-auth-token', token).send({ ...payloadBase, runId: 'race-b' }),
    ]);

    const statuses = [r1.status, r2.status].sort((a, b) => a - b);
    expect(statuses).toEqual([201, 409]);

    const freshStudent = await Student.findById(student._id);
    expect(freshStudent.ecoPoints).toBe(50); // 40 run + 10 bonus ONCE only
  });

  test('concurrent submissions with identical runId reject duplicates with 409', async () => {
    const student = await createStudent({ band: 'explorer', ecoPoints: 0 });
    const token = signToken(student._id);

    const reqBody = {
      gameId: 'ocean-cleanup',
      correct: 6,
      total: 6,
      animalsHelped: 4,
      totalAnimals: 4,
      runId: 'race-same-runid',
    };

    const [a, b] = await Promise.all([
      request(app).post('/api/game-results').set('x-auth-token', token).send(reqBody),
      request(app).post('/api/game-results').set('x-auth-token', token).send(reqBody),
    ]);

    expect([a.status, b.status].sort((x, y) => x - y)).toEqual([201, 409]);
    const freshStudent = await Student.findById(student._id);
    expect(freshStudent.ecoPoints).toBe(50);
  });

  test('invalid levels, skipped locked levels, and cross-student session hijack are blocked', async () => {
    const a = await createStudent({ band: 'explorer' });
    const b = await createStudent({ band: 'explorer' });
    const tokenA = signToken(a._id);
    const tokenB = signToken(b._id);

    expect((await request(app).post('/api/ocean-cleanup/start').set('x-auth-token', tokenA).send({ level: 0 })).status).toBe(400);
    expect((await request(app).post('/api/ocean-cleanup/start').set('x-auth-token', tokenA).send({ level: 6 })).status).toBe(400);
    expect((await request(app).post('/api/ocean-cleanup/start').set('x-auth-token', tokenA).send({ level: 'hack' })).status).toBe(400);
    expect((await request(app).post('/api/ocean-cleanup/start').set('x-auth-token', tokenA).send({ level: 2 })).status).toBe(403);

    const aStart = await request(app).post('/api/ocean-cleanup/start').set('x-auth-token', tokenA).send({ level: 1 });
    expect(aStart.status).toBe(201);

    // Student B cannot submit Student A's session
    const hijack = await request(app)
      .post('/api/game-results')
      .set('x-auth-token', tokenB)
      .send({
        gameId: 'ocean-cleanup',
        sessionId: aStart.body.sessionId,
        correct: 6,
        total: 6,
        animalsHelped: 4,
        totalAnimals: 4,
        runId: 'hijack-1',
      });
    expect(hijack.status).toBe(404);
  });

  test('tampering with points, stars, level, passed, and unlockedLevel has zero effect on server ledger', async () => {
    const student = await createStudent({ band: 'explorer', ecoPoints: 0 });
    const token = signToken(student._id);

    const start = await request(app)
      .post('/api/garden-planner/start')
      .set('x-auth-token', token)
      .send({ level: 1 });
    expect(start.status).toBe(201);

    // Plant corn in spring (44% compatibility -> fails < 0.70) while spoofing every victory field
    const res = await request(app)
      .post('/api/game-results')
      .set('x-auth-token', token)
      .send({
        gameId: 'garden-planner',
        sessionId: start.body.sessionId,
        season: 'spring',
        placements: Array(9).fill('corn'),
        level: 5,
        stars: 3,
        passed: true,
        points: 999999,
        bonusPoints: 500,
        unlockedLevel: 5,
        runId: 'tamper-gp-1',
      });

    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({
      level: 1,
      passed: false,
      stars: 0,
      bonusPoints: 0,
      unlockedLevel: 1,
    });
    expect(res.body.pointsAwarded).toBeLessThan(28);
  });
});
