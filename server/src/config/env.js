const fs = require('fs');
const path = require('path');
const dotenv = require('dotenv');

const serverEnvPath = path.resolve(__dirname, '../../.env');
const rootEnvPath = path.resolve(__dirname, '../../../.env');

// Prefer server/.env when present, and fall back to the project root .env.
// dotenv does not overwrite variables that are already set in process.env.
if (fs.existsSync(serverEnvPath)) {
  dotenv.config({ path: serverEnvPath });
}
if (fs.existsSync(rootEnvPath)) {
  dotenv.config({ path: rootEnvPath });
}

const config = {
  nodeEnv: process.env.NODE_ENV || 'development',
  port: Number(process.env.PORT) || 5000,
  mongoUri: process.env.MONGO_URI || '',
  dbName: 'krikbuzz_live',
  jwtSecret: process.env.JWT_SECRET || '',
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '7d',
  clientOrigin: process.env.CLIENT_ORIGIN || 'http://localhost:5173',
  simulatorIntervalMs: Number(process.env.SIMULATOR_INTERVAL_MS) || 3000,
  demoMatchOvers: Number(process.env.DEMO_MATCH_OVERS) || 5,
  geminiApiKey: process.env.GEMINI_API_KEY || '',
  geminiModel: process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite',
  geminiTimeoutMs: Number(process.env.GEMINI_TIMEOUT_MS) || 8000,
};

module.exports = config;
