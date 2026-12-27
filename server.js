
// ======================================================
// SMARTVENT AI - PRODUCTION READY BACKEND
// Node.js + Express + MongoDB Atlas + Render
// ======================================================

// ======================================================
// DNS CONFIGURATION - MONGODB ATLAS
// ======================================================

const dns = require('dns');

dns.setServers(['8.8.8.8', '8.8.4.4']);

console.log('DNS servers configured:', dns.getServers());

// ======================================================
// ENVIRONMENT CONFIGURATION
// ======================================================

require('dotenv').config();

const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');
const rateLimit = require('express-rate-limit');

const app = express();

// ======================================================
// CONFIGURATION
// ======================================================

const PORT = process.env.PORT || 5000;
const NODE_ENV = process.env.NODE_ENV || 'development';
const IS_PRODUCTION = NODE_ENV === 'production';

// ======================================================
// ENVIRONMENT VARIABLES VALIDATION
// ======================================================

const requiredEnv = ['JWT_SECRET', 'MONGO_URI'];

const missingEnv = requiredEnv.filter(
  key => !process.env[key] || !process.env[key].trim()
);

if (missingEnv.length > 0) {
  console.error('Missing environment variables:', missingEnv.join(', '));
  process.exit(1);
}

console.log('Environment variables validated');

// ======================================================
// TRUST PROXY - RENDER
// ======================================================

if (IS_PRODUCTION) {
  app.set('trust proxy', 1);
}

// ======================================================
// SECURITY MIDDLEWARE
// ======================================================

app.disable('x-powered-by');

app.use(
  helmet({
    crossOriginResourcePolicy: false,
  })
);

// ======================================================
// CORS CONFIGURATION
// ======================================================

const allowedOrigins = [
  'http://localhost:3000',
  'http://127.0.0.1:3000',
  'http://localhost:3001',
  'http://127.0.0.1:3001',
  'http://localhost:5173',
  'http://127.0.0.1:5173',

  // Python frontend server
  'http://localhost:8000',
  'http://127.0.0.1:8000',

  ...(process.env.FRONTEND_URL || '')
    .split(',')
    .map(url => url.trim().replace(/\/+$/, ''))
    .filter(Boolean),
];

app.use(
  cors({
    origin: (origin, callback) => {
      if (!origin) {
        return callback(null, true);
      }

      const normalizedOrigin = origin.replace(/\/+$/, '');

      if (allowedOrigins.includes(normalizedOrigin)) {
        return callback(null, true);
      }

      console.warn('CORS blocked origin:', origin);
      return callback(new Error('Not allowed by CORS'));
    },

    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization'],
    credentials: true,
    optionsSuccessStatus: 204,
  })
);

// ======================================================
// BODY PARSERS
// ======================================================

app.use(express.json({ limit: '10mb' }));

app.use(
  express.urlencoded({
    extended: true,
    limit: '10mb',
  })
);

// ======================================================
// HTTP LOGGING
// ======================================================

app.use(morgan(IS_PRODUCTION ? 'combined' : 'dev'));

// ======================================================
// RATE LIMITING
// ======================================================

const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 200,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: {
    success: false,
    message: 'Too many requests. Please try again later.',
  },
});

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 20,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: {
    success: false,
    message: 'Too many login attempts. Please try again later.',
  },
});

// ======================================================
// ROUTES IMPORT
// ======================================================

const authRoutes = require('./routes/auth');
const dashboardRoutes = require('./routes/dashboard');
const chatbotRoutes = require('./routes/chatbot');

// ======================================================
// ROOT ROUTE
// ======================================================

app.get('/', (req, res) => {
  res.status(200).json({
    success: true,
    message: 'SmartVent AI Backend Running',
    environment: NODE_ENV,
  });
});

// ======================================================
// HEALTH CHECK
// ======================================================

app.get('/api/health', (req, res) => {
  const dbConnected = mongoose.connection.readyState === 1;

  res.status(dbConnected ? 200 : 503).json({
    success: dbConnected,
    backend: 'Running',
    database: dbConnected ? 'Connected' : 'Disconnected',
    timestamp: new Date().toISOString(),
  });
});

// ======================================================
// API ROUTES
// ======================================================

app.use('/api/', apiLimiter);
app.use('/api/auth', authLimiter, authRoutes);
app.use('/api/dashboard', dashboardRoutes);
app.use('/api/chatbot', chatbotRoutes);

// ======================================================
// 404 HANDLER
// ======================================================

app.use((req, res) => {
  res.status(404).json({
    success: false,
    message: 'Route Not Found',
  });
});

// ======================================================
// GLOBAL ERROR HANDLER
// ======================================================

app.use((err, req, res, next) => {
  console.error('Server Error:', err.message);

  if (err.message === 'Not allowed by CORS') {
    return res.status(403).json({
      success: false,
      message: 'CORS blocked this request',
    });
  }

  if (res.headersSent) {
    return next(err);
  }

  res.status(err.status || 500).json({
    success: false,
    message: IS_PRODUCTION
      ? 'Internal Server Error'
      : err.message,
  });
});

// ======================================================
// DATABASE CONNECTION & SERVER START
// ======================================================

let server;
let isShuttingDown = false;

async function startServer() {
  try {
    console.log('Connecting to MongoDB Atlas...');

    await mongoose.connect(process.env.MONGO_URI, {
      serverSelectionTimeoutMS: 15000,
      connectTimeoutMS: 15000,
    });

    console.log('MongoDB Atlas connected successfully');
    console.log('Database:', mongoose.connection.name);

    mongoose.connection.on('disconnected', () => {
      console.warn('MongoDB disconnected');
    });

    mongoose.connection.on('reconnected', () => {
      console.log('MongoDB reconnected');
    });

    mongoose.connection.on('error', error => {
      console.error('MongoDB error:', error.message);
    });

    server = app.listen(PORT, '0.0.0.0', () => {
      console.log(`SmartVent backend running on port ${PORT}`);
      console.log(`Environment: ${NODE_ENV}`);
      console.log('Health: /api/health');
    });

  } catch (error) {
    console.error('MongoDB connection failed:', error.message);
    console.error('Error code:', error.code || 'Unknown');
    process.exit(1);
  }
}

// ======================================================
// GRACEFUL SHUTDOWN
// ======================================================

async function shutdown(signal) {
  if (isShuttingDown) return;

  isShuttingDown = true;
  console.log(`${signal} received. Shutting down...`);

  if (server) {
    server.close(async () => {
      try {
        await mongoose.disconnect();
        console.log('MongoDB disconnected successfully');
        process.exit(0);
      } catch (error) {
        console.error('Shutdown error:', error.message);
        process.exit(1);
      }
    });
  } else {
    await mongoose.disconnect();
    process.exit(0);
  }

  setTimeout(() => {
    console.error('Forced shutdown');
    process.exit(1);
  }, 10000).unref();
}

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));

// ======================================================
// START APPLICATION
// ======================================================

startServer();
