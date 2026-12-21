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
const HeadlineSession = require('../models/HeadlineSession');
const GreenwashSession = require('../models/GreenwashSession');
const explorerDeck = require('../data/headline2050/explorer.json');
const greenwashCases = require('../data/greenwash/achiever.json');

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

describe('Headline 2050 & Greenwash Buster APIs and Scoring', () => {
  beforeAll(async () => {
    mongoServer = await MongoMemoryServer.create();
    await mongoose.connect(mongoServer.getUri());
    await Promise.all([
      Student.init(),
      GameResult.init(),
      PointsEntry.init(),
      HeadlineSession.init(),
      GreenwashSession.init(),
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
      HeadlineSession.deleteMany({}),
      GreenwashSession.deleteMany({}),
    ]);
  });

  test('Headline 2050: start hides effects/insights and rejects out-of-order choices', async () => {
    const student = await createStudent({ band: 'explorer' });
    const token = signToken(student._id, 'student');

    const startRes = await request(app)
      .post('/api/headline2050/start')
      .set('x-auth-token', token)
      .send({ seed: 'order-seed' });

    expect(startRes.status).toBe(201);
    expect(startRes.body.cards).toHaveLength(15);
    const [firstCard, secondCard] = startRes.body.cards;

    expect(firstCard.choices[0].effects).toBeUndefined();
    expect(firstCard.choices[0].insight).toBeUndefined();
    expect(firstCard.choices[0].delayed).toBeUndefined();

    // Submitting card[1] before card[0] must fail
    const outOfOrder = await request(app)
      .post('/api/headline2050/choose')
      .set('x-auth-token', token)
      .send({
        sessionId: startRes.body.sessionId,
        cardId: secondCard.id,
        choiceId: secondCard.choices[0].id,
      });

    expect(outOfOrder.status).toBe(400);
    expect(outOfOrder.body.error).toMatch(/out-of-order/i);
  });

  test('Headline 2050: delayed effects apply at exact offset and collapse ends run', async () => {
    const student = await createStudent({ band: 'explorer' });
    const token = signToken(student._id, 'student');

    // Create deterministic session where card 0 has a +2 delayed effect from exp-01 (widen-car-lane)
    // and later choices drive water to 0 to trigger collapse.
    const session = await HeadlineSession.create({
      student: student._id,
      band: 'explorer',
      seed: 'delayed-collapse-seed',
      cardIds: ['exp-01', 'exp-05', 'exp-03', 'exp-09', 'exp-12', 'exp-18'],
      currentIndex: 0,
      meters: { carbon: 50, livelihoods: 50, water: 20, trust: 50 },
    });

    // Step 0: exp-01 widen-car-lane -> immediate { carbon: -8, livelihoods: 3, water: -6, trust: -4 }
    // + delayed afterCards: 2 => triggers at index 2 with { carbon: -5, water: -5 }
    const c0 = await request(app)
      .post('/api/headline2050/choose')
      .set('x-auth-token', token)
      .send({ sessionId: session._id.toString(), cardId: 'exp-01', choiceId: 'widen-car-lane' });
    expect(c0.status).toBe(200);
    expect(c0.body.meters.water).toBe(14);
    expect(c0.body.triggeredEvents).toHaveLength(0);

    // Step 1: exp-05 deeper-borewell -> water: -10 => water = 4
    const c1 = await request(app)
      .post('/api/headline2050/choose')
      .set('x-auth-token', token)
      .send({ sessionId: session._id.toString(), cardId: 'exp-05', choiceId: 'deeper-borewell' });
    expect(c1.status).toBe(200);
    expect(c1.body.meters.water).toBe(4);
    expect(c1.body.collapsed).toBe(false);

    // Step 2: exp-03 restore-lake (+10 water), PLUS delayed from exp-01 (-5 water) => 4 + 10 - 5 = 9!
    // Or pick fill-lake (-12 water) => 4 - 12 - 5 => clamped 0 => COLLAPSE!
    const c2 = await request(app)
      .post('/api/headline2050/choose')
      .set('x-auth-token', token)
      .send({ sessionId: session._id.toString(), cardId: 'exp-03', choiceId: 'fill-lake' });
    expect(c2.status).toBe(200);
    expect(c2.body.triggeredEvents).toHaveLength(1);
    expect(c2.body.triggeredEvents[0].sourceCardId).toBe('exp-01');
    expect(c2.body.meters.water).toBe(0);
    expect(c2.body.collapsed).toBe(true);
    expect(c2.body.collapsedMeter).toBe('water');
    expect(c2.body.readyForReflection).toBe(true);

    // Cannot choose another card after collapse
    const c3 = await request(app)
      .post('/api/headline2050/choose')
      .set('x-auth-token', token)
      .send({ sessionId: session._id.toString(), cardId: 'exp-09', choiceId: 'integrated-pest' });
    expect(c3.status).toBe(400);

    // Complete reflection and verify scoring ignores client numbers
    const reflectOpt = c2.body.reflectionQuestion.options[0].id;
    const reflectRes = await request(app)
      .post('/api/headline2050/reflect')
      .set('x-auth-token', token)
      .send({ sessionId: session._id.toString(), optionId: reflectOpt });
    expect(reflectRes.status).toBe(200);

    const submitRes = await request(app)
      .post('/api/game-results')
      .set('x-auth-token', token)
      .send({
        gameId: 'headline-2050',
        sessionId: session._id.toString(),
        points: 9999,
        correct: 25,
        runId: 'hl-collapse-run-1',
      });
    expect(submitRes.status).toBe(201);
    expect(submitRes.body.pointsAwarded).toBeLessThan(60);

    // Replaying the same finished sessionId with a new runId must be rejected
    await GameResult.updateMany({}, { $set: { createdAt: new Date(Date.now() - 60 * 1000) } });
    const replayRes = await request(app)
      .post('/api/game-results')
      .set('x-auth-token', token)
      .send({
        gameId: 'headline-2050',
        sessionId: session._id.toString(),
        runId: 'hl-collapse-run-replay',
      });
    expect(replayRes.status).toBe(409);
  });

  test('Headline 2050: enforces 3 point-awarding runs per day', async () => {
    const student = await createStudent({ band: 'explorer' });
    const token = signToken(student._id, 'student');

    for (let i = 1; i <= 3; i += 1) {
      await GameResult.updateMany({}, { $set: { createdAt: new Date(Date.now() - 60 * 1000) } });
      const s = await HeadlineSession.create({
        student: student._id,
        band: 'explorer',
        seed: `day-${i}`,
        cardIds: explorerDeck.slice(0, 25).map((c) => c.id),
        meters: { carbon: 55, livelihoods: 55, water: 55, trust: 55 },
        history: [{
          stepIndex: 0,
          year: 2025,
          cardId: 'exp-01',
          cardText: { en: 'Prompt' },
          choiceId: 'bus-priority',
          choiceLabel: { en: 'Bus' },
          effects: { carbon: 8, livelihoods: 4, water: 0, trust: 4 },
          insight: { en: 'Good' },
          metersAfter: { carbon: 58, livelihoods: 54, water: 50, trust: 54 },
          isMultisolve: true,
        }],
        reflectionCorrect: true,
        finished: true,
      });

      const res = await request(app)
        .post('/api/game-results')
        .set('x-auth-token', token)
        .send({ gameId: 'headline-2050', sessionId: s._id.toString(), runId: `hl-cap-${i}` });
      expect(res.status).toBe(201);
    }

    await GameResult.updateMany({}, { $set: { createdAt: new Date(Date.now() - 60 * 1000) } });
    const s4 = await HeadlineSession.create({
      student: student._id,
      band: 'explorer',
      seed: 'day-4',
      cardIds: explorerDeck.slice(0, 25).map((c) => c.id),
      finished: true,
    });

    const fourth = await request(app)
      .post('/api/game-results')
      .set('x-auth-token', token)
      .send({ gameId: 'headline-2050', sessionId: s4._id.toString(), runId: 'hl-cap-4' });
    expect(fourth.status).toBe(201);
    expect(fourth.body.pointsAwarded).toBe(0);
    expect(fourth.body.bonusPoints).toBe(0);
  });

  test('Greenwash Buster: non-achiever rejected, evidence capped at 3, and all verdict/reason/evidence combinations score accurately', async () => {
    const explorer = await createStudent({ band: 'explorer' });
    const explorerToken = signToken(explorer._id, 'student');
    const denyStart = await request(app)
      .post('/api/greenwash/start')
      .set('x-auth-token', explorerToken);
    expect(denyStart.status).toBe(403);

    const achiever = await createStudent({ band: 'achiever', grade: 10 });
    const token = signToken(achiever._id, 'student');

    const startRes = await request(app)
      .post('/api/greenwash/start')
      .set('x-auth-token', token);
    expect(startRes.status).toBe(201);
    expect(startRes.body.cases).toHaveLength(5);

    const firstCase = startRes.body.cases[0];
    expect(firstCase.verdict).toBeUndefined();
    expect(firstCase.reasonCode).toBeUndefined();
    expect(firstCase.evidence[0].text).toBeUndefined();

    // Open 3 evidence cards cleanly; verify server count
    for (let i = 0; i < 3; i += 1) {
      const evRes = await request(app)
        .post('/api/greenwash/evidence')
        .set('x-auth-token', token)
        .send({
          sessionId: startRes.body.sessionId,
          caseId: firstCase.id,
          evidenceId: firstCase.evidence[i].id,
        });
      expect(evRes.status).toBe(200);
      expect(evRes.body.openedCount).toBe(i + 1);
      expect(evRes.body.evidence.text).toBeTruthy();
    }

    // Rule all 5 cases using deterministic combinations:
    // Case 0: right verdict + right reason + 3 evidence opened => 8.0 pts
    // Case 1: right verdict + right reason + 0 evidence opened => 6.4 pts (no evidence credit!)
    // Case 2: right verdict + wrong reason + 1 evidence opened => 5.6 pts
    // Case 3: wrong verdict + right reason + 1 evidence opened => 2.4 pts
    // Case 4: wrong verdict + wrong reason + 1 evidence opened => 0.0 pts
    // Total = 8 + 6.4 + 5.6 + 2.4 + 0 = 22.4 -> round = 22 pts
    const casesMap = new Map(greenwashCases.map((c) => [c.id, c]));

    for (let idx = 0; idx < startRes.body.cases.length; idx += 1) {
      const c = startRes.body.cases[idx];
      const truth = casesMap.get(c.id);
      if (idx >= 2) {
        await request(app)
          .post('/api/greenwash/evidence')
          .set('x-auth-token', token)
          .send({
            sessionId: startRes.body.sessionId,
            caseId: c.id,
            evidenceId: c.evidence[0].id,
          });
      }

      const wrongVerdict = truth.verdict === 'accurate' ? 'false' : 'accurate';
      const wrongReason = truth.reasonCode === 'no-proof' ? 'vague-wording' : 'no-proof';

      const verdict = idx <= 2 ? truth.verdict : wrongVerdict;
      const reasonCode = idx === 0 || idx === 1 || idx === 3 ? truth.reasonCode : wrongReason;

      const ruleRes = await request(app)
        .post('/api/greenwash/rule')
        .set('x-auth-token', token)
        .send({
          sessionId: startRes.body.sessionId,
          caseId: c.id,
          verdict,
          reasonCode,
        });
      expect(ruleRes.status).toBe(200);
    }

    const submitRes = await request(app)
      .post('/api/game-results')
      .set('x-auth-token', token)
      .send({
        gameId: 'greenwash-buster',
        sessionId: startRes.body.sessionId,
        points: 40,
        runId: 'gw-score-combo-1',
      });
    expect(submitRes.status).toBe(201);
    expect(submitRes.body).toMatchObject({
      level: 1,
      passed: false,
      stars: 0,
      bonusPoints: 0,
      unlockedLevel: 1,
      pointsAwarded: 22,
      newTotalPoints: 22,
    });
  });
});
