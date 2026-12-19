/* ==========================================================================
   MANDY Backend — Centralized Error Handling
   Never leaks internal stack traces, secrets, or API keys to clients.
   ========================================================================== */

const logger = require('../utils/logger');

class AppError extends Error {
  constructor(message, statusCode = 500, code = 'INTERNAL_ERROR') {
    super(message);
    this.name = 'AppError';
    this.statusCode = statusCode;
    this.code = code;
    this.isOperational = true;
  }
}

function notFoundHandler(req, res, next) {
  if (req.path.startsWith('/api/')) {
    return next(new AppError(`Endpoint not found: ${req.method} ${req.path}`, 404, 'NOT_FOUND'));
  }
  return res.status(404).send('Not found');
}

// eslint-disable-next-line no-unused-vars
function errorHandler(err, req, res, _next) {
  // Handle malformed JSON request bodies cleanly
  if (err && err.type === 'entity.parse.failed') {
    return res.status(400).json({
      success: false,
      error: {
        code: 'INVALID_JSON',
        message: 'Invalid JSON payload. Please check your request body.'
      }
    });
  }

  // Handle oversized request bodies
  if (err && err.type === 'entity.too.large') {
    return res.status(413).json({
      success: false,
      error: {
        code: 'PAYLOAD_TOO_LARGE',
        message: 'Request payload is too large. Please shorten your message or use smaller attachments.'
      }
    });
  }

  // Handle CORS rejection
  if (err && err.message === 'CORS_ORIGIN_DENIED') {
    return res.status(403).json({
      success: false,
      error: {
        code: 'CORS_DENIED',
        message: 'This origin is not allowed to access the MANDY API.'
      }
    });
  }

  const statusCode = err && Number.isInteger(err.statusCode) ? err.statusCode : 500;
  const code = (err && err.code) || (statusCode >= 500 ? 'INTERNAL_ERROR' : 'REQUEST_ERROR');

  // Log server-side error safely (secrets are redacted automatically)
  logger.error('Request failed', {
    method: req.method,
    path: req.originalUrl,
    statusCode,
    code,
    error: err ? err.message : 'Unknown error'
  });

  // Expose friendly message only for operational errors; sanitize unexpected 500s
  const safeMessage =
    err && err.isOperational
      ? logger.redactString(err.message)
      : 'An unexpected server error occurred. Please try again.';

  return res.status(statusCode).json({
    success: false,
    error: {
      code,
      message: safeMessage
    }
  });
}

module.exports = {
  AppError,
  notFoundHandler,
  errorHandler
};

