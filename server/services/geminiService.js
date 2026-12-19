/* ==========================================================================
   MANDY Backend — Google Gemini Service (@google/genai SDK)
   Handles context assembly, system instructions, timeouts, and retry logic.
   ========================================================================== */

const { GoogleGenAI } = require('@google/genai');
const { AppError } = require('../middleware/errorHandler');
const logger = require('../utils/logger');

const DEFAULT_MODEL = 'gemini-3.5-flash-lite';
const DEFAULT_SYSTEM_INSTRUCTION =
  'You are MANDY, a thoughtful, precise, and capable AI assistant powered by Google Gemini. ' +
  'Respond clearly with clean Markdown formatting (headings, lists, tables, and fenced code blocks with language tags when helpful). ' +
  'Maintain full awareness of the ongoing conversation and give practical, accurate answers.';

const RETRYABLE_STATUS_CODES = new Set([429, 500, 502, 503, 504]);

let cachedClient = null;
let cachedApiKey = null;

function getApiKey() {
  return (process.env.GEMINI_API_KEY || '').trim();
}

function getModelName() {
  return (process.env.GEMINI_MODEL || DEFAULT_MODEL).trim() || DEFAULT_MODEL;
}

function isConfigured() {
  const key = getApiKey();
  return Boolean(key && key !== 'your_api_key');
}

function getClient() {
  const apiKey = getApiKey();
  if (!isConfigured()) {
    throw new AppError(
      'Gemini API key is not configured on the server. Add GEMINI_API_KEY to your .env file and restart the server.',
      503,
      'API_KEY_MISSING'
    );
  }

  if (!cachedClient || cachedApiKey !== apiKey) {
    cachedClient = new GoogleGenAI({ apiKey });
    cachedApiKey = apiKey;
  }
  return cachedClient;
}

/**
 * Converts stored conversation messages into the Gemini `contents` format.
 */
function buildContents(messages) {
  const contents = [];

  for (const msg of messages || []) {
    const role = msg.role === 'model' || msg.role === 'assistant' ? 'model' : 'user';
    const parts = [];

    if (role === 'user' && Array.isArray(msg.attachments)) {
      for (const att of msg.attachments) {
        if (att.kind === 'image' && att.base64 && att.mimeType) {
          parts.push({
            inlineData: {
              mimeType: att.mimeType,
              data: att.base64
            }
          });
        } else if (att.kind === 'text' && typeof att.textContent === 'string') {
          parts.push({
            text: `\n\n--- Attached file: ${att.name} ---\n${att.textContent}\n--- End of ${att.name} ---\n`
          });
        }
      }
    }

    if (typeof msg.content === 'string' && msg.content.trim()) {
      parts.push({ text: msg.content });
    }

    if (parts.length > 0) {
      contents.push({ role, parts });
    }
  }

  return contents;
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function withTimeout(promise, timeoutMs) {
  let timer;
  const timeoutPromise = new Promise((_, reject) => {
    timer = setTimeout(() => {
      const err = new Error('REQUEST_TIMEOUT');
      err.code = 'ETIMEDOUT';
      reject(err);
    }, timeoutMs);
  });

  return Promise.race([promise, timeoutPromise]).finally(() => clearTimeout(timer));
}

function getHttpStatus(err) {
  if (!err) return null;
  if (typeof err.status === 'number') return err.status;
  if (typeof err.statusCode === 'number') return err.statusCode;
  const msg = String(err.message || '');
  const match = msg.match(/\b(400|401|403|404|429|500|502|503|504)\b/);
  return match ? Number(match[1]) : null;
}

function isTransientError(err) {
  if (!err) return false;
  if (err.code === 'ETIMEDOUT' || err.code === 'ECONNRESET' || err.code === 'ENOTFOUND' || err.code === 'EAI_AGAIN') {
    return true;
  }
  const status = getHttpStatus(err);
  if (status && RETRYABLE_STATUS_CODES.has(status)) return true;
  const lower = String(err.message || '').toLowerCase();
  return lower.includes('timeout') || lower.includes('temporarily unavailable') || lower.includes('overloaded');
}

function mapGeminiError(err) {
  if (err instanceof AppError) return err;

  const status = getHttpStatus(err);
  if (err && err.code === 'ETIMEDOUT') {
    return new AppError(
      'The AI took too long to respond. Please try again with a shorter prompt.',
      504,
      'GEMINI_TIMEOUT'
    );
  }
  if (status === 400) {
    return new AppError(
      'Gemini could not process this request. Please check your message or model configuration.',
      400,
      'GEMINI_BAD_REQUEST'
    );
  }
  if (status === 401 || status === 403) {
    return new AppError(
      'Gemini API authentication failed. Please verify the server API key.',
      502,
      'GEMINI_AUTH_ERROR'
    );
  }
  if (status === 404) {
    return new AppError(
      'The configured Gemini model was not found. Please check GEMINI_MODEL in your .env file.',
      502,
      'GEMINI_MODEL_NOT_FOUND'
    );
  }
  if (status === 429) {
    return new AppError(
      'Gemini API rate limit reached. Please wait a few seconds and try again.',
      429,
      'GEMINI_RATE_LIMIT'
    );
  }
  return new AppError(
    'Unable to generate a response from Gemini right now. Please try again shortly.',
    502,
    'GEMINI_UPSTREAM_ERROR'
  );
}

/**
 * Generates a response from Google Gemini with timeout and exponential backoff retries.
 */
async function generateReply({ messages, systemInstruction, temperature }) {
  const client = getClient();
  const model = getModelName();
  const timeoutMs = Number(process.env.GEMINI_TIMEOUT_MS) || 45000;
  const maxRetries = Math.max(0, Number(process.env.GEMINI_MAX_RETRIES) || 2);

  const contents = buildContents(messages);
  if (contents.length === 0) {
    throw new AppError('No message content provided to send to Gemini.', 400, 'EMPTY_MESSAGE');
  }

  const config = {
    systemInstruction: systemInstruction || DEFAULT_SYSTEM_INSTRUCTION,
    temperature: typeof temperature === 'number' ? temperature : 0.7
  };

  let lastError;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      const response = await withTimeout(
        client.models.generateContent({
          model,
          contents,
          config
        }),
        timeoutMs
      );

      const text = typeof response.text === 'string' ? response.text.trim() : '';
      if (!text) {
        throw new AppError(
          'Gemini returned an empty response. Try rephrasing your question.',
          502,
          'GEMINI_EMPTY_RESPONSE'
        );
      }

      return {
        reply: text,
        model
      };
    } catch (err) {
      lastError = err;
      const shouldRetry = attempt < maxRetries && isTransientError(err);

      logger.warn('Gemini request attempt failed', {
        attempt: attempt + 1,
        maxAttempts: maxRetries + 1,
        model,
        retrying: shouldRetry,
        reason: err ? err.message : 'Unknown error'
      });

      if (!shouldRetry) {
        break;
      }

      const backoffMs = 600 * Math.pow(2, attempt) + Math.floor(Math.random() * 250);
      await sleep(backoffMs);
    }
  }

  throw mapGeminiError(lastError);
}

/**
 * Lightweight connectivity check (never sends sensitive key details).
 */
async function checkConnectivity() {
  if (!isConfigured()) {
    return {
      configured: false,
      model: getModelName(),
      reachable: false,
      message: 'GEMINI_API_KEY is not set in server .env'
    };
  }

  try {
    const { reply, model } = await generateReply({
      messages: [{ role: 'user', content: 'Reply with exactly: OK' }],
      temperature: 0
    });
    return {
      configured: true,
      model,
      reachable: Boolean(reply),
      message: `Connected to ${model}`
    };
  } catch (err) {
    return {
      configured: true,
      model: getModelName(),
      reachable: false,
      message: err.message || 'Unable to reach Gemini API'
    };
  }
}

module.exports = {
  DEFAULT_MODEL,
  getModelName,
  isConfigured,
  generateReply,
  checkConnectivity
};

