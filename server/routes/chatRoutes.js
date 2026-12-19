/* ==========================================================================
   MANDY Backend — Chat API Routes
   ========================================================================== */

const express = require('express');
const chatController = require('../controllers/chatController');
const { chatRateLimiter, healthRateLimiter } = require('../middleware/rateLimiter');
const {
  validateChatRequest,
  validateRegenerateRequest,
  validateResetRequest
} = require('../middleware/validateRequest');

const router = express.Router();

// GET /api/health — Check backend status (add ?check=gemini for live connectivity check)
router.get('/health', healthRateLimiter, chatController.getHealth);

// POST /api/chat — Send a message and receive a Gemini response
router.post('/chat', chatRateLimiter, validateChatRequest, chatController.sendMessage);

// POST /api/chat/regenerate — Regenerate the previous AI response
router.post(
  '/chat/regenerate',
  chatRateLimiter,
  validateRegenerateRequest,
  chatController.regenerateResponse
);

// POST /api/chat/reset — Clear history for a conversation
router.post('/chat/reset', chatRateLimiter, validateResetRequest, chatController.resetConversation);

module.exports = router;

