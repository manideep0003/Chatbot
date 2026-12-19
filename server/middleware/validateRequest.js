/* ==========================================================================
   MANDY Backend — Request Validation Middleware
   Validates conversation IDs, messages, attachments, and model options.
   ========================================================================== */

const { AppError } = require('./errorHandler');

const MAX_MESSAGE_LENGTH = Number(process.env.MAX_MESSAGE_LENGTH) || 16000;
const MAX_SYSTEM_INSTRUCTION_LENGTH = 4000;
const MAX_ATTACHMENTS = 5;
const MAX_IMAGE_BASE64_LENGTH = 8 * 1024 * 1024; // ~6 MB decoded image
const MAX_TEXT_ATTACHMENT_LENGTH = 60000;
const MAX_HISTORY_SYNC_ITEMS = Number(process.env.MAX_HISTORY_MESSAGES) || 40;

const CONVERSATION_ID_REGEX = /^[a-zA-Z0-9_-]{3,80}$/;
const ALLOWED_IMAGE_MIMES = new Set([
  'image/png',
  'image/jpeg',
  'image/jpg',
  'image/webp',
  'image/gif',
  'image/heic',
  'image/heif'
]);

function validateConversationId(rawId, required = false) {
  if (rawId === undefined || rawId === null || rawId === '') {
    if (required) {
      throw new AppError('A valid conversationId is required.', 400, 'INVALID_CONVERSATION_ID');
    }
    return null;
  }
  if (typeof rawId !== 'string' || !CONVERSATION_ID_REGEX.test(rawId.trim())) {
    throw new AppError(
      'Invalid conversationId format. Use 3–80 alphanumeric, dash, or underscore characters.',
      400,
      'INVALID_CONVERSATION_ID'
    );
  }
  return rawId.trim();
}

function sanitizeAttachments(rawAttachments) {
  if (rawAttachments === undefined || rawAttachments === null) return [];
  if (!Array.isArray(rawAttachments)) {
    throw new AppError('attachments must be an array.', 400, 'INVALID_ATTACHMENTS');
  }
  if (rawAttachments.length > MAX_ATTACHMENTS) {
    throw new AppError(`You can attach up to ${MAX_ATTACHMENTS} files per message.`, 400, 'TOO_MANY_ATTACHMENTS');
  }

  return rawAttachments.map((att, index) => {
    if (!att || typeof att !== 'object') {
      throw new AppError(`Attachment #${index + 1} is invalid.`, 400, 'INVALID_ATTACHMENT');
    }
    const name = typeof att.name === 'string' ? att.name.slice(0, 120) : `attachment_${index + 1}`;

    if (att.kind === 'image') {
      const mimeType = typeof att.mimeType === 'string' ? att.mimeType.toLowerCase() : '';
      if (!ALLOWED_IMAGE_MIMES.has(mimeType)) {
        throw new AppError(`Unsupported image type for "${name}".`, 400, 'UNSUPPORTED_IMAGE_TYPE');
      }
      if (typeof att.base64 !== 'string' || !att.base64.trim()) {
        throw new AppError(`Image "${name}" is missing data.`, 400, 'INVALID_IMAGE_DATA');
      }
      if (att.base64.length > MAX_IMAGE_BASE64_LENGTH) {
        throw new AppError(`Image "${name}" exceeds the maximum allowed size.`, 413, 'ATTACHMENT_TOO_LARGE');
      }
      return { kind: 'image', name, mimeType, base64: att.base64 };
    }

    if (att.kind === 'text') {
      if (typeof att.textContent !== 'string') {
        throw new AppError(`Text attachment "${name}" is invalid.`, 400, 'INVALID_TEXT_ATTACHMENT');
      }
      return {
        kind: 'text',
        name,
        mimeType: typeof att.mimeType === 'string' ? att.mimeType.slice(0, 80) : 'text/plain',
        textContent: att.textContent.slice(0, MAX_TEXT_ATTACHMENT_LENGTH)
      };
    }

    throw new AppError(`Unsupported attachment kind for "${name}".`, 400, 'INVALID_ATTACHMENT_KIND');
  });
}

function sanitizeOptionalOptions(body) {
  const options = {};

  if (body.systemInstruction !== undefined && body.systemInstruction !== null) {
    if (typeof body.systemInstruction !== 'string') {
      throw new AppError('systemInstruction must be a string.', 400, 'INVALID_SYSTEM_INSTRUCTION');
    }
    options.systemInstruction = body.systemInstruction.trim().slice(0, MAX_SYSTEM_INSTRUCTION_LENGTH);
  }

  if (body.temperature !== undefined && body.temperature !== null) {
    const temp = Number(body.temperature);
    if (Number.isNaN(temp) || temp < 0 || temp > 2) {
      throw new AppError('temperature must be a number between 0 and 2.', 400, 'INVALID_TEMPERATURE');
    }
    options.temperature = temp;
  }

  return options;
}

function sanitizeHistorySync(rawHistory) {
  if (!Array.isArray(rawHistory)) return null;
  const cleaned = [];
  for (const item of rawHistory.slice(-MAX_HISTORY_SYNC_ITEMS)) {
    if (!item || typeof item !== 'object') continue;
    const role = item.role === 'assistant' || item.role === 'model' ? 'model' : 'user';
    const content = typeof item.content === 'string' ? item.content.slice(0, MAX_MESSAGE_LENGTH) : '';
    const attachments = role === 'user' && Array.isArray(item.attachments)
      ? item.attachments
          .filter((a) => a && (a.kind === 'text' || (a.kind === 'image' && a.base64 && a.mimeType)))
          .slice(0, MAX_ATTACHMENTS)
      : [];

    if (content.trim() || attachments.length > 0) {
      cleaned.push({ role, content, attachments });
    }
  }
  return cleaned;
}

function validateChatRequest(req, _res, next) {
  try {
    const body = req.body || {};
    const conversationId = validateConversationId(body.conversationId, false);
    const rawMessage = body.message;

    if (rawMessage !== undefined && rawMessage !== null && typeof rawMessage !== 'string') {
      throw new AppError('message must be a string.', 400, 'INVALID_MESSAGE');
    }

    const message = typeof rawMessage === 'string' ? rawMessage.trim() : '';
    const attachments = sanitizeAttachments(body.attachments);

    if (!message && attachments.length === 0) {
      throw new AppError('Please enter a message before sending.', 400, 'EMPTY_MESSAGE');
    }

    if (message.length > MAX_MESSAGE_LENGTH) {
      throw new AppError(
        `Message is too long (${message.length} characters). Maximum allowed is ${MAX_MESSAGE_LENGTH} characters.`,
        400,
        'MESSAGE_TOO_LONG'
      );
    }

    req.validated = {
      conversationId,
      message,
      attachments,
      history: sanitizeHistorySync(body.history),
      options: sanitizeOptionalOptions(body)
    };

    return next();
  } catch (err) {
    return next(err);
  }
}

function validateRegenerateRequest(req, _res, next) {
  try {
    const body = req.body || {};
    const conversationId = validateConversationId(body.conversationId, true);

    req.validated = {
      conversationId,
      history: sanitizeHistorySync(body.history),
      options: sanitizeOptionalOptions(body)
    };

    return next();
  } catch (err) {
    return next(err);
  }
}

function validateResetRequest(req, _res, next) {
  try {
    const body = req.body || {};
    const conversationId = validateConversationId(body.conversationId, true);
    req.validated = { conversationId };
    return next();
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  validateChatRequest,
  validateRegenerateRequest,
  validateResetRequest
};

