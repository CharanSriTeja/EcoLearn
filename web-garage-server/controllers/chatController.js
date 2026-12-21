// web-garage-server/controllers/chatController.js

const NodeCache = require('node-cache');
const Student = require('../models/Student');
const { deriveBand, VALID_BANDS } = require('../utils/studentBand');

// 600s cache for identical single-turn (history-free) student questions per band
const chatCache = new NodeCache({ stdTTL: 600, checkperiod: 120 });

const greetings = {
  hi: 'Hello! How can I help you learn about the environment today?',
  hello: 'Hi there! What environmental topic are you curious about?',
  hey: "Hey! I'm EcoGuide, ready to answer your questions on sustainability.",
  'how are you': "I'm an AI, so I'm always running at 100%! What can I help you with?",
  'what is your name': "I'm EcoGuide, your friendly environmental education assistant.",
};

async function resolveStudentBand(user) {
  if (!user || user.role !== 'student' || !user.id) {
    return 'achiever';
  }
  const student = await Student.findById(user.id).select('band educationType grade').lean();
  if (!student) {
    return 'achiever';
  }
  const candidate = student.band || deriveBand(student.educationType, student.grade);
  return VALID_BANDS.includes(candidate) ? candidate : 'achiever';
}

function sanitizeHistory(history) {
  if (!Array.isArray(history)) {
    return [];
  }
  const mapped = [];
  for (const item of history.slice(-6)) {
    if (Array.isArray(item) && item.length >= 2 && typeof item[1] === 'string' && item[1].trim()) {
      const role = item[0] === 'student' || item[0] === 'user' ? 'student' : 'tutor';
      mapped.push({ role, content: item[1].trim().slice(0, 2000) });
    } else if (item && typeof item === 'object' && typeof item.content === 'string' && item.content.trim()) {
      const role = item.role === 'student' || item.role === 'user' ? 'student' : 'tutor';
      mapped.push({ role, content: item.content.trim().slice(0, 2000) });
    }
  }
  return mapped;
}

async function callRagService({ question, band, history, conversationId = null, userId = null }) {
  const baseUrl = (process.env.RAG_SERVICE_URL || 'http://127.0.0.1:8000').replace(/\/+$/, '');
  const timeoutMs = Number(process.env.RAG_TIMEOUT_MS) || 30000;
  const headers = { 'Content-Type': 'application/json' };
  if (process.env.RAG_API_KEY) {
    headers['x-rag-key'] = process.env.RAG_API_KEY;
  }
  if (conversationId && userId) {
    headers['x-user-id'] = String(userId);
  }

  const requestBody = conversationId
    ? { question, band, history, conversation_id: conversationId }
    : { question, band, history };

  let response;
  try {
    response = await fetch(`${baseUrl}/ask`, {
      method: 'POST',
      headers,
      body: JSON.stringify(requestBody),
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch (networkErr) {
    const err = new Error('EcoGuide AI assistant is currently unavailable. Please make sure the RAG service is running.');
    err.statusCode = 503;
    err.cause = networkErr;
    throw err;
  }

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const err = new Error(data.detail || data.error || 'EcoGuide AI assistant could not answer right now.');
    err.statusCode = response.status >= 400 && response.status < 500 ? response.status : 502;
    throw err;
  }

  const payload = {
    reply: data.answer,
    sources: Array.isArray(data.sources) ? data.sources : [],
    followUps: Array.isArray(data.follow_ups) ? data.follow_ups : [],
    enoughContext: Boolean(data.enough_context),
    band: data.band || band,
  };

  if (data.conversation_id || conversationId) {
    payload.conversation_id = data.conversation_id || conversationId;
  }
  if (data.conversation) {
    payload.conversation = data.conversation;
  }

  return payload;
}

exports.generateChatResponse = async (req, res) => {
  try {
    const { message, question, history, conversation_id } = req.body || {};
    const rawMessage = typeof message === 'string' ? message : question;
    if (typeof rawMessage !== 'string' || !rawMessage.trim()) {
      return res.status(400).json({ error: 'Message is required.' });
    }

    const trimmedMessage = rawMessage.trim();
    const lowerCaseMessage = trimmedMessage.toLowerCase();
    const conversationId =
      typeof conversation_id === 'string' && conversation_id.trim()
        ? conversation_id.trim()
        : null;

    if (conversationId) {
      const userId = req.user && req.user.id ? String(req.user.id).trim() : '';
      if (!userId) {
        return res.status(401).json({ error: 'Authentication required.' });
      }
      const band = await resolveStudentBand(req.user);
      const cleanHistory = sanitizeHistory(history);
      const ragPayload = await callRagService({
        question: trimmedMessage,
        band,
        history: cleanHistory,
        conversationId,
        userId,
      });
      return res.json(ragPayload);
    }

    if (greetings[lowerCaseMessage]) {
      return res.json({
        reply: greetings[lowerCaseMessage],
        sources: [],
        followUps: [],
        enoughContext: true,
      });
    }

    const band = await resolveStudentBand(req.user);
    const cleanHistory = sanitizeHistory(history);
    const cacheKey = `${band}:${lowerCaseMessage}`;

    if (cleanHistory.length === 0 && chatCache.has(cacheKey)) {
      return res.json(chatCache.get(cacheKey));
    }

    const ragPayload = await callRagService({
      question: trimmedMessage,
      band,
      history: cleanHistory,
    });

    if (cleanHistory.length === 0) {
      chatCache.set(cacheKey, ragPayload);
    }

    return res.json(ragPayload);
  } catch (error) {
    console.error('Error in chat controller:', error);
    const status = error.statusCode || 500;
    return res.status(status).json({ error: error.message || 'Failed to get a response.' });
  }
};

exports.streamChatResponse = async (req, res) => {
  const abortController = new AbortController();
  const handleClose = () => {
    if (!res.writableEnded) {
      abortController.abort();
    }
  };
  req.on('close', handleClose);

  try {
    const userId = req.user && req.user.id ? String(req.user.id).trim() : '';
    if (!userId) {
      return res.status(401).json({ error: 'Authentication required.' });
    }

    const { message, question, history, conversation_id } = req.body || {};
    const rawMessage = typeof message === 'string' ? message : question;
    if (typeof rawMessage !== 'string' || !rawMessage.trim()) {
      return res.status(400).json({ error: 'Message is required.' });
    }

    const trimmedMessage = rawMessage.trim();
    const conversationId =
      typeof conversation_id === 'string' && conversation_id.trim()
        ? conversation_id.trim()
        : undefined;

    const band = await resolveStudentBand(req.user);
    const cleanHistory = sanitizeHistory(history);

    const baseUrl = (process.env.RAG_SERVICE_URL || 'http://127.0.0.1:8000').replace(/\/+$/, '');
    const timeoutMs = Number(process.env.RAG_TIMEOUT_MS) || 60000;
    const headers = {
      'Content-Type': 'application/json',
      'x-user-id': userId,
    };
    if (process.env.RAG_API_KEY) {
      headers['x-rag-key'] = process.env.RAG_API_KEY;
    }

    const timeoutSignal = AbortSignal.timeout(timeoutMs);
    const combinedSignal = AbortSignal.any
      ? AbortSignal.any([abortController.signal, timeoutSignal])
      : abortController.signal;

    let upstreamRes;
    try {
      upstreamRes = await fetch(`${baseUrl}/ask/stream`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          question: trimmedMessage,
          band,
          history: cleanHistory,
          conversation_id: conversationId,
        }),
        signal: combinedSignal,
      });
    } catch (networkErr) {
      if (abortController.signal.aborted) {
        return undefined;
      }
      const err = new Error(
        'EcoGuide AI assistant is currently unavailable. Please make sure the RAG service is running.'
      );
      err.statusCode = 503;
      err.cause = networkErr;
      throw err;
    }

    if (!upstreamRes.ok) {
      const data = await upstreamRes.json().catch(() => ({}));
      const status =
        upstreamRes.status >= 400 && upstreamRes.status < 500 ? upstreamRes.status : 502;
      return res
        .status(status)
        .json({ error: data.detail || data.error || 'EcoGuide AI assistant could not answer right now.' });
    }

    res.status(200);
    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    if (typeof res.flushHeaders === 'function') {
      res.flushHeaders();
    }

    if (!upstreamRes.body || typeof upstreamRes.body.getReader !== 'function') {
      const text = await upstreamRes.text();
      res.write(text);
      return res.end();
    }

    const reader = upstreamRes.body.getReader();
    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        if (value && value.byteLength > 0 && !res.writableEnded) {
          res.write(Buffer.from(value));
        }
      }
    } finally {
      reader.releaseLock();
      if (!res.writableEnded) {
        res.end();
      }
    }
    return undefined;
  } catch (error) {
    if (abortController.signal.aborted) {
      return undefined;
    }
    console.error('Error in stream chat controller:', error);
    if (!res.headersSent) {
      const status = error.statusCode || 500;
      return res.status(status).json({ error: error.message || 'Failed to stream response.' });
    }
    if (!res.writableEnded) {
      res.write(`data: ${JSON.stringify({ type: 'error', error: error.message || 'Stream interrupted.' })}\n\n`);
      res.end();
    }
    return undefined;
  } finally {
    req.off('close', handleClose);
  }
};
