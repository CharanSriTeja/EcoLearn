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
    name: 'Batch4 Student',
    email: `b4-${Date.now()}-${Math.random()}@test.com`,
    password: 'password123',
    educationType: 'ug',
    band: 'innovator',
    school: 'Institute of Tech',
    mentor: new mongoose.Types.ObjectId(),
    classId: new mongoose.Types.ObjectId(),
    ...overrides,
  });
}

describe('Phase 3 Batch 4: carbon-budget-city, monsoon-aquifer, carbon-xray, ocean-cleanup & garden-planner ladders', () => {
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

  test('carbon-budget-city, monsoon-aquifer & carbon-xray block locked levels and apply L1->L5 parameters', async () => {
    const inn = await createStudent({ band: 'innovator' });
    const token = signToken(inn._id);

    expect((await request(app).post('/api/carbon-budget-city/start').set('x-auth-token', token).send({ level: 2 })).status).toBe(403);
    expect((await request(app).post('/api/monsoon-aquifer/start').set('x-auth-token', token).send({ level: 3 })).status).toBe(403);
    expect((await request(app).post('/api/carbon-xray/start').set('x-auth-token', token).send({ level: 4 })).status).toBe(403);

    const cbL1 = await request(app).post('/api/carbon-budget-city/start').set('x-auth-token', token).send({ level: 1 });
    expect(cbL1.status).toBe(201);
    expect(cbL1.body.totalYears).toBe(5);
    expect(cbL1.body.initialBudgetMt).toBe(220);

    const aqL1 = await request(app).post('/api/monsoon-aquifer/start').set('x-auth-token', token).send({ level: 1 });
    expect(aqL1.status).toBe(201);
    expect(aqL1.body.totalYears).toBe(5);

    const cxL1 = await request(app).post('/api/carbon-xray/start').set('x-auth-token', token).send({ level: 1 });
    expect(cxL1.status).toBe(201);
    expect(cxL1.body.products).toHaveLength(1);

    await GameProgress.create([
      { student: inn._id, gameId: 'carbon-budget-city', band: 'innovator', highestUnlocked: 5 },
      { student: inn._id, gameId: 'monsoon-aquifer', band: 'innovator', highestUnlocked: 5 },
      { student: inn._id, gameId: 'carbon-xray', band: 'innovator', highestUnlocked: 5 },
    ]);

    const cbL5 = await request(app).post('/api/carbon-budget-city/start').set('x-auth-token', token).send({ level: 5 });
    expect(cbL5.status).toBe(201);
    expect(cbL5.body.totalYears).toBe(10);
    expect(cbL5.body.initialBudgetMt).toBe(340);

    const aqL5 = await request(app).post('/api/monsoon-aquifer/start').set('x-auth-token', token).send({ level: 5 });
    expect(aqL5.status).toBe(201);
    expect(aqL5.body.totalYears).toBe(15);

    const cxL2 = await request(app).post('/api/carbon-xray/start').set('x-auth-token', token).send({ level: 2 });
    expect(cxL2.status).toBe(201);
    expect(cxL2.body.products).toHaveLength(2);
  });

  test('ocean-cleanup & garden-planner block locked levels and apply L1->L5 constraints', async () => {
    const exp = await createStudent({ band: 'explorer', educationType: 'school', grade: 6 });
    const token = signToken(exp._id);

    expect((await request(app).post('/api/ocean-cleanup/start').set('x-auth-token', token).send({ level: 4 })).status).toBe(403);
    expect((await request(app).post('/api/garden-planner/start').set('x-auth-token', token).send({ level: 2 })).status).toBe(403);

    const ocL1 = await request(app).post('/api/ocean-cleanup/start').set('x-auth-token', token).send({ level: 1 });
    expect(ocL1.status).toBe(201);
    expect(ocL1.body.trashCount).toBe(6);
    expect(ocL1.body.driftEnabled).toBe(false);

    const gpL1 = await request(app).post('/api/garden-planner/start').set('x-auth-token', token).send({ level: 1 });
    expect(gpL1.status).toBe(201);
    expect(gpL1.body.allowedSeasons).toEqual(['spring']);

    // Submitting summer season on Garden Planner L1 must fail with 400
    const badSeason = await request(app)
      .post('/api/game-results')
      .set('x-auth-token', token)
      .send({
        gameId: 'garden-planner',
        sessionId: gpL1.body.sessionId,
        season: 'summer',
        placements: Array(9).fill('tomato'),
        runId: 'gp-bad-season',
      });
    expect(badSeason.status).toBe(400);

    await GameProgress.create([
      { student: exp._id, gameId: 'ocean-cleanup', band: 'explorer', highestUnlocked: 5 },
      { student: exp._id, gameId: 'garden-planner', band: 'explorer', highestUnlocked: 5 },
    ]);

    const ocL4 = await request(app).post('/api/ocean-cleanup/start').set('x-auth-token', token).send({ level: 4 });
    expect(ocL4.status).toBe(201);
    expect(ocL4.body.capacityLimit).toBe(8);
    expect(ocL4.body.driftEnabled).toBe(true);

    // 8/8 within capacity -> 3 stars!
    const ocL4Sub = await request(app)
      .post('/api/game-results')
      .set('x-auth-token', token)
      .send({
        gameId: 'ocean-cleanup',
        sessionId: ocL4.body.sessionId,
        correct: 8,
        total: 10,
        animalsHelped: 6,
        totalAnimals: 6,
        runId: 'oc-l4-cap',
      });
    expect(ocL4Sub.status).toBe(201);
    expect(ocL4Sub.body.stars).toBe(3);

    const gpL5 = await request(app).post('/api/garden-planner/start').set('x-auth-token', token).send({ level: 5 });
    expect(gpL5.status).toBe(201);
    expect(gpL5.body.requireVariety).toBe(true);
    expect(gpL5.body.weatherShift).toBeTruthy();
  });
});
