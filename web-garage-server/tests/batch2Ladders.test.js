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
const GameResult = require('../models/GameResult');
const HeadlineSession = require('../models/HeadlineSession');
const GreenwashSession = require('../models/GreenwashSession');
const MatchSession = require('../models/MatchSession');
const PointsEntry = require('../models/PointsEntry');

let mongoServer;

function signToken(id, role = 'student') {
  return jwt.sign({ user: { id: id.toString(), role } }, process.env.JWT_SECRET, { expiresIn: '1h' });
}

async function createStudent(overrides = {}) {
  return Student.create({
    name: 'Batch2 Student',
    email: `b2-${Date.now()}-${Math.random()}@test.com`,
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

describe('Phase 3 Batch 2: headline-2050, greenwash-buster & eco-match 5-level ladders', () => {
  beforeAll(async () => {
    mongoServer = await MongoMemoryServer.create();
    await mongoose.connect(mongoServer.getUri());
    await Promise.all([
      Student.init(),
      GameProgress.init(),
      GameResult.init(),
      HeadlineSession.init(),
      GreenwashSession.init(),
      MatchSession.init(),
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
      GameResult.deleteMany({}),
      HeadlineSession.deleteMany({}),
      GreenwashSession.deleteMany({}),
      MatchSession.deleteMany({}),
      PointsEntry.deleteMany({}),
    ]);
  });

  test('headline-2050 blocks locked levels and scales L1 (15 cards) -> L5 (25 cards, 40-70 meter band)', async () => {
    const student = await createStudent({ band: 'explorer', grade: 6 });
    const token = signToken(student._id, 'student');

    const skip = await request(app)
      .post('/api/headline2050/start')
      .set('x-auth-token', token)
      .send({ level: 2 });
    expect(skip.status).toBe(403);

    const l1 = await request(app)
      .post('/api/headline2050/start')
      .set('x-auth-token', token)
      .send({ level: 1 });
    expect(l1.status).toBe(201);
    expect(l1.body.cards).toHaveLength(15);
    expect(l1.body.healthyRange).toEqual({ min: 35, max: 75 });

    await GameProgress.create({
      student: student._id,
      gameId: 'headline-2050',
      band: 'explorer',
      highestUnlocked: 5,
      levels: [],
    });

    const l2 = await request(app).post('/api/headline2050/start').set('x-auth-token', token).send({ level: 2 });
    expect(l2.status).toBe(201);
    expect(l2.body.cards).toHaveLength(20);

    const l3 = await request(app).post('/api/headline2050/start').set('x-auth-token', token).send({ level: 3 });
    expect(l3.status).toBe(201);
    expect(l3.body.cards).toHaveLength(22);

    const l5 = await request(app).post('/api/headline2050/start').set('x-auth-token', token).send({ level: 5 });
    expect(l5.status).toBe(201);
    expect(l5.body.cards).toHaveLength(25);
    expect(l5.body.healthyRange).toEqual({ min: 40, max: 70 });

    // On L5, meters at 38 count as healthy on L1 (35..75) but NOT healthy on L5 (40..70)
    const sL5 = await HeadlineSession.create({
      student: student._id,
      band: 'explorer',
      level: 5,
      seed: 'hl-l5-test',
      cardIds: l5.body.cards.map((c) => c.id),
      meters: { carbon: 38, livelihoods: 38, water: 38, trust: 38 },
      history: l5.body.cards.map((c, idx) => ({
        stepIndex: idx,
        year: 2025 + idx,
        cardId: c.id,
        cardText: { en: 'Prompt' },
        choiceId: 'c1',
        choiceLabel: { en: 'Choice' },
        effects: { carbon: 0, livelihoods: 0, water: 0, trust: 0 },
        insight: { en: 'Insight' },
        metersAfter: { carbon: 38, livelihoods: 38, water: 38, trust: 38 },
        isMultisolve: false,
        delayedNegativeTotal: 0,
      })),
      reflectionCorrect: false,
      finished: true,
    });
    const resL5 = await request(app)
      .post('/api/game-results')
      .set('x-auth-token', token)
      .send({ gameId: 'headline-2050', sessionId: sL5._id.toString(), runId: 'hl-l5-band' });
    expect(resL5.status).toBe(201);
    expect(resL5.body.pointsAwarded).toBe(12); // only 12 pts survival (0/4 healthy meters under 40-70)
  });

  test('greenwash-buster blocks locked levels and restricts L5 to max 2 evidence cards per case', async () => {
    const student = await createStudent({ band: 'achiever', grade: 10 });
    const token = signToken(student._id, 'student');

    const skip = await request(app)
      .post('/api/greenwash/start')
      .set('x-auth-token', token)
      .send({ level: 5 });
    expect(skip.status).toBe(403);

    await GameProgress.create({
      student: student._id,
      gameId: 'greenwash-buster',
      band: 'achiever',
      highestUnlocked: 5,
      levels: [],
    });

    const l5Start = await request(app)
      .post('/api/greenwash/start')
      .set('x-auth-token', token)
      .send({ level: 5 });
    expect(l5Start.status).toBe(201);
    expect(l5Start.body.maxEvidencePerCase).toBe(2);

    const firstCase = l5Start.body.cases[0];
    expect(firstCase.evidence.length).toBeGreaterThanOrEqual(3);

    const e1 = await request(app)
      .post('/api/greenwash/evidence')
      .set('x-auth-token', token)
      .send({ sessionId: l5Start.body.sessionId, caseId: firstCase.id, evidenceId: firstCase.evidence[0].id });
    expect(e1.status).toBe(200);

    const e2 = await request(app)
      .post('/api/greenwash/evidence')
      .set('x-auth-token', token)
      .send({ sessionId: l5Start.body.sessionId, caseId: firstCase.id, evidenceId: firstCase.evidence[1].id });
    expect(e2.status).toBe(200);

    const e3 = await request(app)
      .post('/api/greenwash/evidence')
      .set('x-auth-token', token)
      .send({ sessionId: l5Start.body.sessionId, caseId: firstCase.id, evidenceId: firstCase.evidence[2].id });
    expect(e3.status).toBe(400);
    expect(e3.body.error).toMatch(/at most 2/i);
  });

  test('eco-match blocks locked levels and progresses from 6 pairs (L1) to 10 pairs + 2 distractors (L5)', async () => {
    const student = await createStudent({ band: 'explorer', grade: 6 });
    const token = signToken(student._id, 'student');

    const skip = await request(app)
      .post('/api/eco-match/start')
      .set('x-auth-token', token)
      .send({ level: 3 });
    expect(skip.status).toBe(403);

    const l1 = await request(app).post('/api/eco-match/start').set('x-auth-token', token).send({ level: 1 });
    expect(l1.status).toBe(201);
    expect(l1.body.leftItems).toHaveLength(6);
    expect(l1.body.rightItems).toHaveLength(6);

    await GameProgress.create({
      student: student._id,
      gameId: 'eco-match',
      band: 'explorer',
      highestUnlocked: 5,
      levels: [],
    });

    const l2 = await request(app).post('/api/eco-match/start').set('x-auth-token', token).send({ level: 2 });
    expect(l2.status).toBe(201);
    expect(l2.body.leftItems).toHaveLength(8);

    const l5 = await request(app).post('/api/eco-match/start').set('x-auth-token', token).send({ level: 5 });
    expect(l5.status).toBe(201);
    expect(l5.body.leftItems).toHaveLength(10);
    expect(l5.body.rightItems).toHaveLength(12);
    expect(l5.body.distractorCount).toBe(2);

    // Inspect session maps in DB and match all 10 valid pairs cleanly (ignoring 2 distractors)
    const dbSession = await MatchSession.findById(l5.body.sessionId);
    for (const [leftItemId, pairId] of dbSession.leftMap.entries()) {
      const rightEntry = [...dbSession.rightMap.entries()].find(([, pid]) => pid === pairId);
      const attemptRes = await request(app)
        .post('/api/eco-match/attempt')
        .set('x-auth-token', token)
        .send({ sessionId: l5.body.sessionId, leftItemId, rightItemId: rightEntry[0] });
      expect(attemptRes.status).toBe(200);
      expect(attemptRes.body.matched).toBe(true);
    }

    const doneRes = await request(app)
      .post('/api/game-results')
      .set('x-auth-token', token)
      .send({ gameId: 'eco-match', sessionId: l5.body.sessionId, runId: 'em-l5-win' });
    expect(doneRes.status).toBe(201);
    expect(doneRes.body).toMatchObject({ level: 5, passed: true, stars: 3 });
  });
});
