/* ==========================================================================
   MANDY — Optional Local Config Template
   Copy to `env.js` only if you want to override WORKER_URL locally.
   Never put API keys in frontend files — store them in Cloudflare secrets.
   ========================================================================== */

window.MANDY_CONFIG = Object.assign({}, window.MANDY_CONFIG, {
  WORKER_URL: 'https://nexaai.vu-cse-241fa04643.workers.dev/'
});
