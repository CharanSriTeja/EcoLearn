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
const riverCases = require('../data/riverForensic/cases.json');
const { ITEMS: hwItems, CROPS: hwCrops } = require('../data/hiddenWater/data');
const tdWebs = require('../data/trophicDomino/webs.json');
const smogScenarios = require('../data/smogSleuth/scenarios.json');
const mangroveScenarios = require('../data/mangroveShield/scenarios.json');

let mongoServer;

function signToken(id, role = 'student') {
  return jwt.sign({ user: { id: id.toString(), role } }, process.env.JWT_SECRET, {
    expiresIn: '1h',
  });
}

async function createStudent(overrides = {}) {
  return Student.create({
    name: 'Phase4 Student',
    email: `p4-${Date.now()}-${Math.random()}@test.com`,
    password: 'password123',
    educationType: 'school',
    grade: 10,
    band: 'achiever',
    school: 'Green Valley School',
    mentor: new mongoose.Types.ObjectId(),
    classId: new mongoose.Types.ObjectId(),
    ...overrides,
  });
}

describe('Phase 4 Deduction & Systems Games', () => {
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

  test('river-forensic: hides answer, decrements test budget, locks after 2 wrong indictments, scores server-side', async () => {
    const student = await createStudent({ band: 'explorer', grade: 6 });
    const token = signToken(student._id);

    const start = await request(app).post('/api/river-forensic/start').set('x-auth-token', token);
    expect(start.status).toBe(201);
    expect(start.body.guiltySourceId).toBeUndefined();

    const dbSess = await GameSession.findById(start.body.sessionId);
    const actualCase = riverCases.find((c) => c.id === dbSess.state.caseId);

    const testRes = await request(app)
      .post('/api/river-forensic/test')
      .set('x-auth-token', token)
      .send({ sessionId: start.body.sessionId, nodeId: 'n2', param: 'do' });
    expect(testRes.status).toBe(200);
    expect(testRes.body.reading).toBeNull(); // explorer gets visual clues only
    expect(testRes.body.budgetRemaining).toBe(start.body.budget - 1);

    // 2 wrong indictments lock the case with 0 points
    const wrongSource = actualCase.suspects.find((s) => s.id !== actualCase.guiltySourceId).id;
    await request(app)
      .post('/api/river-forensic/indict')
      .set('x-auth-token', token)
      .send({ sessionId: start.body.sessionId, sourceId: wrongSource, mechanism: actualCase.guiltyMechanism });
    const secondWrong = await request(app)
      .post('/api/river-forensic/indict')
      .set('x-auth-token', token)
      .send({ sessionId: start.body.sessionId, sourceId: wrongSource, mechanism: actualCase.guiltyMechanism });
    expect(secondWrong.body.locked).toBe(true);

    const lockedSubmit = await request(app)
      .post('/api/game-results')
      .set('x-auth-token', token)
      .send({ gameId: 'river-forensic', sessionId: start.body.sessionId, points: 500, runId: 'rf-locked-1' });
    expect(lockedSubmit.status).toBe(201);
    expect(lockedSubmit.body.pointsAwarded).toBe(0);
  });

  test('hidden-water: hides actualLiters before prediction and computes calibrated score server-side', async () => {
    const student = await createStudent({ band: 'explorer', grade: 7 });
    const token = signToken(student._id);

    const start = await request(app).post('/api/hidden-water/start').set('x-auth-token', token);
    expect(start.status).toBe(201);
    expect(start.body.items[0].actualLiters).toBeUndefined();

    for (const it of start.body.items) {
      const truth = hwItems.find((x) => x.id === it.id);
      const pred = await request(app)
        .post('/api/hidden-water/predict')
        .set('x-auth-token', token)
        .send({ sessionId: start.body.sessionId, itemId: it.id, predictedLiters: truth.actualLiters });
      expect(pred.status).toBe(200);
      expect(pred.body.accuracyPct).toBe(100);
    }

    const plan = await request(app)
      .post('/api/hidden-water/plan')
      .set('x-auth-token', token)
      .send({
        sessionId: start.body.sessionId,
        cropIds: ['crop-millet', 'crop-pulses', 'crop-groundnut', 'crop-groundnut'],
      });
    expect(plan.status).toBe(200);
    expect(plan.body.targetsMet).toBe(true);

    const resultRes = await request(app)
      .post('/api/game-results')
      .set('x-auth-token', token)
      .send({ gameId: 'hidden-water', sessionId: start.body.sessionId, runId: 'hw-1' });
    expect(resultRes.status).toBe(201);
    expect(resultRes.body.pointsAwarded).toBeGreaterThan(35);
    expect(resultRes.body.pointsAwarded).toBeLessThanOrEqual(45);
  });

  test('trophic-domino: requires predictions before intervening and awards 50/50 split', async () => {
    const student = await createStudent({ band: 'explorer', grade: 7 });
    const token = signToken(student._id);

    const start = await request(app).post('/api/trophic-domino/start').set('x-auth-token', token);
    expect(start.status).toBe(201);

    const earlyIv = await request(app)
      .post('/api/trophic-domino/intervene')
      .set('x-auth-token', token)
      .send({ sessionId: start.body.sessionId, interventionIds: [start.body.interventions[0].id] });
    expect(earlyIv.status).toBe(400);

    const web = tdWebs.find((w) => w.band === 'explorer');
    const predictions = {};
    for (const sp of web.species) {
      if (sp.id !== web.shock.speciesId) predictions[sp.id] = 'stable';
    }
    const predRes = await request(app)
      .post('/api/trophic-domino/predict')
      .set('x-auth-token', token)
      .send({ sessionId: start.body.sessionId, predictions });
    expect(predRes.status).toBe(200);

    const ivRes = await request(app)
      .post('/api/trophic-domino/intervene')
      .set('x-auth-token', token)
      .send({ sessionId: start.body.sessionId, interventionIds: ['stop-detergent', 'reed-buffer'] });
    expect(ivRes.status).toBe(200);

    const sub = await request(app)
      .post('/api/game-results')
      .set('x-auth-token', token)
      .send({ gameId: 'trophic-domino', sessionId: start.body.sessionId, runId: 'td-1' });
    expect(sub.status).toBe(201);
    expect(sub.body.pointsAwarded).toBeGreaterThan(0);
    expect(sub.body.pointsAwarded).toBeLessThanOrEqual(50);
  });

  test('smog-sleuth & mangrove-shield: achiever-only, no answer leak, server scoring', async () => {
    const explorer = await createStudent({ band: 'explorer', grade: 6 });
    const expToken = signToken(explorer._id);
    const deniedSmog = await request(app).post('/api/smog-sleuth/start').set('x-auth-token', expToken);
    expect(deniedSmog.status).toBe(403);
    const deniedMangrove = await request(app).post('/api/mangrove-shield/start').set('x-auth-token', expToken);
    expect(deniedMangrove.status).toBe(403);

    const achiever = await createStudent({ band: 'achiever', grade: 11 });
    const token = signToken(achiever._id);

    // Smog Sleuth
    const smogStart = await request(app).post('/api/smog-sleuth/start').set('x-auth-token', token);
    expect(smogStart.status).toBe(201);
    expect(smogStart.body.cases[0].correctSourceId).toBeUndefined();
    expect(smogStart.body.cases[0].illustrative).toBe(true);

    for (const c of smogStart.body.cases) {
      const truth = smogScenarios.find((s) => s.id === c.id);
      const solve = await request(app)
        .post('/api/smog-sleuth/solve')
        .set('x-auth-token', token)
        .send({
          sessionId: smogStart.body.sessionId,
          scenarioId: c.id,
          sourceId: truth.correctSourceId,
          interventionId: truth.correctInterventionId,
        });
      expect(solve.status).toBe(200);
      expect(solve.body.sourceCorrect).toBe(true);
    }
    const smogSub = await request(app)
      .post('/api/game-results')
      .set('x-auth-token', token)
      .send({ gameId: 'smog-sleuth', sessionId: smogStart.body.sessionId, runId: 'smog-1' });
    expect(smogSub.status).toBe(201);
    expect(smogSub.body.pointsAwarded).toBe(50);

    // Mangrove Shield
    const msStart = await request(app).post('/api/mangrove-shield/start').set('x-auth-token', token);
    expect(msStart.status).toBe(201);
    expect(msStart.body.steps[0].order).toBeUndefined();
    const activeIds = new Set(msStart.body.steps.map((s) => s.id));
    const idealOrder = [...mangroveScenarios[0].steps]
      .filter((s) => activeIds.has(s.id))
      .sort((a, b) => a.order - b.order)
      .map((s) => s.id);
    const wave = await request(app)
      .post('/api/mangrove-shield/test-wave')
      .set('x-auth-token', token)
      .send({ sessionId: msStart.body.sessionId, stepOrder: idealOrder });
    expect(wave.status).toBe(200);
    expect(wave.body.orderScore).toBe(100);

    const msSub = await request(app)
      .post('/api/game-results')
      .set('x-auth-token', token)
      .send({ gameId: 'mangrove-shield', sessionId: msStart.body.sessionId, runId: 'ms-1' });
    expect(msSub.status).toBe(201);
    expect(msSub.body.pointsAwarded).toBe(50);
  });
});
