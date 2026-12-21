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
const StudyChapter = require('../models/StudyChapter');
const StudyCard = require('../models/StudyCard');
const StudyProgress = require('../models/StudyProgress');
const { migrateTasksAndSubmissions } = require('../scripts/migrateTasksAndSubmissions');
const { cleanupExpiredTaskPhotos } = require('../scripts/cleanupExpiredTaskPhotos');

let mongoServer;

// Minimal valid 1x1 JPEG header + EOI bytes and PNG header bytes for magic-byte tests
const VALID_JPEG = Buffer.from([
  0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01, 0xff, 0xd9,
]);
const VALID_PNG = Buffer.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d,
]);

function signToken(id, role, extra = {}) {
  return jwt.sign({ user: { id: id.toString(), role, ...extra } }, process.env.JWT_SECRET, {
    expiresIn: '1h',
  });
}

async function setupSchoolFixture() {
  const teacher1 = await Teacher.create({
    name: 'Teacher One',
    email: `t1-${Date.now()}-${Math.random()}@test.com`,
    password: 'password123',
    school: 'Green Valley',
  });
  const teacher2 = await Teacher.create({
    name: 'Teacher Two',
    email: `t2-${Date.now()}-${Math.random()}@test.com`,
    password: 'password123',
    school: 'Green Valley',
  });
  const class1 = await Class.create({
    name: 'Class 10A',
    schoolName: 'Green Valley',
    teacher: teacher1._id,
    // Intentionally leave students/tasks/submissions empty to prove Class array bugs are fixed
  });
  const class2 = await Class.create({
    name: 'Class 10B',
    schoolName: 'Green Valley',
    teacher: teacher2._id,
  });

  const student1 = await Student.create({
    name: 'Student One',
    email: `s1-${Date.now()}-${Math.random()}@test.com`,
    password: 'password123',
    educationType: 'school',
    grade: 10,
    band: 'achiever',
    school: 'Green Valley',
    ecoPoints: 0,
    mentor: teacher1._id,
    classId: class1._id,
  });
  const student2 = await Student.create({
    name: 'Student Two (Other Class)',
    email: `s2-${Date.now()}-${Math.random()}@test.com`,
    password: 'password123',
    educationType: 'school',
    grade: 10,
    band: 'achiever',
    school: 'Green Valley',
    ecoPoints: 0,
    mentor: teacher2._id,
    classId: class2._id,
  });

  return {
    teacher1,
    teacher2,
    class1,
    class2,
    student1,
    student2,
    t1Token: signToken(teacher1._id, 'teacher'),
    t2Token: signToken(teacher2._id, 'teacher'),
    s1Token: signToken(student1._id, 'student'),
    s2Token: signToken(student2._id, 'student'),
    adminToken: signToken(new mongoose.Types.ObjectId(), 'school_admin', {
      schoolName: 'Green Valley',
    }),
    otherAdminToken: signToken(new mongoose.Types.ObjectId(), 'school_admin', {
      schoolName: 'Other School',
    }),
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
    StudyChapter.init(),
    StudyCard.init(),
    StudyProgress.init(),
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
    StudyChapter.deleteMany({}),
    StudyCard.deleteMany({}),
    StudyProgress.deleteMany({}),
  ]);
});

afterAll(async () => {
  await mongoose.disconnect();
  if (mongoServer) await mongoServer.stop();
});

describe('Teacher-Assigned Tasks & Private Photos API', () => {
  test('enforces strict authorization matrix (401 missing, 403 cross-class/role, admin read-only)', async () => {
    const f = await setupSchoolFixture();
    const futureDue = new Date(Date.now() + 86400000).toISOString();

    await request(app).get('/api/tasks').expect(401);
    await request(app).get('/api/tasks/my').expect(401);

    // Student cannot create task; Teacher2 cannot create task in Teacher1's class; Admin cannot create task
    await request(app)
      .post('/api/tasks')
      .set('x-auth-token', f.s1Token)
      .send({ title: 'T', instructions: 'I', dueDate: futureDue, points: 50, classId: f.class1._id })
      .expect(403);
    await request(app)
      .post('/api/tasks')
      .set('x-auth-token', f.t2Token)
      .send({ title: 'T', instructions: 'I', dueDate: futureDue, points: 50, classId: f.class1._id })
      .expect(403);
    await request(app)
      .post('/api/tasks')
      .set('x-auth-token', f.adminToken)
      .send({ title: 'T', instructions: 'I', dueDate: futureDue, points: 50, classId: f.class1._id })
      .expect(403);

    // Teacher1 creates whole-class task despite empty Class.students array
    const createRes = await request(app)
      .post('/api/tasks')
      .set('x-auth-token', f.t1Token)
      .send({
        title: 'Compost Bin Setup',
        instructions: 'Write a short reflection on setting up compost.',
        answerType: 'text',
        config: { prompt: 'Describe the layers', minWords: 3, maxWords: 50 },
        dueDate: futureDue,
        points: 50,
        classId: f.class1._id,
        assignScope: 'class',
      })
      .expect(201);

    const taskId = createRes.body._id;

    // Student1 sees it via Student.classId; Student2 (class2) does not
    const s1Tasks = await request(app).get('/api/tasks/my').set('x-auth-token', f.s1Token).expect(200);
    expect(s1Tasks.body).toHaveLength(1);
    const s2Tasks = await request(app).get('/api/tasks/my').set('x-auth-token', f.s2Token).expect(200);
    expect(s2Tasks.body).toHaveLength(0);

    // Teacher1 can check completion table via Student.classId; Teacher2 and OtherAdmin get 403; Same-school Admin is read-only
    const compRes = await request(app)
      .get(`/api/tasks/${taskId}/completion`)
      .set('x-auth-token', f.t1Token)
      .expect(200);
    expect(compRes.body.rows).toHaveLength(1);
    expect(compRes.body.rows[0].status).toBe('not_submitted');

    await request(app)
      .get(`/api/tasks/${taskId}/completion`)
      .set('x-auth-token', f.t2Token)
      .expect(403);
    await request(app)
      .get(`/api/tasks/${taskId}/completion`)
      .set('x-auth-token', f.adminToken)
      .expect(200);
    await request(app)
      .get(`/api/tasks/${taskId}/completion`)
      .set('x-auth-token', f.otherAdminToken)
      .expect(403);

    // Student2 cannot submit to Class1 task
    await request(app)
      .post('/api/submissions')
      .set('x-auth-token', f.s2Token)
      .send({ taskId, payload: { text: 'One two three four' } })
      .expect(403);
  });

  test('validates text, number, and choice tasks; hides choice answer until submit and auto-awards', async () => {
    const f = await setupSchoolFixture();
    const futureDue = new Date(Date.now() + 86400000).toISOString();

    // 1. Number task validation
    const numTaskRes = await request(app)
      .post('/api/tasks')
      .set('x-auth-token', f.t1Token)
      .send({
        title: 'Meter Reading',
        instructions: 'Log kWh',
        answerType: 'number',
        config: { unit: 'kWh', minValue: 10, maxValue: 500, decimals: 1 },
        dueDate: futureDue,
        points: 30,
        classId: f.class1._id,
      })
      .expect(201);

    await request(app)
      .post('/api/submissions')
      .set('x-auth-token', f.s1Token)
      .send({ taskId: numTaskRes.body._id, payload: { number: 5 } }) // below minValue
      .expect(400);
    await request(app)
      .post('/api/submissions')
      .set('x-auth-token', f.s1Token)
      .send({ taskId: numTaskRes.body._id, payload: { number: 25.45 } }) // > 1 decimal
      .expect(400);
    await request(app)
      .post('/api/submissions')
      .set('x-auth-token', f.s1Token)
      .send({ taskId: numTaskRes.body._id, payload: { number: 25.5 } })
      .expect(201);

    // 2. Choice task: no leakage before submit; auto-graded on submit
    const choiceTaskRes = await request(app)
      .post('/api/tasks')
      .set('x-auth-token', f.t1Token)
      .send({
        title: 'Solar Choice',
        instructions: 'Pick the renewable energy source',
        answerType: 'choice',
        config: {
          question: 'Which is renewable?',
          options: ['Coal', 'Solar', 'Diesel'],
          correctIndex: 1,
          explanation: 'Solar energy replenishes continuously.',
        },
        dueDate: futureDue,
        points: 40,
        classId: f.class1._id,
      })
      .expect(201);

    const studentTaskBefore = await request(app)
      .get(`/api/tasks/${choiceTaskRes.body._id}`)
      .set('x-auth-token', f.s1Token)
      .expect(200);
    expect(studentTaskBefore.body.config.correctIndex).toBeUndefined();
    expect(studentTaskBefore.body.config.explanation).toBeUndefined();

    const choiceSubmit = await request(app)
      .post('/api/submissions')
      .set('x-auth-token', f.s1Token)
      .send({ taskId: choiceTaskRes.body._id, payload: { selectedIndex: 1 }, points: 9999 })
      .expect(201);

    expect(choiceSubmit.body.submission.status).toBe('approved');
    expect(choiceSubmit.body.pointsAwarded).toBe(40);
    expect(choiceSubmit.body.grading.correct).toBe(true);
    expect(choiceSubmit.body.grading.explanation).toBe('Solar energy replenishes continuously.');
  });

  test('validates private photos via magic bytes, enforces ownership, and supports delete & cleanup', async () => {
    const f = await setupSchoolFixture();
    const futureDue = new Date(Date.now() + 86400000).toISOString();

    const photoTaskRes = await request(app)
      .post('/api/tasks')
      .set('x-auth-token', f.t1Token)
      .send({
        title: 'Plant Sapling Photo',
        instructions: 'Show the sapling and pot',
        answerType: 'photo',
        config: { prompt: 'Clear photo of sapling', minPhotos: 1, maxPhotos: 2 },
        dueDate: futureDue,
        points: 60,
        classId: f.class1._id,
      })
      .expect(201);
    const taskId = photoTaskRes.body._id;

    // Non-image spoofed as image/jpeg rejected via magic bytes
    await request(app)
      .post(`/api/task-photos?taskId=${taskId}`)
      .set('x-auth-token', f.s1Token)
      .set('Content-Type', 'image/jpeg')
      .send(Buffer.from('not-actually-an-image-script'))
      .expect(400);

    // Oversized upload (> 3 MB) rejected with 413
    const tooBig = Buffer.concat([VALID_JPEG, Buffer.alloc(3 * 1024 * 1024 + 50)]);
    await request(app)
      .post(`/api/task-photos?taskId=${taskId}`)
      .set('x-auth-token', f.s1Token)
      .set('Content-Type', 'image/jpeg')
      .send(tooBig)
      .expect(413);

    // Valid JPEG & PNG uploaded privately
    const up1 = await request(app)
      .post(`/api/task-photos?taskId=${taskId}`)
      .set('x-auth-token', f.s1Token)
      .set('Content-Type', 'image/jpeg')
      .send(VALID_JPEG)
      .expect(201);
    const up2 = await request(app)
      .post(`/api/task-photos?taskId=${taskId}`)
      .set('x-auth-token', f.s1Token)
      .set('Content-Type', 'image/png')
      .send(VALID_PNG)
      .expect(201);

    const fileId1 = up1.body.fileId;
    const fileId2 = up2.body.fileId;

    // Ownership checks on GET /api/task-photos/:fileId
    await request(app).get(`/api/task-photos/${fileId1}`).expect(401);
    await request(app).get(`/api/task-photos/${fileId1}`).set('x-auth-token', f.s2Token).expect(403);
    await request(app).get(`/api/task-photos/${fileId1}`).set('x-auth-token', f.t2Token).expect(403);
    await request(app).get(`/api/task-photos/${fileId1}`).set('x-auth-token', f.otherAdminToken).expect(403);

    const ownerFetch = await request(app)
      .get(`/api/task-photos/${fileId1}`)
      .set('x-auth-token', f.s1Token)
      .expect(200);
    expect(ownerFetch.headers['cache-control']).toBe('private, no-store');

    await request(app).get(`/api/task-photos/${fileId1}`).set('x-auth-token', f.t1Token).expect(200);
    await request(app).get(`/api/task-photos/${fileId1}`).set('x-auth-token', f.adminToken).expect(200);

    // Student can delete unused photo2 before submitting
    await request(app)
      .delete(`/api/task-photos/${fileId2}`)
      .set('x-auth-token', f.s1Token)
      .expect(200);

    // Submit with fileId1
    const subRes = await request(app)
      .post('/api/submissions')
      .set('x-auth-token', f.s1Token)
      .send({ taskId, payload: { photoIds: [fileId1], caption: 'Neem sapling' } })
      .expect(201);

    // Cannot delete photo while submission is in 'submitted' state
    await request(app)
      .delete(`/api/task-photos/${fileId1}`)
      .set('x-auth-token', f.s1Token)
      .expect(409);

    // Retention cleanup removes expired photos when invoked explicitly
    await TaskPhoto.collection.updateOne(
      { _id: new mongoose.Types.ObjectId(fileId1) },
      { $set: { createdAt: new Date(Date.now() - 100 * 86400000) } }
    );
    const cleanupRes = await cleanupExpiredTaskPhotos({
      retentionDays: 90,
      logger: { log: jest.fn() },
    });
    expect(cleanupRes.deletedCount).toBe(1);
    const updatedSub = await Submission.findById(subRes.body.submission._id).lean();
    expect(updatedSub.payload.photos).toHaveLength(0);
  });

  test('enforces late rule, return feedback + resubmission history, and atomic concurrent approval scoring', async () => {
    const f = await setupSchoolFixture();
    const pastDue = new Date(Date.now() - 3600 * 1000).toISOString();
    const futureDue = new Date(Date.now() + 86400000).toISOString();

    const strictTask = await request(app)
      .post('/api/tasks')
      .set('x-auth-token', f.t1Token)
      .send({
        title: 'Strict Deadline Task',
        instructions: 'Write summary',
        answerType: 'text',
        dueDate: pastDue,
        allowLate: false,
        points: 50,
        classId: f.class1._id,
      })
      .expect(201);

    await request(app)
      .post('/api/submissions')
      .set('x-auth-token', f.s1Token)
      .send({ taskId: strictTask.body._id, payload: { text: 'Late attempt' } })
      .expect(400);

    const lateAllowedTask = await request(app)
      .post('/api/tasks')
      .set('x-auth-token', f.t1Token)
      .send({
        title: 'Flexible Task',
        instructions: 'Write summary',
        answerType: 'text',
        dueDate: futureDue,
        allowLate: true,
        points: 85,
        classId: f.class1._id,
      })
      .expect(201);

    const subCreate = await request(app)
      .post('/api/submissions')
      .set('x-auth-token', f.s1Token)
      .send({ taskId: lateAllowedTask.body._id, payload: { text: 'First draft attempt' } })
      .expect(201);
    const subId = subCreate.body.submission._id;

    // Returning without written feedback is rejected
    await request(app)
      .post(`/api/submissions/${subId}/return`)
      .set('x-auth-token', f.t1Token)
      .send({ feedback: '   ' })
      .expect(400);

    // Return with feedback
    const returnedRes = await request(app)
      .post(`/api/submissions/${subId}/return`)
      .set('x-auth-token', f.t1Token)
      .send({ feedback: 'Please add measurements.' })
      .expect(200);
    expect(returnedRes.body.submission.status).toBe('returned');

    // Resubmit keeps full attempt history
    const resubRes = await request(app)
      .put(`/api/submissions/${subId}/resubmit`)
      .set('x-auth-token', f.s1Token)
      .send({ payload: { text: 'Updated with 12L saved measurement' } })
      .expect(200);
    expect(resubRes.body.submission.status).toBe('submitted');
    expect(resubRes.body.submission.attempts).toHaveLength(3);

    // Approve twice concurrently at 70% (round(85 * 0.7) = 60 pts); client score ignored
    const approvals = await Promise.all([
      request(app)
        .post(`/api/submissions/${subId}/approve`)
        .set('x-auth-token', f.t1Token)
        .send({ scorePercent: 70, points: 9999 }),
      request(app)
        .post(`/api/submissions/${subId}/approve`)
        .set('x-auth-token', f.t1Token)
        .send({ scorePercent: 70, points: 9999 }),
    ]);

    expect(approvals.every((r) => r.status === 200)).toBe(true);
    const totalPoints = approvals.reduce((s, r) => s + r.body.pointsAwarded, 0);
    expect(totalPoints).toBe(60);

    const ledgerEntries = await PointsEntry.find({
      student: f.student1._id,
      source: 'task',
      sourceId: lateAllowedTask.body._id,
    }).lean();
    expect(ledgerEntries).toHaveLength(1);
    expect(ledgerEntries[0].points).toBe(60);
  });

  test('auto-completes study task only when chapter completes after assignment and migrates legacy tasks', async () => {
    const f = await setupSchoolFixture();
    const futureDue = new Date(Date.now() + 86400000).toISOString();

    const chapter = await StudyChapter.create({
      documentId: 'class_10_water',
      title: 'Water Resources',
      classLevel: 10,
      band: 'achiever',
      cardCount: 1,
      publishedCardCount: 1,
      status: 'published',
    });
    const card = await StudyCard.create({
      chapter: chapter._id,
      documentId: 'class_10_water',
      cardId: 'class_10_water-001',
      order: 1,
      title: { en: 'Water Card' },
      hook: { en: 'Hook' },
      keyIdea: { en: 'Idea' },
      mcqs: [{ question: 'Q', options: ['A', 'B'], correctIndex: 0, explanation: 'Exp' }],
      band: 'achiever',
      reviewed: true,
      status: 'published',
    });

    const studyTaskRes = await request(app)
      .post('/api/tasks')
      .set('x-auth-token', f.t1Token)
      .send({
        title: 'Study Water Chapter',
        instructions: 'Complete all cards in Water Resources',
        answerType: 'study',
        config: { chapterId: 'class_10_water' },
        dueDate: futureDue,
        points: 35,
        classId: f.class1._id,
      })
      .expect(201);

    // Complete the card via Study API — triggers chapter completion & study task auto-completion
    await request(app)
      .post(`/api/study/cards/${card.cardId}/answer`)
      .set('x-auth-token', f.s1Token)
      .send({ questionIndex: 0, selectedIndex: 0 })
      .expect(200);
    await request(app)
      .post(`/api/study/cards/${card.cardId}/complete`)
      .set('x-auth-token', f.s1Token)
      .expect(200);

    const tasksAfter = await request(app).get('/api/tasks/my').set('x-auth-token', f.s1Token).expect(200);
    const matching = tasksAfter.body.find((t) => String(t._id) === String(studyTaskRes.body._id));
    expect(matching.mySubmission).toBeTruthy();
    expect(matching.mySubmission.status).toBe('approved');
    expect(matching.mySubmission.pointsAwarded).toBe(35);

    // Legacy migration test
    const legacyTask = await Task.collection.insertOne({
      title: 'Legacy Task',
      description: 'Legacy Desc',
      dueDate: new Date(futureDue),
      points: 20,
      classId: f.class1._id,
      teacher: f.teacher1._id,
      assignedTo: [],
    });
    await Submission.collection.insertOne({
      task: legacyTask.insertedId,
      student: f.student2._id,
      class: f.class1._id,
      content: 'Old plain text',
      status: 'pending',
      score: 0,
    });

    const mig = await migrateTasksAndSubmissions({ logger: { log: jest.fn() } });
    expect(mig.tasksUpdated).toBe(1);
    expect(mig.submissionsUpdated).toBe(1);
    const migratedTask = await Task.findById(legacyTask.insertedId).lean();
    expect(migratedTask.answerType).toBe('text');
    expect(migratedTask.assignScope).toBe('class');
  });
});
