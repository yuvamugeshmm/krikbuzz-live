const mongoose = require('mongoose');
const config = require('./env');

function sanitizeErrorMessage(error) {
  if (!error) return 'Unknown database error';
  const raw = error.message || error.name || 'Database connection failed';
  // Never leak credentials or connection strings in logs.
  return raw.replace(/mongodb(\+srv)?:\/\/[^\s]+/gi, '[REDACTED_MONGO_URI]');
}

async function connectDB(uri = config.mongoUri, dbName = config.dbName) {
  if (!uri) {
    throw new Error('MONGO_URI environment variable is missing.');
  }

  try {
    const conn = await mongoose.connect(uri, {
      dbName,
      serverSelectionTimeoutMS: 10000,
    });
    console.log(`MongoDB connected (database: ${conn.connection.name})`);
    return conn;
  } catch (error) {
    console.error('MongoDB connection failed:', sanitizeErrorMessage(error));
    throw new Error(`MongoDB connection failed: ${sanitizeErrorMessage(error)}`);
  }
}

async function disconnectDB() {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
  }
}

module.exports = { connectDB, disconnectDB };
