/* ==========================================================================
   MANDY Backend — Rate Limiting Middleware
   Protects Gemini API quota from abuse and accidental duplicate floods.
   ========================================================================== */

const rateLimit = require('express-rate-limit');

const windowMs = Number(process.env.RATE_LIMIT_WINDOW_MS) || 60 * 1000;
const maxRequests = Number(process.env.RATE_LIMIT_MAX_REQUESTS) || 30;

const chatRateLimiter = rateLimit({
  windowMs,
  max: maxRequests,
  standardHeaders: true,
  legacyHeaders: false,
  handler: (_req, res) => {
    res.status(429).json({
      success: false,
      error: {
        code: 'RATE_LIMITED',
        message: 'Too many requests in a short time. Please wait a moment and try again.'
      }
    });
  }
});

const healthRateLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 120,
  standardHeaders: true,
  legacyHeaders: false
});

module.exports = {
  chatRateLimiter,
  healthRateLimiter
};

