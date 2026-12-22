require('dotenv').config();
const mongoose = require('mongoose');
const { validateEnv } = require('./config/env');

// Validate all required env vars before loading routes or starting server
validateEnv();

const app = require('./app');

const PORT = Number(process.env.PORT) || 5000;
const HOST = '0.0.0.0';
const SHUTDOWN_TIMEOUT_MS = 10_000;
const isProd = process.env.NODE_ENV === 'production';

let server = null;
let isShuttingDown = false;

mongoose.connection.on('connected', () => {
  console.log('[MongoDB] Connected');
});

mongoose.connection.on('reconnected', () => {
  console.log('[MongoDB] Reconnected');
});

mongoose.connection.on('disconnected', () => {
  if (!isShuttingDown) {
    console.warn('[MongoDB] Disconnected');
  }
});

mongoose.connection.on('error', (err) => {
  console.error('[MongoDB] Connection error:', err.message);
});

async function shutdown(signal, exitCode = 0) {
  if (isShuttingDown) return;
  isShuttingDown = true;
  console.log(`[Server] Received ${signal}. Starting graceful shutdown...`);

  const forceExitTimer = setTimeout(() => {
    console.error('[Server] Graceful shutdown timed out. Forcing exit.');
    process.exit(1);
  }, SHUTDOWN_TIMEOUT_MS);
  forceExitTimer.unref();

  try {
    if (server) {
      await new Promise((resolve) => {
        server.close(() => {
          console.log('[Server] HTTP server closed.');
          resolve();
        });
      });
    }

    if (mongoose.connection.readyState !== 0) {
      await mongoose.connection.close(false);
      console.log('[MongoDB] Connection closed.');
    }

    clearTimeout(forceExitTimer);
    process.exit(exitCode);
  } catch (err) {
    console.error('[Server] Error during shutdown:', err.message);
    clearTimeout(forceExitTimer);
    process.exit(1);
  }
}

process.on('SIGTERM', () => shutdown('SIGTERM', 0));
process.on('SIGINT', () => shutdown('SIGINT', 0));

process.on('unhandledRejection', (reason) => {
  const message = reason instanceof Error ? reason.message : String(reason);
  console.error('[Process] Unhandled promise rejection:', message);
  if (isProd) {
    shutdown('unhandledRejection', 1);
  }
});

process.on('uncaughtException', (err) => {
  console.error('[Process] Uncaught exception:', err.message);
  shutdown('uncaughtException', 1);
});

mongoose
  .connect(process.env.MONGO_URI)
  .then(() => {
    server = app.listen(PORT, HOST, () => {
      console.log(
        `[Server] EcoLearn backend listening on http://${HOST}:${PORT} (${process.env.NODE_ENV || 'development'})`
      );
    });
  })
  .catch((error) => {
    console.error('[MongoDB] Initial connection failed:', error.message);
    process.exit(1);
  });
