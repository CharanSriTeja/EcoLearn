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
    name: 'Batch3 Student',
    email: `b3-${Date.now()}-${Math.random()}@test.com`,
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

describe('Phase 3 Batch 3: river-forensic, hidden-water, trophic-domino, smog-sleuth & mangrove-shield ladders', () => {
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

  test('river-forensic blocks locked levels and enforces L1 (5 tests, 2 suspects) -> L5 (3 tests + seasonal dilution)', async () => {
    const student = await createStudent({ band: 'explorer', grade: 6 });
    const token = signToken(student._id);

    const skip = await request(app).post('/api/river-forensic/start').set('x-auth-token', token).send({ level: 2 });
    expect(skip.status).toBe(403);

    const l1 = await request(app).post('/api/river-forensic/start').set('x-auth-token', token).send({ level: 1 });
    expect(l1.status).toBe(201);
    expect(l1.body.budget).toBe(5);
    expect(l1.body.suspects).toHaveLength(2);
    expect(l1.body.dilutionNote).toBeNull();

    await GameProgress.create({ student: student._id, gameId: 'river-forensic', band: 'explorer', highestUnlocked: 5 });

    const l5 = await request(app).post('/api/river-forensic/start').set('x-auth-token', token).send({ level: 5 });
    expect(l5.status).toBe(201);
    expect(l5.body.budget).toBe(3);
    expect(typeof l5.body.dilutionNote).toBe('string');
  });

  test('hidden-water blocks locked levels and scales L1 (5 foods) -> L5 (drought rainfall cap)', async () => {
    const student = await createStudent({ band: 'explorer', grade: 6 });
    const token = signToken(student._id);

    const skip = await request(app).post('/api/hidden-water/start').set('x-auth-token', token).send({ level: 4 });
    expect(skip.status).toBe(403);

    const l1 = await request(app).post('/api/hidden-water/start').set('x-auth-token', token).send({ level: 1 });
    expect(l1.status).toBe(201);
    expect(l1.body.items).toHaveLength(5);
    expect(l1.body.scenario.rainfallBudgetKL).toBe(2200);

    await GameProgress.create({ student: student._id, gameId: 'hidden-water', band: 'explorer', highestUnlocked: 5 });

    const l5 = await request(app).post('/api/hidden-water/start').set('x-auth-token', token).send({ level: 5 });
    expect(l5.status).toBe(201);
    expect(l5.body.items).toHaveLength(5);
    expect(l5.body.scenario.rainfallBudgetKL).toBeLessThan(2200);
  });

  test('trophic-domino blocks locked levels and moves from 5 nodes (L1) to 10 nodes with 1 intervention (L5)', async () => {
    const student = await createStudent({ band: 'explorer', grade: 7 });
    const token = signToken(student._id);

    const skip = await request(app).post('/api/trophic-domino/start').set('x-auth-token', token).send({ level: 5 });
    expect(skip.status).toBe(403);

    const l1 = await request(app).post('/api/trophic-domino/start').set('x-auth-token', token).send({ level: 1 });
    expect(l1.status).toBe(201);
    expect(l1.body.species).toHaveLength(5);
    expect(l1.body.maxInterventions).toBe(2);

    await GameProgress.create({ student: student._id, gameId: 'trophic-domino', band: 'explorer', highestUnlocked: 5 });

    const l2 = await request(app).post('/api/trophic-domino/start').set('x-auth-token', token).send({ level: 2 });
    expect(l2.status).toBe(201);
    expect(l2.body.species).toHaveLength(8);

    const l5 = await request(app).post('/api/trophic-domino/start').set('x-auth-token', token).send({ level: 5 });
    expect(l5.status).toBe(201);
    expect(l5.body.species).toHaveLength(10);
    expect(l5.body.maxInterventions).toBe(1);

    const preds = Object.fromEntries(
      l5.body.species.filter((s) => s.id !== l5.body.shock.speciesId).map((s) => [s.id, 'stable'])
    );
    await request(app)
      .post('/api/trophic-domino/predict')
      .set('x-auth-token', token)
      .send({ sessionId: l5.body.sessionId, predictions: preds });

    // Attempting 2 interventions on L5 must be rejected with 400
    const twoIv = await request(app)
      .post('/api/trophic-domino/intervene')
      .set('x-auth-token', token)
      .send({
        sessionId: l5.body.sessionId,
        interventionIds: [l5.body.interventions[0].id, l5.body.interventions[1].id],
      });
    expect(twoIv.status).toBe(400);
  });

  test('smog-sleuth & mangrove-shield block locked levels and apply L1->L5 progression', async () => {
    const student = await createStudent({ band: 'achiever', grade: 10 });
    const token = signToken(student._id);

    expect((await request(app).post('/api/smog-sleuth/start').set('x-auth-token', token).send({ level: 3 })).status).toBe(403);
    expect((await request(app).post('/api/mangrove-shield/start').set('x-auth-token', token).send({ level: 2 })).status).toBe(403);

    const ssL1 = await request(app).post('/api/smog-sleuth/start').set('x-auth-token', token).send({ level: 1 });
    expect(ssL1.status).toBe(201);
    expect(ssL1.body.cases).toHaveLength(1);

    const msL1 = await request(app).post('/api/mangrove-shield/start').set('x-auth-token', token).send({ level: 1 });
    expect(msL1.status).toBe(201);
    expect(msL1.body.steps).toHaveLength(3);

    await GameProgress.create([
      { student: student._id, gameId: 'smog-sleuth', band: 'achiever', highestUnlocked: 5 },
      { student: student._id, gameId: 'mangrove-shield', band: 'achiever', highestUnlocked: 5 },
    ]);

    const ssL4 = await request(app).post('/api/smog-sleuth/start').set('x-auth-token', token).send({ level: 4 });
    expect(ssL4.status).toBe(201);
    expect(ssL4.body.cases[0].id).toBe('smog-winter-biomass');

    const ssL5 = await request(app).post('/api/smog-sleuth/start').set('x-auth-token', token).send({ level: 5 });
    expect(ssL5.status).toBe(201);
    expect(ssL5.body.cases).toHaveLength(3);

    const msL5 = await request(app).post('/api/mangrove-shield/start').set('x-auth-token', token).send({ level: 5 });
    expect(msL5.status).toBe(201);
    expect(msL5.body.steps).toHaveLength(5);
  });
});
