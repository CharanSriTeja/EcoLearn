process.env.JWT_SECRET = 'test-jwt-secret-key';
process.env.MONGO_URI = 'mongodb://127.0.0.1:27017/ecolearn-test';
process.env.CLIENT_ORIGIN = 'http://localhost:5173';

const request = require('supertest');
const mongoose = require('mongoose');
const jwt = require('jsonwebtoken');
const { MongoMemoryServer } = require('mongodb-memory-server');

const app = require('../app');
const Student = require('../models/Student');
const Teacher = require('../models/Teacher');
const Class = require('../models/Class');
const Task = require('../models/Task');
const Submission = require('../models/Submission');
const TaskPhoto = require('../models/TaskPhoto');
const PointsEntry = require('../models/PointsEntry');

let mongoServer;

function signToken(id, role, extra = {}) {
  return jwt.sign({ user: { id: id.toString(), role, ...extra } }, process.env.JWT_SECRET, {
    expiresIn: '1h',
  });
}

async function createFixture() {
  const t1 = await Teacher.create({
    name: 'Teacher A',
    email: `qa-t1-${Date.now()}-${Math.random()}@test.com`,
    password: 'pw',
    school: 'Eco School',
  });
  const t2 = await Teacher.create({
    name: 'Teacher B',
    email: `qa-t2-${Date.now()}-${Math.random()}@test.com`,
    password: 'pw',
    school: 'Eco School',
  });
  const c1 = await Class.create({ name: '10-A', schoolName: 'Eco School', teacher: t1._id });
  const c2 = await Class.create({ name: '10-B', schoolName: 'Eco School', teacher: t2._id });

  const s1 = await Student.create({
    name: 'Student A1',
    email: `qa-s1-${Date.now()}-${Math.random()}@test.com`,
    password: 'pw',
    educationType: 'school',
    grade: 10,
    band: 'achiever',
    school: 'Eco School',
    ecoPoints: 0,
    mentor: t1._id,
    classId: c1._id,
  });
  const s2 = await Student.create({
    name: 'Student A2 (Excluded)',
    email: `qa-s2-${Date.now()}-${Math.random()}@test.com`,
    password: 'pw',
    educationType: 'school',
    grade: 10,
    band: 'achiever',
    school: 'Eco School',
    ecoPoints: 0,
    mentor: t1._id,
    classId: c1._id,
  });
  const sOther = await Student.create({
    name: 'Student B1',
    email: `qa-sb-${Date.now()}-${Math.random()}@test.com`,
    password: 'pw',
    educationType: 'school',
    grade: 10,
    band: 'achiever',
    school: 'Eco School',
    ecoPoints: 0,
    mentor: t2._id,
    classId: c2._id,
  });

  return {
    t1,
    t2,
    c1,
    c2,
    s1,
    s2,
    sOther,
    t1Token: signToken(t1._id, 'teacher'),
    t2Token: signToken(t2._id, 'teacher'),
    s1Token: signToken(s1._id, 'student'),
    s2Token: signToken(s2._id, 'student'),
    sOtherToken: signToken(sOther._id, 'student'),
    adminToken: signToken(new mongoose.Types.ObjectId(), 'school_admin', { schoolName: 'Eco School' }),
  };
}

beforeAll(async () => {
  mongoServer = await MongoMemoryServer.create();
  await mongoose.connect(mongoServer.getUri());
  await Promise.all([
    Student.init(),
    Teacher.init(),
    Class.init(),
    Task.init(),
    Submission.init(),
    TaskPhoto.init(),
    PointsEntry.init(),
  ]);
});

afterEach(async () => {
  await Promise.all([
    Student.deleteMany({}),
    Teacher.deleteMany({}),
    Class.deleteMany({}),
    Task.deleteMany({}),
    Submission.deleteMany({}),
    TaskPhoto.deleteMany({}),
    PointsEntry.deleteMany({}),
  ]);
});

afterAll(async () => {
  await mongoose.disconnect();
  if (mongoServer) await mongoServer.stop();
});

describe('Phase 4 QA: Task & Submission Cheat/Exploit Resistance', () => {
  test('blocks client-tampered points/status and concurrent duplicate submissions on choice & text tasks', async () => {
    const f = await createFixture();
    const futureDue = new Date(Date.now() + 86400000).toISOString();

    const choiceTask = await request(app)
      .post('/api/tasks')
      .set('x-auth-token', f.t1Token)
      .send({
        title: 'Cheat-Proof Choice',
        instructions: 'Answer once',
        answerType: 'choice',
        config: {
          question: 'Best water practice?',
          options: ['Waste', 'Harvest rainwater'],
          correctIndex: 1,
          explanation: 'Rainwater harvesting recharges groundwater.',
        },
        dueDate: futureDue,
        points: 50,
        classId: f.c1._id,
      })
      .expect(201);

    // Concurrent duplicate submit on choice task -> only one succeeds (201), other 409/duplicate prevented; points awarded once
    const concurrentChoice = await Promise.all([
      request(app)
        .post('/api/submissions')
        .set('x-auth-token', f.s1Token)
        .send({
          taskId: choiceTask.body._id,
          payload: { selectedIndex: 1 },
          status: 'approved',
          points: 99999,
          pointsAwarded: 99999,
        }),
      request(app)
        .post('/api/submissions')
        .set('x-auth-token', f.s1Token)
        .send({
          taskId: choiceTask.body._id,
          payload: { selectedIndex: 1 },
          status: 'approved',
          points: 99999,
        }),
    ]);

    expect(concurrentChoice.filter((r) => r.status === 201)).toHaveLength(1);
    expect(concurrentChoice.filter((r) => r.status === 409)).toHaveLength(1);

    const ledger = await PointsEntry.find({
      student: f.s1._id,
      source: 'task',
      sourceId: choiceTask.body._id,
    }).lean();
    expect(ledger).toHaveLength(1);
    expect(ledger[0].points).toBe(50);

    // Resubmit tampering on already-approved choice task blocked
    const subId = concurrentChoice.find((r) => r.status === 201).body.submission._id;
    await request(app)
      .put(`/api/submissions/${subId}/resubmit`)
      .set('x-auth-token', f.s1Token)
      .send({ payload: { selectedIndex: 0 } })
      .expect(400);

    // Text task with tampered client status/score -> stays 'submitted', 0 pts
    const textTask = await request(app)
      .post('/api/tasks')
      .set('x-auth-token', f.t1Token)
      .send({
        title: 'Text Tamper Check',
        instructions: 'Explain briefly',
        answerType: 'text',
        dueDate: futureDue,
        points: 25,
        classId: f.c1._id,
      })
      .expect(201);

    const textSub = await request(app)
      .post('/api/submissions')
      .set('x-auth-token', f.s1Token)
      .send({
        taskId: textTask.body._id,
        payload: { text: 'Clean solar panels save electricity.' },
        status: 'approved',
        score: 9999,
        pointsAwarded: 9999,
      })
      .expect(201);

    expect(textSub.body.submission.status).toBe('submitted');
    expect(textSub.body.submission.pointsAwarded).toBe(0);
    expect(textSub.body.pointsAwarded).toBe(0);

    // Invalid partial percentage (not step of 10) rejected; legacy PUT cannot trust client score
    await request(app)
      .post(`/api/submissions/${textSub.body.submission._id}/approve`)
      .set('x-auth-token', f.t1Token)
      .send({ scorePercent: 75 })
      .expect(400);

    // Student cannot self-approve via PUT /api/submissions/:id
    await request(app)
      .put(`/api/submissions/${textSub.body.submission._id}`)
      .set('x-auth-token', f.s1Token)
      .send({ status: 'approved', score: 9999 })
      .expect(403);
  });

  test('blocks cross-teacher mutations, unselected students, invalid choice tampering, and spoofed files', async () => {
    const f = await createFixture();
    const futureDue = new Date(Date.now() + 86400000).toISOString();

    // Task assigned ONLY to student s1 (not s2 in same class)
    const selectedTask = await request(app)
      .post('/api/tasks')
      .set('x-auth-token', f.t1Token)
      .send({
        title: 'Selected Only',
        instructions: 'Only for Student A1',
        answerType: 'choice',
        config: { question: 'Pick A', options: ['A', 'B'], correctIndex: 0 },
        dueDate: futureDue,
        points: 20,
        classId: f.c1._id,
        assignScope: 'selected',
        assignedTo: [f.s1._id],
      })
      .expect(201);

    const taskId = selectedTask.body._id;

    // Excluded student s2 cannot view or submit; cross-class sOther cannot view
    await request(app).get(`/api/tasks/${taskId}`).set('x-auth-token', f.s2Token).expect(403);
    await request(app)
      .post('/api/submissions')
      .set('x-auth-token', f.s2Token)
      .send({ taskId, payload: { selectedIndex: 0 } })
      .expect(403);
    await request(app).get(`/api/tasks/${taskId}`).set('x-auth-token', f.sOtherToken).expect(403);

    // Invalid/tampered choice indexes rejected
    await request(app)
      .post('/api/submissions')
      .set('x-auth-token', f.s1Token)
      .send({ taskId, payload: { selectedIndex: 99 } })
      .expect(400);
    await request(app)
      .post('/api/submissions')
      .set('x-auth-token', f.s1Token)
      .send({ taskId, payload: { selectedIndex: -1 } })
      .expect(400);

    // Other teacher & admin cannot publish, close, duplicate, or delete
    await request(app).post(`/api/tasks/${taskId}/close`).set('x-auth-token', f.t2Token).expect(403);
    await request(app).post(`/api/tasks/${taskId}/duplicate`).set('x-auth-token', f.adminToken).expect(403);
    await request(app).delete(`/api/tasks/${taskId}`).set('x-auth-token', f.t2Token).expect(403);

    // SVG/HTML spoofed as image/jpeg rejected on photo upload
    const photoTask = await request(app)
      .post('/api/tasks')
      .set('x-auth-token', f.t1Token)
      .send({
        title: 'Photo Spoof Test',
        instructions: 'Upload JPEG/PNG only',
        answerType: 'photo',
        dueDate: futureDue,
        points: 20,
        classId: f.c1._id,
      })
      .expect(201);

    await request(app)
      .post(`/api/task-photos?taskId=${photoTask.body._id}`)
      .set('x-auth-token', f.s1Token)
      .set('Content-Type', 'image/jpeg')
      .send(Buffer.from('<svg onload="alert(1)"></svg>'))
      .expect(400);
  });
});
