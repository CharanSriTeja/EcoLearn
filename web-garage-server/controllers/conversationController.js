// web-garage-server/controllers/conversationController.js

const { ragRequest } = require('../utils/ragClient');

function requireUserId(req) {
  const userId = req.user && req.user.id ? String(req.user.id).trim() : '';
  if (!userId) {
    const err = new Error('Authentication required.');
    err.statusCode = 401;
    throw err;
  }
  return userId;
}

function sendError(res, error, fallbackMessage) {
  console.error('Error in conversation controller:', error);
  const status = error.statusCode || 500;
  return res.status(status).json({ error: error.message || fallbackMessage });
}

exports.listConversations = async (req, res) => {
  try {
    const userId = requireUserId(req);
    const data = await ragRequest('/api/conversations', { method: 'GET', userId });
    return res.json(data);
  } catch (error) {
    return sendError(res, error, 'Failed to fetch conversations.');
  }
};

exports.createConversation = async (req, res) => {
  try {
    const userId = requireUserId(req);
    const title = typeof req.body?.title === 'string' ? req.body.title.trim() : undefined;
    const data = await ragRequest('/api/conversations', {
      method: 'POST',
      userId,
      body: title ? { title } : {},
    });
    return res.status(201).json(data);
  } catch (error) {
    return sendError(res, error, 'Failed to create conversation.');
  }
};

exports.getConversationMessages = async (req, res) => {
  try {
    const userId = requireUserId(req);
    const conversationId = encodeURIComponent(req.params.conversationId || '');
    const data = await ragRequest(`/api/conversations/${conversationId}/messages`, {
      method: 'GET',
      userId,
    });
    return res.json(data);
  } catch (error) {
    return sendError(res, error, 'Failed to load conversation messages.');
  }
};

exports.deleteConversation = async (req, res) => {
  try {
    const userId = requireUserId(req);
    const conversationId = encodeURIComponent(req.params.conversationId || '');
    const data = await ragRequest(`/api/conversations/${conversationId}`, {
      method: 'DELETE',
      userId,
    });
    return res.json(data);
  } catch (error) {
    return sendError(res, error, 'Failed to delete conversation.');
  }
};
