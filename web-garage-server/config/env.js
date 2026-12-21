const REQUIRED_ENV_VARS = [
  'JWT_SECRET',
  'MONGO_URI',
  'GEMINI_API_KEY',
  'CLIENT_ORIGIN',
];

const RAG_ENV_VARS = [
  'RAG_SERVICE_URL',
  'RAG_API_KEY',
];

/**
 * Validates required environment variables at startup and exits with a clear error if any are missing.
 */
function validateEnv() {
  const isProd = process.env.NODE_ENV === 'production';
  const required = isProd ? [...REQUIRED_ENV_VARS, ...RAG_ENV_VARS] : REQUIRED_ENV_VARS;

  const missing = required.filter((name) => {
    const val = process.env[name];
    return !val || !val.trim();
  });

  if (missing.length > 0) {
    console.error(
      `[Startup Error] Missing required environment variable(s): ${missing.join(', ')}. ` +
      'Please check your .env file (see .env.example).'
    );
    process.exit(1);
  }

  if (!isProd) {
    const missingRag = RAG_ENV_VARS.filter((name) => {
      const val = process.env[name];
      return !val || !val.trim();
    });
    if (missingRag.length > 0) {
      console.warn(
        `[Startup Warning] Missing RAG environment variable(s): ${missingRag.join(', ')}. ` +
        'EcoGuide chat/RAG features may fall back to localhost or fail authentication.'
      );
    }
  }
}

/**
 * Parses comma-separated allowed origins from CLIENT_ORIGIN.
 * @returns {string[]}
 */
function getAllowedOrigins() {
  return (process.env.CLIENT_ORIGIN || '')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);
}

module.exports = {
  REQUIRED_ENV_VARS,
  RAG_ENV_VARS,
  validateEnv,
  getAllowedOrigins,
};
