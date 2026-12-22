const config = require('../config/env');
const { DEMO_MATCH_ID, simulateNextBall } = require('./matchService');

// Module-level singleton state prevents duplicate simulator instances in one process.
let intervalId = null;
let isRunning = false;
let isTicking = false;
let activeInFlight = null;

async function runSingleTick(matchId) {
  if (isTicking || !isRunning) return;
  isTicking = true;
  try {
    activeInFlight = simulateNextBall(matchId);
    await activeInFlight;
  } catch (error) {
    // Log safely without crashing the process with an unhandled rejection.
    console.error('[Simulator] Tick error:', error.message);
  } finally {
    activeInFlight = null;
    isTicking = false;
  }
}

function startSimulator({
  matchId = DEMO_MATCH_ID,
  intervalMs = config.simulatorIntervalMs,
  immediate = false,
} = {}) {
  if (isRunning) {
    return false;
  }

  const safeInterval = Math.max(100, Number(intervalMs) || 3000);
  isRunning = true;

  if (immediate) {
    void runSingleTick(matchId);
  }

  intervalId = setInterval(() => {
    void runSingleTick(matchId);
  }, safeInterval);

  if (typeof intervalId.unref === 'function') {
    intervalId.unref();
  }

  console.log(
    `[Simulator] Started for match "${matchId}" (every ${safeInterval}ms)`
  );
  return true;
}

async function stopSimulator() {
  isRunning = false;
  if (intervalId) {
    clearInterval(intervalId);
    intervalId = null;
  }
  if (activeInFlight) {
    try {
      await activeInFlight;
    } catch {
      // Errors were already handled inside runSingleTick.
    }
  }
  console.log('[Simulator] Stopped.');
}

function getSimulatorStatus() {
  return { isRunning, isTicking };
}

module.exports = { startSimulator, stopSimulator, getSimulatorStatus };
