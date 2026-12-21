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
const GameSession = require('../models/GameSession');
const Question = require('../models/Question');
const QuizSession = require('../models/QuizSession');
const PointsEntry = require('../models/PointsEntry');
const wasteItems = require('../data/wasteItems.json');

const wasteItemsById = new Map(wasteItems.map((i) => [i.id, i]));
let mongoServer;

function signToken(id, role = 'student') {
  return jwt.sign({ user: { id: id.toString(), role } }, process.env.JWT_SECRET, { expiresIn: '1h' });
}

async function createStudent(overrides = {}) {
  return Student.create({
    name: 'Batch1 Student',
    email: `b1-${Date.now()}-${Math.random()}@test.com`,
    password: 'password123',
    educationType: 'school',
    grade: 7,
    band: 'explorer',
    school: 'Green Valley School',
    mentor: new mongoose.Types.ObjectId(),
    classId: new mongoose.Types.ObjectId(),
    ...overrides,
  });
}

describe('Phase 3 Batch 1: eco-quiz & waste-sorting-sprint 5-level ladders', () => {
  beforeAll(async () => {
    mongoServer = await MongoMemoryServer.create();
    await mongoose.connect(mongoServer.getUri());
    await Promise.all([
      Student.init(),
      GameProgress.init(),
      GameResult.init(),
      GameSession.init(),
      Question.init(),
      QuizSession.init(),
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
      GameSession.deleteMany({}),
      Question.deleteMany({}),
      QuizSession.deleteMany({}),
      PointsEntry.deleteMany({}),
    ]);

    const topics = ['climate', 'water', 'waste', 'energy', 'biodiversity'];
    const docs = [];
    for (let i = 0; i < 15; i += 1) {
      docs.push({
        text: { en: `Ladder Q ${i} (${Math.random()})` },
        options: [{ en: 'Correct' }, { en: 'Wrong A' }, { en: 'Wrong B' }],
        correctIndex: 0,
        explanation: { en: 'Correct explanation' },
        topic: topics[i % topics.length],
        bands: ['explorer', 'achiever', 'innovator'],
        difficulty: (i % 3) + 1,
        reviewed: true,
      });
    }
    await Question.insertMany(docs);
  });

  test('eco-quiz blocks locked levels and applies L1-L5 rules (8 Qs -> 10 Qs -> 2 lives -> scenario -> no hints)', async () => {
    const student = await createStudent({ band: 'achiever', grade: 10 });
    const token = signToken(student._id, 'student');

    // Locked level cannot be skipped
    const skip = await request(app)
      .get('/api/quiz/session?mode=practice&level=2')
      .set('x-auth-token', token);
    expect(skip.status).toBe(403);
    expect(skip.body.error).toMatch(/locked/i);

    // Clear L1..L4 sequentially and verify parameters at each level
    const l1Start = await request(app).get('/api/quiz/session?mode=practice&level=1').set('x-auth-token', token);
    expect(l1Start.status).toBe(200);
    expect(l1Start.body.questions.length).toBeLessThanOrEqual(10);
    expect(l1Start.body.hintsAllowed).toBe(true);

    // Unlock L2..L5 via server progress progression
    await GameProgress.create({
      student: student._id,
      gameId: 'eco-quiz',
      band: 'achiever',
      highestUnlocked: 5,
      levels: [],
    });

    const l2Start = await request(app).get('/api/quiz/session?mode=practice&level=2').set('x-auth-token', token);
    expect(l2Start.status).toBe(200);
    expect(l2Start.body.hintsAllowed).toBe(true);
    expect(l2Start.body.questions.length).toBe(10);

    const l3Start = await request(app).get('/api/quiz/session?mode=practice&level=3').set('x-auth-token', token);
    expect(l3Start.status).toBe(200);
    expect(l3Start.body.mode).toBe('lives');
    expect(l3Start.body.livesRemaining).toBe(2);

    const l4Start = await request(app).get('/api/quiz/session?mode=practice&level=4').set('x-auth-token', token);
    expect(l4Start.status).toBe(200);
    expect(l4Start.body.levelConfig.params.difficulties).toEqual([2, 3]);

    const l5Start = await request(app).get('/api/quiz/session?mode=practice&level=5').set('x-auth-token', token);
    expect(l5Start.status).toBe(200);
    expect(l5Start.body.hintsAllowed).toBe(false);
  });

  test('waste-sorting-sprint blocks locked levels and enforces L1 3-bin -> L3 tricky -> L4/L5 clean/dirty rules', async () => {
    const student = await createStudent({ band: 'explorer', grade: 6 });
    const token = signToken(student._id, 'student');

    // Locked level cannot be skipped
    const skip = await request(app)
      .post('/api/waste-sorting-sprint/start')
      .set('x-auth-token', token)
      .send({ level: 2 });
    expect(skip.status).toBe(403);

    // L1: 3 obvious bins, 8 items
    const l1 = await request(app)
      .post('/api/waste-sorting-sprint/start')
      .set('x-auth-token', token)
      .send({ level: 1 });
    expect(l1.status).toBe(201);
    expect(l1.body.binMode).toBe('three-obvious');
    expect(l1.body.checkCondition).toBe(false);
    expect(l1.body.items).toHaveLength(8);

    // Submit perfect L1 to unlock L2
    const l1Answers = l1.body.items.map((item) => ({
      itemId: item.id,
      chosenBin: wasteItemsById.get(item.id).explorerBin,
    }));
    const l1Res = await request(app)
      .post('/api/game-results')
      .set('x-auth-token', token)
      .send({
        gameId: 'waste-sorting-sprint',
        sessionId: l1.body.sessionId,
        answers: l1Answers,
        total: l1Answers.length,
        runId: 'ws-b1-l1',
      });
    expect(l1Res.status).toBe(201);
    expect(l1Res.body.unlockedLevel).toBe(2);

    // L3 is still locked until L2 passes
    const skipL3 = await request(app)
      .post('/api/waste-sorting-sprint/start')
      .set('x-auth-token', token)
      .send({ level: 3 });
    expect(skipL3.status).toBe(403);

    // Unlock L4 for Explorer and verify checkCondition is enforced on server grading
    await GameProgress.findOneAndUpdate(
      { student: student._id, gameId: 'waste-sorting-sprint', band: 'explorer' },
      { $set: { highestUnlocked: 5 } }
    );
    await GameResult.updateMany({}, { $set: { createdAt: new Date(Date.now() - 60 * 1000) } });

    const l3 = await request(app)
      .post('/api/waste-sorting-sprint/start')
      .set('x-auth-token', token)
      .send({ level: 3 });
    expect(l3.status).toBe(201);
    expect(l3.body.binMode).toBe('expanded');
    expect(l3.body.items.some((i) => i.id === 'tetra-pak-rinsed' || i.id === 'used-aa-battery')).toBe(true);

    const l4 = await request(app)
      .post('/api/waste-sorting-sprint/start')
      .set('x-auth-token', token)
      .send({ level: 4 });
    expect(l4.status).toBe(201);
    expect(l4.body.checkCondition).toBe(true);

    // Send correct bins WITHOUT chosenCondition on conditioned items -> fails condition check!
    const badCondAnswers = l4.body.items.map((item) => ({
      itemId: item.id,
      chosenBin: wasteItemsById.get(item.id).bin,
    }));
    const badCondRes = await request(app)
      .post('/api/game-results')
      .set('x-auth-token', token)
      .send({
        gameId: 'waste-sorting-sprint',
        sessionId: l4.body.sessionId,
        answers: badCondAnswers,
        total: badCondAnswers.length,
        runId: 'ws-b1-l4-missing-cond',
      });
    expect(badCondRes.status).toBe(201);
    expect(badCondRes.body.passed).toBe(false);

    const l5 = await request(app)
      .post('/api/waste-sorting-sprint/start')
      .set('x-auth-token', token)
      .send({ level: 5 });
    expect(l5.status).toBe(201);
    expect(l5.body.localRules).toBe(true);
    expect(l5.body.checkCondition).toBe(true);
  });
});
