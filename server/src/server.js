const config = require('./config/env');
const { connectDB, disconnectDB } = require('./config/db');
const app = require('./app');

async function startServer() {
  if (!config.mongoUri) {
    console.error('Missing MONGO_URI environment variable. Check your .env file.');
    process.exit(1);
  }
  if (!config.jwtSecret) {
    console.error('Missing JWT_SECRET environment variable. Check your .env file.');
    process.exit(1);
  }

  try {
    await connectDB(config.mongoUri, config.dbName);

    const server = app.listen(config.port, () => {
      console.log(`KRIKBUZZ LIVE API running on http://localhost:${config.port}`);
    });

    const shutdown = async () => {
      console.log('Shutting down server...');
      server.close(async () => {
        await disconnectDB();
        process.exit(0);
      });
    };

    process.on('SIGINT', shutdown);
    process.on('SIGTERM', shutdown);
  } catch (error) {
    console.error('Server failed to start:', error.message);
    process.exit(1);
  }
}

startServer();
