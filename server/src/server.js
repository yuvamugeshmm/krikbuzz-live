const http = require('http');
const config = require('./config/env');
const { connectDB, disconnectDB } = require('./config/db');
const app = require('./app');
const { ensureDemoMatch } = require('./services/matchService');
const { catchUpUnscoredPredictions } = require('./services/predictionService');
const { startSimulator, stopSimulator } = require('./services/simulatorService');
const { createWsHub } = require('./services/wsHub');

async function startServer() {
  if (!config.mongoUri) {
    console.error('Missing MONGO_URI environment variable. Check your .env file.');
    process.exit(1);
  }
  if (!config.jwtSecret) {
    console.error('Missing JWT_SECRET environment variable. Check your .env file.');
    process.exit(1);
  }

  let wsHub = null;
  let shuttingDown = false;

  try {
    await connectDB(config.mongoUri, config.dbName);
    await ensureDemoMatch();
    await catchUpUnscoredPredictions('demo');

    const server = http.createServer(app);
    wsHub = createWsHub({ server, path: '/ws' });

    server.listen(config.port, () => {
      console.log(`KRIKBUZZ LIVE API running on http://localhost:${config.port}`);
      console.log(`KRIKBUZZ LIVE WebSocket running on ws://localhost:${config.port}/ws`);
      startSimulator({ matchId: 'demo', intervalMs: config.simulatorIntervalMs });
    });

    const shutdown = async () => {
      if (shuttingDown) return;
      shuttingDown = true;
      console.log('Shutting down server...');
      await stopSimulator();
      if (wsHub) {
        await wsHub.closeAll();
      }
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
