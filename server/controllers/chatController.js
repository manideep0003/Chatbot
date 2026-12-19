/* ==========================================================================
   MANDY Backend — Chat Controller
   Coordinates validation outputs, conversation store, and Gemini service.
   ========================================================================== */

const conversationStore = require('../services/conversationStore');
const geminiService = require('../services/geminiService');
const { AppError } = require('../middleware/errorHandler');
const logger = require('../utils/logger');

async function getHealth(req, res, next) {
  try {
    const deepCheck = req.query.check === 'gemini';
    const base = {
      success: true,
      status: 'ok',
      service: 'MANDY Backend',
      model: geminiService.getModelName(),
      geminiConfigured: geminiService.isConfigured(),
      uptimeSeconds: Math.floor(process.uptime()),
      timestamp: new Date().toISOString(),
      ...conversationStore.getStats()
    };

    if (deepCheck) {
      base.gemini = await geminiService.checkConnectivity();
    }

    return res.status(200).json(base);
  } catch (err) {
    return next(err);
  }
}

async function sendMessage(req, res, next) {
  try {
    const { conversationId, message, attachments, history, options } = req.validated;
    const conv = conversationStore.getOrCreate(conversationId);

    // If the server restarted or a frontend conversation already has prior messages,
    // hydrate the conversation store seamlessly so context is never lost.
    if (conv.messages.length === 0 && Array.isArray(history) && history.length > 0) {
      conversationStore.replaceMessages(conv.id, history);
    }

    // Append user turn
    conversationStore.appendMessage(conv.id, {
      role: 'user',
      content: message,
      attachments
    });

    const startTime = Date.now();
    let result;
    try {
      result = await geminiService.generateReply({
        messages: conv.messages,
        systemInstruction: options.systemInstruction,
        temperature: options.temperature
      });
    } catch (err) {
      // Roll back the failed user turn so retrying doesn't duplicate context
      conv.messages.pop();
      throw err;
    }

    // Save assistant reply in conversation history
    conversationStore.appendMessage(conv.id, {
      role: 'model',
      content: result.reply
    });

    logger.info('Chat response generated', {
      conversationId: conv.id,
      model: result.model,
      durationMs: Date.now() - startTime,
      messageCount: conv.messages.length
    });

    return res.status(200).json({
      success: true,
      conversationId: conv.id,
      reply: result.reply,
      model: result.model,
      messageCount: conv.messages.length
    });
  } catch (err) {
    return next(err);
  }
}

async function regenerateResponse(req, res, next) {
  try {
    const { conversationId, history, options } = req.validated;
    let conv = conversationStore.get(conversationId);

    // Support regenerating even after server restart if frontend sends history
    if ((!conv || conv.messages.length === 0) && Array.isArray(history) && history.length > 0) {
      conv = conversationStore.replaceMessages(conversationId, history);
    }

    if (!conv || conv.messages.length === 0) {
      throw new AppError(
        'No previous conversation found to regenerate. Send a message first.',
        404,
        'CONVERSATION_EMPTY'
      );
    }

    // If history is explicitly passed from frontend (e.g. after editing a message), sync it
    if (Array.isArray(history) && history.length > 0) {
      conv = conversationStore.replaceMessages(conversationId, history);
    }

    // Drop the trailing AI reply so we regenerate from the last user turn
    conversationStore.removeLastModelMessage(conv.id);

    const hasUserMessage = conv.messages.some((m) => m.role === 'user');
    if (!hasUserMessage) {
      throw new AppError('No user message found to regenerate a response for.', 400, 'NO_USER_MESSAGE');
    }

    const startTime = Date.now();
    const result = await geminiService.generateReply({
      messages: conv.messages,
      systemInstruction: options.systemInstruction,
      temperature: options.temperature
    });

    conversationStore.appendMessage(conv.id, {
      role: 'model',
      content: result.reply
    });

    logger.info('Chat response regenerated', {
      conversationId: conv.id,
      model: result.model,
      durationMs: Date.now() - startTime
    });

    return res.status(200).json({
      success: true,
      conversationId: conv.id,
      reply: result.reply,
      model: result.model,
      messageCount: conv.messages.length
    });
  } catch (err) {
    return next(err);
  }
}

async function resetConversation(req, res, next) {
  try {
    const { conversationId } = req.validated;
    const existed = conversationStore.reset(conversationId);

    logger.info('Conversation reset', { conversationId, existed });

    return res.status(200).json({
      success: true,
      conversationId,
      reset: true,
      message: existed ? 'Conversation history cleared.' : 'Conversation is already empty.'
    });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  getHealth,
  sendMessage,
  regenerateResponse,
  resetConversation
};

