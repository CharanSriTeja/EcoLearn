const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const { getAllowedOrigins } = require('./config/env');

const authRoutes = require('./routes/authRoutes');
const schoolRoutes = require('./routes/schoolRoutes');
const profileRoutes = require('./routes/profileRoutes');
const taskRoutes = require('./routes/taskRoutes');
const teacherRoutes = require('./routes/teacherRoutes');
const classRoutes = require('./routes/classRoutes');
const submissionRoutes = require('./routes/submissionRoutes');
const quizRoutes = require('./routes/QuizRoutes');
const chatRoutes = require('./routes/chatRoutes');
const conversationRoutes = require('./routes/conversationRoutes');
const dashboardRoutes = require('./routes/dashboardRoutes');
const leaderboardRoutes = require('./routes/leaderboardRoutes');
const gameResultsRoutes = require('./routes/gameResultsRoutes');
const gameProgressRoutes = require('./routes/gameProgressRoutes');
const headlineRoutes = require('./routes/headlineRoutes');
const greenwashRoutes = require('./routes/greenwashRoutes');
const matchRoutes = require('./routes/matchRoutes');
const riverForensicRoutes = require('./routes/riverForensicRoutes');
const hiddenWaterRoutes = require('./routes/hiddenWaterRoutes');
const trophicDominoRoutes = require('./routes/trophicDominoRoutes');
const smogSleuthRoutes = require('./routes/smogSleuthRoutes');
const mangroveShieldRoutes = require('./routes/mangroveShieldRoutes');
const carbonBudgetRoutes = require('./routes/carbonBudgetRoutes');
const aquiferRoutes = require('./routes/aquiferRoutes');
const carbonXrayRoutes = require('./routes/carbonXrayRoutes');
const wasteSortingRoutes = require('./routes/wasteSortingRoutes');
const oceanCleanupRoutes = require('./routes/oceanCleanupRoutes');
const gardenPlannerRoutes = require('./routes/gardenPlannerRoutes');
const studyRoutes = require('./routes/studyRoutes');
const taskPhotoRoutes = require('./routes/taskPhotoRoutes');

const app = express();

// Respect reverse-proxy forwarding headers (Caddy/Nginx/Render/Railway) so rate limiters see real client IPs
app.set('trust proxy', 1);

// Security headers
app.use(helmet());

// CORS allowlist from CLIENT_ORIGIN
const allowedOrigins = getAllowedOrigins();
const corsOptions = {
  origin(origin, callback) {
    if (!origin || allowedOrigins.includes(origin)) {
      return callback(null, true);
    }
    const err = new Error('Not allowed by CORS');
    err.statusCode = 403;
    return callback(err);
  },
  optionsSuccessStatus: 200,
};
app.use(cors(corsOptions));

// Body parsing (bounded limit to support compressed profile avatars cleanly)
app.use(express.json({ limit: '2mb' }));

// Rate limiting
const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 300,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many requests, please try again later.' },
});

const aiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many AI requests, please try again later.' },
});

app.use('/api', apiLimiter);
app.use('/api/chat', aiLimiter);
app.use('/api/quiz/generate', aiLimiter);

// API routes
app.get('/api/test', (req, res) => {
  res.json({ message: 'Server is running' });
});

// Readiness / health check endpoint (checks MongoDB connection state)
app.get('/api/health', (req, res) => {
  const readyState = mongoose.connection.readyState;
  const dbConnected = readyState === 1;
  const statusCode = dbConnected ? 200 : 503;

  return res.status(statusCode).json({
    status: dbConnected ? 'ok' : 'degraded',
    db: dbConnected ? 'connected' : 'disconnected',
    uptimeSeconds: Math.floor(process.uptime()),
  });
});

app.use('/api/auth', authRoutes);
app.use('/api/schools', schoolRoutes);
app.use('/api/profile', profileRoutes);
app.use('/api/tasks', taskRoutes);
app.use('/api/teacher', teacherRoutes);
app.use('/api/classes', classRoutes);
app.use('/api/submissions', submissionRoutes);
app.use('/api/quiz', quizRoutes);
app.use('/api/chat', chatRoutes);
app.use('/api/conversations', conversationRoutes);
app.use('/api/dashboard', dashboardRoutes);
app.use('/api/leaderboard', leaderboardRoutes);
app.use('/api/game-results', gameResultsRoutes);
app.use('/api/game-progress', gameProgressRoutes);
app.use('/api/headline2050', headlineRoutes);
app.use('/api/greenwash', greenwashRoutes);
app.use('/api/eco-match', matchRoutes);
app.use('/api/river-forensic', riverForensicRoutes);
app.use('/api/hidden-water', hiddenWaterRoutes);
app.use('/api/trophic-domino', trophicDominoRoutes);
app.use('/api/smog-sleuth', smogSleuthRoutes);
app.use('/api/mangrove-shield', mangroveShieldRoutes);
app.use('/api/carbon-budget-city', carbonBudgetRoutes);
app.use('/api/monsoon-aquifer', aquiferRoutes);
app.use('/api/carbon-xray', carbonXrayRoutes);
app.use('/api/waste-sorting-sprint', wasteSortingRoutes);
app.use('/api/ocean-cleanup', oceanCleanupRoutes);
app.use('/api/garden-planner', gardenPlannerRoutes);
app.use('/api/study', studyRoutes);
app.use('/api/task-photos', taskPhotoRoutes);

// Consistent JSON error handler (hide internal details for 500s in production)
app.use((err, req, res, next) => {
  if (res.headersSent) {
    return next(err);
  }
  const status = err.statusCode || err.status || 500;
  const isProd = process.env.NODE_ENV === 'production';

  if (status >= 500) {
    console.error(`[HTTP ${status}] ${req.method} ${req.originalUrl}:`, isProd ? err.message : err);
  }

  const clientMessage =
    status >= 500 && isProd ? 'Internal server error' : err.message || 'Server Error';

  return res.status(status).json({ error: clientMessage });
});

module.exports = app;
