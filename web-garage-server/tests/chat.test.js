process.env.JWT_SECRET = 'test-jwt-secret-key';
process.env.MONGO_URI = 'mongodb://127.0.0.1:27017/ecolearn-test';
process.env.GEMINI_API_KEY = 'test-gemini-key';
process.env.CLIENT_ORIGIN = 'http://localhost:5173';
process.env.RAG_SERVICE_URL = 'http://127.0.0.1:8000';

const request = require('supertest');
const mongoose = require('mongoose');
const jwt = require('jsonwebtoken');
const { MongoMemoryServer } = require('mongodb-memory-server');

const app = require('../app');
const Student = require('../models/Student');

let mongoServer;
const originalFetch = global.fetch;

function signToken(id, role = 'student') {
  return jwt.sign({ user: { id: id.toString(), role } }, process.env.JWT_SECRET, {
    expiresIn: '1h',
  });
}

async function createStudent(overrides = {}) {
  return Student.create({
    name: 'RAG Student',
    email: `rag-${Date.now()}-${Math.random()}@test.com`,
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

beforeAll(async () => {
  mongoServer = await MongoMemoryServer.create();
  await mongoose.connect(mongoServer.getUri());
});

afterAll(async () => {
  global.fetch = originalFetch;
  await mongoose.disconnect();
  await mongoServer.stop();
});

beforeEach(async () => {
  global.fetch = jest.fn();
  delete process.env.RAG_API_KEY;
  await Student.deleteMany({});
});

describe('POST /api/chat (RAG integration)', () => {
  it('rejects unauthenticated requests and empty messages', async () => {
    const noAuth = await request(app).post('/api/chat').send({ message: 'What is a food chain?' });
    expect(noAuth.status).toBe(401);

    const student = await createStudent();
    const token = signToken(student._id);
    const badMsg = await request(app)
      .post('/api/chat')
      .set('x-auth-token', token)
      .send({ message: '   ' });
    expect(badMsg.status).toBe(400);
    expect(badMsg.body.error).toBe('Message is required.');
  });

  it('answers greetings without hitting the RAG service', async () => {
    const student = await createStudent();
    const token = signToken(student._id);

    const res = await request(app)
      .post('/api/chat')
      .set('x-auth-token', token)
      .send({ message: 'hello' });

    expect(res.status).toBe(200);
    expect(res.body.reply).toMatch(/EcoGuide|curious/i);
    expect(global.fetch).not.toHaveBeenCalled();
  });

  it('forwards student band, history, and optional x-rag-key to FastAPI and returns sources', async () => {
    process.env.RAG_API_KEY = 'rag-secret';
    const student = await createStudent({ band: 'explorer', grade: 7 });
    const token = signToken(student._id);

    global.fetch.mockResolvedValue({
      ok: true,
      json: async () => ({
        answer: 'Decomposers break down dead matter. [1]',
        enough_context: true,
        sources: [{ n: 1, chunk_id: 'c1', breadcrumb: 'Class 10 > NCERT > Our Environment', page_label: '1-2', score: 0.03 }],
        follow_ups: ['What are saprotrophs?'],
        standalone_question: 'What do decomposers do?',
        band: 'explorer',
      }),
    });

    const res = await request(app)
      .post('/api/chat')
      .set('x-auth-token', token)
      .send({
        message: 'what do decomposers do?',
        history: [{ role: 'student', content: 'Tell me about ecosystems' }],
      });

    expect(res.status).toBe(200);
    expect(res.body.reply).toContain('[1]');
    expect(res.body.sources).toHaveLength(1);
    expect(res.body.followUps).toEqual(['What are saprotrophs?']);
    expect(res.body.band).toBe('explorer');

    expect(global.fetch).toHaveBeenCalledTimes(1);
    const [url, options] = global.fetch.mock.calls[0];
    expect(url).toBe('http://127.0.0.1:8000/ask');
    expect(options.headers['x-rag-key']).toBe('rag-secret');
    expect(JSON.parse(options.body)).toEqual({
      question: 'what do decomposers do?',
      band: 'explorer',
      history: [{ role: 'student', content: 'Tell me about ecosystems' }],
    });
  });

  it('returns 503 when the RAG service is unreachable', async () => {
    const student = await createStudent({ band: 'achiever', grade: 10 });
    const token = signToken(student._id);

    global.fetch.mockRejectedValue(new Error('connect ECONNREFUSED 127.0.0.1:8000'));

    const res = await request(app)
      .post('/api/chat')
      .set('x-auth-token', token)
      .send({ message: 'unique uncached question about soil erosion' });

    expect(res.status).toBe(503);
    expect(res.body.error).toMatch(/RAG service is running/i);
  });

  it('forwards conversation_id and x-user-id without greeting shortcut when persistent conversation is active', async () => {
    const student = await createStudent({ band: 'explorer', grade: 7 });
    const token = signToken(student._id);

    global.fetch.mockResolvedValue({
      ok: true,
      json: async () => ({
        answer: 'Hello! Ask me about ecosystems.',
        enough_context: false,
        sources: [],
        follow_ups: [],
        band: 'explorer',
        conversation_id: '11111111-1111-4111-8111-111111111111',
        conversation: {
          id: '11111111-1111-4111-8111-111111111111',
          title: 'hello',
          created_at: '2026-12-13T00:00:00Z',
          updated_at: '2026-12-13T00:00:01Z',
        },
      }),
    });

    const res = await request(app)
      .post('/api/chat')
      .set('x-auth-token', token)
      .send({
        message: 'hello',
        conversation_id: '11111111-1111-4111-8111-111111111111',
      });

    expect(res.status).toBe(200);
    expect(res.body.conversation_id).toBe('11111111-1111-4111-8111-111111111111');
    expect(res.body.conversation.title).toBe('hello');
    expect(global.fetch).toHaveBeenCalledTimes(1);
    const [url, options] = global.fetch.mock.calls[0];
    expect(url).toBe('http://127.0.0.1:8000/ask');
    expect(options.headers['x-user-id']).toBe(student._id.toString());
    expect(JSON.parse(options.body)).toEqual({
      question: 'hello',
      band: 'explorer',
      history: [],
      conversation_id: '11111111-1111-4111-8111-111111111111',
    });
  });
});

describe('/api/conversations (persistent chat proxy)', () => {
  it('requires authentication for all conversation endpoints', async () => {
    const listRes = await request(app).get('/api/conversations');
    expect(listRes.status).toBe(401);

    const createRes = await request(app).post('/api/conversations').send({});
    expect(createRes.status).toBe(401);

    const msgRes = await request(app).get('/api/conversations/abc/messages');
    expect(msgRes.status).toBe(401);

    const delRes = await request(app).delete('/api/conversations/abc');
    expect(delRes.status).toBe(401);
  });

  it('lists, creates, loads messages, deletes, and propagates 404 ownership errors', async () => {
    const student = await createStudent();
    const token = signToken(student._id);
    const convId = '22222222-2222-4222-8222-222222222222';

    global.fetch.mockResolvedValueOnce({
      ok: true,
      json: async () => ({
        conversations: [{ id: convId, title: 'Water Cycle', updated_at: '2026-12-13T00:00:00Z' }],
      }),
    });
    const listRes = await request(app).get('/api/conversations').set('x-auth-token', token);
    expect(listRes.status).toBe(200);
    expect(listRes.body.conversations).toHaveLength(1);
    expect(global.fetch.mock.calls[0][1].headers['x-user-id']).toBe(student._id.toString());

    global.fetch.mockResolvedValueOnce({
      ok: true,
      json: async () => ({ id: convId, title: 'New Conversation' }),
    });
    const createRes = await request(app)
      .post('/api/conversations')
      .set('x-auth-token', token)
      .send({});
    expect(createRes.status).toBe(201);
    expect(createRes.body.id).toBe(convId);

    global.fetch.mockResolvedValueOnce({
      ok: false,
      status: 404,
      json: async () => ({ detail: 'Conversation not found.' }),
    });
    const deniedRes = await request(app)
      .get(`/api/conversations/${convId}/messages`)
      .set('x-auth-token', token);
    expect(deniedRes.status).toBe(404);
    expect(deniedRes.body.error).toBe('Conversation not found.');

    global.fetch.mockResolvedValueOnce({
      ok: true,
      json: async () => ({ deleted: true, id: convId }),
    });
    const delRes = await request(app)
      .delete(`/api/conversations/${convId}`)
      .set('x-auth-token', token);
    expect(delRes.status).toBe(200);
    expect(delRes.body.deleted).toBe(true);
  });
});

describe('POST /api/chat/stream (SSE proxy)', () => {
  it('requires auth and pipes upstream SSE token events', async () => {
    const noAuth = await request(app).post('/api/chat/stream').send({ message: 'hi' });
    expect(noAuth.status).toBe(401);

    const student = await createStudent({ band: 'explorer', grade: 7 });
    const token = signToken(student._id);
    const convId = '33333333-3333-4333-8333-333333333333';

    const encoder = new TextEncoder();
    const sseChunks = [
      encoder.encode('data: {"type":"token","token":"Hello "}\n\n'),
      encoder.encode('data: {"type":"done","reply":"Hello world","conversation_id":"' + convId + '"}\n\n'),
    ];
    let idx = 0;

    global.fetch.mockResolvedValueOnce({
      ok: true,
      body: {
        getReader: () => ({
          read: async () => {
            if (idx < sseChunks.length) {
              return { done: false, value: sseChunks[idx++] };
            }
            return { done: true, value: undefined };
          },
          releaseLock: () => {},
        }),
      },
    });

    const res = await request(app)
      .post('/api/chat/stream')
      .set('x-auth-token', token)
      .send({ message: 'What is water cycle?', conversation_id: convId });

    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toMatch(/text\/event-stream/);
    expect(res.text).toContain('"token":"Hello "');
    expect(res.text).toContain('"type":"done"');
    const [url, options] = global.fetch.mock.calls[0];
    expect(url).toBe('http://127.0.0.1:8000/ask/stream');
    expect(options.headers['x-user-id']).toBe(student._id.toString());
  });
});
