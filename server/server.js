/* ==========================================================================
   MANDY Backend — Express Server Entrypoint
   ========================================================================== */

const path = require('path');
const dotenv = require('dotenv');

// Load environment variables from project root .env
dotenv.config({ path: path.resolve(__dirname, '..', '.env') });

const express = require('express');
const cors = require('cors');
const helmet = require('helmet');

const chatRoutes = require('./routes/chatRoutes');
const { notFoundHandler, errorHandler } = require('./middleware/errorHandler');
const geminiService = require('./services/geminiService');
const logger = require('./utils/logger');

const app = express();
const PORT = Number(process.env.PORT) || 5000;
const ROOT_DIR = path.resolve(__dirname, '..');

// Parse allowed origins from CLIENT_ORIGIN (comma-separated)
const allowedOrigins = (process.env.CLIENT_ORIGIN || 'http://localhost:5500,http://127.0.0.1:5500,http://localhost:5000,http://127.0.0.1:5000')
  .split(',')
  .map((origin) => origin.trim())
  .filter(Boolean);

// Security Headers via Helmet (tuned so existing frontend assets/fonts load cleanly)
app.use(
  helmet({
    crossOriginResourcePolicy: { policy: 'cross-origin' },
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'"],
        styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
        fontSrc: ["'self'", 'https://fonts.gstatic.com', 'data:'],
        imgSrc: ["'self'", 'data:', 'blob:', 'https:'],
        connectSrc: ["'self'", ...allowedOrigins]
      }
    }
  })
);

// Strict CORS configuration
app.use(
  cors({
    origin(origin, callback) {
      // Allow same-origin / server-to-server / curl requests without an Origin header
      if (!origin) return callback(null, true);
      if (allowedOrigins.includes(origin)) return callback(null, true);
      // In local development, also allow file:// ("null") origin safely
      if (process.env.NODE_ENV !== 'production' && origin === 'null') {
        return callback(null, true);
      }
      return callback(new Error('CORS_ORIGIN_DENIED'));
    },
    methods: ['GET', 'POST', 'OPTIONS'],
    allowedHeaders: ['Content-Type'],
    credentials: false,
    maxAge: 600
  })
);

// Body parsing with strict size limits to prevent payload abuse
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: false, limit: '1mb' }));

// Lightweight request logging (never logs request bodies or credentials)
app.use((req, res, next) => {
  const started = Date.now();
  res.on('finish', () => {
    if (req.path.startsWith('/api/')) {
      logger.info('HTTP request', {
        method: req.method,
        path: req.path,
        status: res.statusCode,
        durationMs: Date.now() - started
      });
    }
  });
  next();
});

// API Routes
app.use('/api', chatRoutes);

// Explicitly block access to sensitive backend files if someone hits them directly
app.use((req, res, next) => {
  const lower = req.path.toLowerCase();
  if (
    lower.startsWith('/server') ||
    lower.startsWith('/node_modules') ||
    lower.startsWith('/.env') ||
    lower.startsWith('/.git') ||
    lower === '/package.json' ||
    lower === '/package-lock.json'
  ) {
    return res.status(403).send('Forbidden');
  }
  return next();
});

// Serve existing frontend assets cleanly (dotfiles blocked)
app.use(
  express.static(ROOT_DIR, {
    dotfiles: 'deny',
    index: 'index.html'
  })
);

// Centralized 404 and Error Handling
app.use(notFoundHandler);
app.use(errorHandler);

const server = app.listen(PORT, () => {
  logger.info(`MANDY server running at http://localhost:${PORT}`, {
    model: geminiService.getModelName(),
    geminiConfigured: geminiService.isConfigured(),
    env: process.env.NODE_ENV || 'development'
  });

  if (!geminiService.isConfigured()) {
    logger.warn('GEMINI_API_KEY is not configured in .env — chat requests will return 503 until you add a valid key.');
  }
});

// Graceful shutdown
function shutdown(signal) {
  logger.info(`Received ${signal}, shutting down gracefully...`);
  server.close(() => {
    logger.info('HTTP server closed.');
    process.exit(0);
  });
  setTimeout(() => process.exit(1), 8000).unref();
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));

module.exports = app;

