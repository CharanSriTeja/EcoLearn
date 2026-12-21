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
const GameResult = require('../models/GameResult');
const PointsEntry = require('../models/PointsEntry');
const MatchSession = require('../models/MatchSession');
const packs = require('../data/ecoMatch/packs.json');

let mongoServer;

function signToken(id, role = 'student') {
  return jwt.sign({ user: { id: id.toString(), role } }, process.env.JWT_SECRET, {
    expiresIn: '1h',
  });
}

async function createStudent(overrides = {}) {
  return Student.create({
    name: 'Match Explorer',
    email: `match-${Date.now()}-${Math.random()}@test.com`,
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

describe('Eco Match backend flow and server-authoritative scoring', () => {
  beforeAll(async () => {
    mongoServer = await MongoMemoryServer.create();
    await mongoose.connect(mongoServer.getUri());
    await Promise.all([
      Student.init(),
      GameResult.init(),
      PointsEntry.init(),
      MatchSession.init(),
    ]);
  });

  afterAll(async () => {
    await mongoose.disconnect();
    if (mongoServer) await mongoServer.stop();
  });

  beforeEach(async () => {
    await Promise.all([
      Student.deleteMany({}),
      GameResult.deleteMany({}),
      PointsEntry.deleteMany({}),
      MatchSession.deleteMany({}),
    ]);
  });

  test('enforces explorer-only access and never leaks pair IDs in start response', async () => {
    const achiever = await createStudent({ grade: 10, band: 'achiever' });
    const achieverToken = signToken(achiever._id);

    const denied = await request(app)
      .post('/api/eco-match/start')
      .set('x-auth-token', achieverToken)
      .send({ packId: 'animals-habitats' });
    expect(denied.status).toBe(403);

    const explorer = await createStudent({ grade: 6, band: 'explorer' });
    const token = signToken(explorer._id);

    const startRes = await request(app)
      .post('/api/eco-match/start')
      .set('x-auth-token', token)
      .send({ packId: 'animals-habitats' });

    expect(startRes.status).toBe(201);
    expect(startRes.body.leftItems).toHaveLength(packs[0].pairs.length);
    expect(startRes.body.rightItems).toHaveLength(packs[0].pairs.length);
    for (const item of startRes.body.leftItems) {
      expect(item.pairId).toBeUndefined();
      expect(item.itemId).toMatch(/^L-/);
    }
    for (const item of startRes.body.rightItems) {
      expect(item.pairId).toBeUndefined();
      expect(item.itemId).toMatch(/^R-/);
    }
  });

  test('validates pair attempts server-side, penalizes wrong guesses in scoring, and rejects incomplete runs', async () => {
    const explorer = await createStudent({ band: 'explorer' });
    const token = signToken(explorer._id);

    const startRes = await request(app)
      .post('/api/eco-match/start')
      .set('x-auth-token', token)
      .send({ packId: 'pollution-solutions' });
    expect(startRes.status).toBe(201);

    const { sessionId, leftItems, rightItems } = startRes.body;

    // Incomplete run rejected
    const incompleteSubmit = await request(app)
      .post('/api/game-results')
      .set('x-auth-token', token)
      .send({ gameId: 'eco-match', sessionId, runId: 'match-incomplete' });
    expect(incompleteSubmit.status).toBe(400);

    // Inspect DB session mapping in test only to drive deterministic right + wrong attempts
    const dbSession = await MatchSession.findById(sessionId);
    const rightByPair = new Map();
    for (const [rId, pId] of dbSession.rightMap.entries()) {
      rightByPair.set(pId, rId);
    }

    // Intentionally make 2 wrong guesses before matching all pairs
    const firstPairId = dbSession.leftMap.get(leftItems[0].itemId);
    const wrongRight = rightItems.find((r) => dbSession.rightMap.get(r.itemId) !== firstPairId);
    for (let w = 0; w < 2; w += 1) {
      const bad = await request(app)
        .post('/api/eco-match/attempt')
        .set('x-auth-token', token)
        .send({ sessionId, leftItemId: leftItems[0].itemId, rightItemId: wrongRight.itemId });
      expect(bad.status).toBe(200);
      expect(bad.body.matched).toBe(false);
    }

    let lastRes;
    for (const left of leftItems) {
      const pId = dbSession.leftMap.get(left.itemId);
      lastRes = await request(app)
        .post('/api/eco-match/attempt')
        .set('x-auth-token', token)
        .send({ sessionId, leftItemId: left.itemId, rightItemId: rightByPair.get(pId) });
      expect(lastRes.status).toBe(200);
      expect(lastRes.body.matched).toBe(true);
      expect(lastRes.body.explanation.en).toBeTruthy();
    }
    expect(lastRes.body.completed).toBe(true);
    expect(lastRes.body.attempts).toBe(leftItems.length + 2);

    // Client spoofs efficiency: 100 and points: 999 -> server ignores both
    const submitRes = await request(app)
      .post('/api/game-results')
      .set('x-auth-token', token)
      .send({
        gameId: 'eco-match',
        sessionId,
        efficiency: 100,
        points: 999,
        runId: 'match-done-1',
      });
    expect(submitRes.status).toBe(201);
    const ratio = leftItems.length / (leftItems.length + 2);
    const expectedPts = Math.round(35 * (0.4 + 0.6 * ratio));
    expect(submitRes.body.pointsAwarded).toBe(expectedPts);
    expect(submitRes.body.pointsAwarded).toBeLessThan(35);
  });
});
