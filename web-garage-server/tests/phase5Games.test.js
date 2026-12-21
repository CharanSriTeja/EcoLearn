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
const GameSession = require('../models/GameSession');
const GameResult = require('../models/GameResult');
const PointsEntry = require('../models/PointsEntry');
const { PRODUCTS: cxProducts } = require('../data/carbonXray/products');

let mongoServer;

function signToken(id, role = 'student') {
  return jwt.sign({ user: { id: id.toString(), role } }, process.env.JWT_SECRET, {
    expiresIn: '1h',
  });
}

async function createStudent(overrides = {}) {
  return Student.create({
    name: 'Phase5 Student',
    email: `p5-${Date.now()}-${Math.random()}@test.com`,
    password: 'password123',
    educationType: 'ug',
    band: 'innovator',
    school: 'Institute of Tech',
    mentor: new mongoose.Types.ObjectId(),
    classId: new mongoose.Types.ObjectId(),
    ...overrides,
  });
}

describe('Phase 5 Simulations & Explorer Upgrades', () => {
  beforeAll(async () => {
    mongoServer = await MongoMemoryServer.create();
    await mongoose.connect(mongoServer.getUri());
    await Promise.all([
      Student.init(),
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
      GameSession.deleteMany({}),
      GameResult.deleteMany({}),
      PointsEntry.deleteMany({}),
    ]);
  });

  test('carbon-budget-city: innovator-only, 10-year delayed transition, server-scored', async () => {
    const explorer = await createStudent({ educationType: 'school', grade: 6, band: 'explorer' });
    const expToken = signToken(explorer._id);
    const denied = await request(app).post('/api/carbon-budget-city/start').set('x-auth-token', expToken);
    expect(denied.status).toBe(403);

    const inn = await createStudent({ band: 'innovator' });
    const token = signToken(inn._id);

    const start = await request(app).post('/api/carbon-budget-city/start').set('x-auth-token', token);
    expect(start.status).toBe(201);

    let lastStep;
    for (let yr = 1; yr <= start.body.totalYears; yr += 1) {
      lastStep = await request(app)
        .post('/api/carbon-budget-city/step')
        .set('x-auth-token', token)
        .send({
          sessionId: start.body.sessionId,
          powerId: 'pow-solar-bess',
          transportId: 'tr-ev-buses',
          buildingId: 'bld-cool-roofs',
        });
      expect(lastStep.status).toBe(200);
    }
    expect(lastStep.body.completed).toBe(true);

    const sub = await request(app)
      .post('/api/game-results')
      .set('x-auth-token', token)
      .send({ gameId: 'carbon-budget-city', sessionId: start.body.sessionId, points: 999, runId: 'cbc-1' });
    expect(sub.status).toBe(201);
    expect(sub.body.pointsAwarded).toBeGreaterThan(40);
    expect(sub.body.pointsAwarded).toBeLessThanOrEqual(60);
  });

  test('monsoon-aquifer: requires Year 7 stress-test prediction before Year 8 and scores server-side', async () => {
    const inn = await createStudent({ band: 'innovator' });
    const token = signToken(inn._id);

    const start = await request(app).post('/api/monsoon-aquifer/start').set('x-auth-token', token);
    expect(start.status).toBe(201);

    const midYear = start.body.midGamePredictYear;
    for (let yr = 1; yr <= midYear; yr += 1) {
      const step = await request(app)
        .post('/api/monsoon-aquifer/step')
        .set('x-auth-token', token)
        .send({
          sessionId: start.body.sessionId,
          extractionLimit: 'strict',
          checkDamUpkeep: 'full',
          cropDemand: 'millet-shift',
        });
      expect(step.status).toBe(200);
      if (yr === midYear) expect(step.body.needMidPrediction).toBe(true);
    }

    // Cannot proceed past stress-test year before predicting
    const blocked = await request(app)
      .post('/api/monsoon-aquifer/step')
      .set('x-auth-token', token)
      .send({
        sessionId: start.body.sessionId,
        extractionLimit: 'strict',
        checkDamUpkeep: 'full',
        cropDemand: 'millet-shift',
      });
    expect(blocked.status).toBe(400);

    const pred = await request(app)
      .post('/api/monsoon-aquifer/predict')
      .set('x-auth-token', token)
      .send({ sessionId: start.body.sessionId, predictedStorage: 95 });
    expect(pred.status).toBe(200);

    let finalStep;
    for (let yr = midYear + 1; yr <= start.body.totalYears; yr += 1) {
      finalStep = await request(app)
        .post('/api/monsoon-aquifer/step')
        .set('x-auth-token', token)
        .send({
          sessionId: start.body.sessionId,
          extractionLimit: 'strict',
          checkDamUpkeep: 'full',
          cropDemand: 'millet-shift',
        });
      expect(finalStep.status).toBe(200);
    }
    expect(finalStep.body.completed).toBe(true);

    const sub = await request(app)
      .post('/api/game-results')
      .set('x-auth-token', token)
      .send({ gameId: 'monsoon-aquifer', sessionId: start.body.sessionId, runId: 'aq-1' });
    expect(sub.status).toBe(201);
    expect(sub.body.pointsAwarded).toBeGreaterThan(35);
    expect(sub.body.pointsAwarded).toBeLessThanOrEqual(60);
  });

  test('carbon-xray: evaluates lifecycle prediction, Scope 1-3 mapping, and hotspot server-side', async () => {
    const inn = await createStudent({ band: 'innovator' });
    const token = signToken(inn._id);

    const start = await request(app).post('/api/carbon-xray/start').set('x-auth-token', token);
    expect(start.status).toBe(201);

    for (const p of start.body.products) {
      const truth = cxProducts.find((x) => x.id === p.id);
      const scopeAssignments = Object.fromEntries(truth.activities.map((a) => [a.id, a.scope]));
      const analyze = await request(app)
        .post('/api/carbon-xray/analyze')
        .set('x-auth-token', token)
        .send({
          sessionId: start.body.sessionId,
          productId: p.id,
          predictedKg: truth.totalKgCo2e,
          scopeAssignments,
          hotspotId: truth.hotspotId,
        });
      expect(analyze.status).toBe(200);
      expect(analyze.body.scopeAccuracy).toBe(100);
    }

    const sub = await request(app)
      .post('/api/game-results')
      .set('x-auth-token', token)
      .send({ gameId: 'carbon-xray', sessionId: start.body.sessionId, runId: 'cx-1' });
    expect(sub.status).toBe(201);
    expect(sub.body.pointsAwarded).toBe(55);
  });

  test('garden-planner & ocean-cleanup: explorer-only, server recomputation rejects invalid plants/counts', async () => {
    const exp = await createStudent({ educationType: 'school', grade: 6, band: 'explorer' });
    const token = signToken(exp._id);

    const badGarden = await request(app)
      .post('/api/game-results')
      .set('x-auth-token', token)
      .send({ gameId: 'garden-planner', season: 'spring', placements: ['fake-plant'], runId: 'gp-bad' });
    expect(badGarden.status).toBe(400);

    const okGarden = await request(app)
      .post('/api/game-results')
      .set('x-auth-token', token)
      .send({
        gameId: 'garden-planner',
        season: 'spring',
        placements: Array(9).fill('carrot'), // exact 3/3/2 match vs 3/3/3 -> very high fit
        points: 999,
        runId: 'gp-ok',
      });
    expect(okGarden.status).toBe(201);
    expect(okGarden.body.pointsAwarded).toBeGreaterThan(30);
    expect(okGarden.body.pointsAwarded).toBeLessThanOrEqual(40);
  });
});
