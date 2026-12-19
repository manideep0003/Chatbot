/* ==========================================================================
   MANDY — Cloudflare Worker Configuration
   All Gemini requests are proxied securely through your Cloudflare Worker.
   No Gemini API key is ever stored or exposed in the frontend.
   ========================================================================== */

window.MANDY_CONFIG = {
  WORKER_URL: 'https://nexaai.vu-cse-241fa04643.workers.dev/',
  DEFAULT_MODEL: 'gemini-3.5-flash-lite'
};
