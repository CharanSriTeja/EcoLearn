// web-garage-server/routes/conversationRoutes.js

const express = require('express');
const router = express.Router();
const auth = require('../middleware/authMiddleware');
const {
  listConversations,
  createConversation,
  getConversationMessages,
  deleteConversation,
} = require('../controllers/conversationController');

router.get('/', auth, listConversations);
router.post('/', auth, createConversation);
router.get('/:conversationId/messages', auth, getConversationMessages);
router.delete('/:conversationId', auth, deleteConversation);

module.exports = router;
