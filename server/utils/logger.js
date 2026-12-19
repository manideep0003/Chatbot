/* ==========================================================================
   MANDY Backend — Safe Structured Logger
   Automatically redacts API keys and sensitive secrets before printing.
   ========================================================================== */

const SENSITIVE_KEY_PATTERN = /(api[_-]?key|authorization|cookie|token|secret|password)/i;
const GOOGLE_KEY_PATTERN = /AIza[0-9A-Za-z\-_]{20,}/g;

function redactString(value) {
  if (typeof value !== 'string') return value;
  return value.replace(GOOGLE_KEY_PATTERN, '[REDACTED_API_KEY]');
}

function sanitizeMeta(meta, seen = new WeakSet()) {
  if (meta === null || meta === undefined) return meta;
  if (typeof meta === 'string') return redactString(meta);
  if (typeof meta !== 'object') return meta;
  if (meta instanceof Error) {
    return {
      name: meta.name,
      message: redactString(meta.message),
      status: meta.status || meta.statusCode || undefined
    };
  }
  if (seen.has(meta)) return '[Circular]';
  seen.add(meta);

  if (Array.isArray(meta)) {
    return meta.map((item) => sanitizeMeta(item, seen));
  }

  const out = {};
  for (const [key, val] of Object.entries(meta)) {
    if (SENSITIVE_KEY_PATTERN.test(key)) {
      out[key] = '[REDACTED]';
    } else {
      out[key] = sanitizeMeta(val, seen);
    }
  }
  return out;
}

function log(level, message, meta) {
  const timestamp = new Date().toISOString();
  const safeMsg = redactString(String(message));
  const payload = meta !== undefined ? ` ${JSON.stringify(sanitizeMeta(meta))}` : '';
  const line = `[${timestamp}] [${level.toUpperCase()}] ${safeMsg}${payload}`;

  if (level === 'error') {
    console.error(line);
  } else if (level === 'warn') {
    console.warn(line);
  } else {
    console.log(line);
  }
}

module.exports = {
  info: (message, meta) => log('info', message, meta),
  warn: (message, meta) => log('warn', message, meta),
  error: (message, meta) => log('error', message, meta),
  debug: (message, meta) => {
    if (process.env.NODE_ENV !== 'production') {
      log('debug', message, meta);
    }
  },
  redactString
};

