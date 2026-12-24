/**
 * KRIKBUZZ LIVE — Configurable 50-Client WebSocket Load Test
 *
 * Usage:
 *   npm run loadtest:ws
 *
 * Environment variables:
 *   WS_URL          WebSocket endpoint (default: ws://127.0.0.1:5000/ws)
 *   MATCH_ID        Match ID to subscribe to (default: demo)
 *   CLIENT_COUNT    Simultaneous clients (default: 50)
 *   DURATION_MS     Observation window in ms (default: 15000)
 *   RECONNECT_COUNT Selected clients to disconnect & replay (default: 5)
 *
 * Latency note:
 *   Measures (clientArrivalMs - new Date(ball.timestamp).getTime()).
 *   On localhost both share the exact same OS clock. Across the internet,
 *   clock skew between client and server can offset absolute values.
 */

const WebSocket = require('ws');

const WS_URL = process.env.WS_URL || 'ws://127.0.0.1:5000/ws';
const MATCH_ID = process.env.MATCH_ID || 'demo';
const CLIENT_COUNT = Math.max(1, Number(process.env.CLIENT_COUNT) || 50);
const DURATION_MS = Math.max(4000, Number(process.env.DURATION_MS) || 15000);
const RECONNECT_COUNT = Math.min(
  CLIENT_COUNT,
  Math.max(0, Number(process.env.RECONNECT_COUNT) || 5)
);

function percentile(sorted, p) {
  if (sorted.length === 0) return 0;
  const idx = Math.min(sorted.length - 1, Math.ceil((p / 100) * sorted.length) - 1);
  return sorted[idx];
}

function connectClient(id, since = null) {
  const url = new URL(WS_URL);
  url.searchParams.set('matchId', MATCH_ID);
  if (since !== null && since >= 0) {
    url.searchParams.set('since', String(since));
  }

  return new Promise((resolve) => {
    const ws = new WebSocket(url.toString());
    const state = {
      id,
      ws,
      connected: false,
      synced: false,
      intentionalClose: false,
      unexpectedDisconnects: 0,
      seenSeqs: new Set(),
      seqs: [],
      duplicates: 0,
      latencies: [],
      lastSeq: since !== null ? since : 0,
    };

    const timer = setTimeout(() => {
      if (!state.connected) {
        try {
          ws.terminate();
        } catch {
          // ignore
        }
        resolve(state);
      }
    }, 10000);

    ws.on('open', () => {
      state.connected = true;
    });

    ws.on('message', (raw) => {
      const arrivalMs = Date.now();
      let msg;
      try {
        msg = JSON.parse(raw.toString());
      } catch {
        return;
      }

      if (msg.type === 'snapshot') {
        if (typeof msg.lastSeq === 'number' && msg.lastSeq > state.lastSeq) {
          state.lastSeq = msg.lastSeq;
        }
      } else if (msg.type === 'sync_complete') {
        state.synced = true;
        if (typeof msg.lastSeq === 'number' && msg.lastSeq > state.lastSeq) {
          state.lastSeq = msg.lastSeq;
        }
        clearTimeout(timer);
        resolve(state);
      } else if (msg.type === 'ball' && typeof msg.seq === 'number') {
        if (state.seenSeqs.has(msg.seq)) {
          state.duplicates += 1;
        } else {
          state.seenSeqs.add(msg.seq);
          state.seqs.push(msg.seq);
          if (msg.seq > state.lastSeq) state.lastSeq = msg.seq;
          if (msg.ball?.timestamp) {
            const delta = arrivalMs - new Date(msg.ball.timestamp).getTime();
            if (Number.isFinite(delta) && delta >= 0) {
              state.latencies.push(delta);
            }
          }
        }
      }
    });

    ws.on('close', () => {
      if (!state.intentionalClose && state.connected) {
        state.unexpectedDisconnects += 1;
      }
      clearTimeout(timer);
      resolve(state);
    });

    ws.on('error', () => {
      clearTimeout(timer);
      resolve(state);
    });
  });
}

function closeClient(state) {
  return new Promise((resolve) => {
    state.intentionalClose = true;
    if (!state.ws || state.ws.readyState === WebSocket.CLOSED) return resolve();
    state.ws.once('close', () => resolve());
    state.ws.close();
  });
}

async function run() {
  console.log('=== KRIKBUZZ LIVE WebSocket Load Test ===');
  console.log(`Target: ${WS_URL}?matchId=${MATCH_ID}`);
  console.log(`Clients: ${CLIENT_COUNT} | Duration: ${DURATION_MS}ms | Reconnect test: ${RECONNECT_COUNT} clients\n`);

  const clients = await Promise.all(
    Array.from({ length: CLIENT_COUNT }, (_, i) => connectClient(i + 1))
  );

  const connectedClients = clients.filter((c) => c.connected && c.synced);
  const failedConnections = CLIENT_COUNT - connectedClients.length;

  console.log(`Connected & synced: ${connectedClients.length}/${CLIENT_COUNT} (failed: ${failedConnections})`);
  if (connectedClients.length === 0) {
    console.error('No clients connected. Ensure the backend server is running.');
    process.exit(1);
  }

  // Observation window
  await new Promise((r) => setTimeout(r, DURATION_MS));

  // Verify live stats across clients
  const allLiveSeqs = new Set();
  for (const c of connectedClients) {
    for (const seq of c.seqs) allLiveSeqs.add(seq);
  }
  const sortedGlobal = Array.from(allLiveSeqs).sort((a, b) => a - b);

  let totalDuplicates = 0;
  let totalMissing = 0;
  let totalUnexpectedDisconnects = 0;
  const allLatencies = [];

  for (const c of connectedClients) {
    totalDuplicates += c.duplicates;
    totalUnexpectedDisconnects += c.unexpectedDisconnects;
    allLatencies.push(...c.latencies);
    for (const seq of sortedGlobal) {
      if (!c.seenSeqs.has(seq)) {
        totalMissing += 1;
      }
    }
  }

  // Reconnect & missed-ball replay test for selected clients
  const selected = connectedClients.slice(0, RECONNECT_COUNT);
  const snapshotLastSeq = selected.map((c) => c.lastSeq);
  await Promise.all(selected.map((c) => closeClient(c)));

  // Wait ~7s so the 3s simulator produces at least 2 missed deliveries
  await new Promise((r) => setTimeout(r, 7000));

  let reconnectSuccess = 0;
  let replayMissing = 0;
  let replayDuplicates = 0;

  // Use a reference client that stayed connected to know which balls occurred during downtime
  const reference = connectedClients[RECONNECT_COUNT] || null;
  const reconnected = await Promise.all(
    selected.map((orig, idx) => connectClient(orig.id, snapshotLastSeq[idx]))
  );

  for (let i = 0; i < reconnected.length; i += 1) {
    const rc = reconnected[i];
    if (rc.connected && rc.synced) reconnectSuccess += 1;
    replayDuplicates += rc.duplicates;
    if (reference) {
      const expectedSeqs = reference.seqs.filter((s) => s > snapshotLastSeq[i] && s <= rc.lastSeq);
      for (const s of expectedSeqs) {
        if (!rc.seenSeqs.has(s)) replayMissing += 1;
      }
    }
  }

  // Clean shutdown of all sockets
  await Promise.all([
    ...connectedClients.map((c) => closeClient(c)),
    ...reconnected.map((c) => closeClient(c)),
  ]);

  allLatencies.sort((a, b) => a - b);
  const avgLatency =
    allLatencies.length > 0
      ? Number((allLatencies.reduce((a, b) => a + b, 0) / allLatencies.length).toFixed(2))
      : 0;

  const summary = {
    clientsAttempted: CLIENT_COUNT,
    clientsConnected: connectedClients.length,
    clientsFailed: failedConnections,
    totalUniqueBallsObserved: sortedGlobal.length,
    seqRange: sortedGlobal.length > 0 ? `${sortedGlobal[0]}..${sortedGlobal[sortedGlobal.length - 1]}` : 'none',
    avgLatencyMs: avgLatency,
    p95LatencyMs: percentile(allLatencies, 95),
    p99LatencyMs: percentile(allLatencies, 99),
    slowestLatencyMs: allLatencies.length > 0 ? allLatencies[allLatencies.length - 1] : 0,
    duplicateMessages: totalDuplicates,
    missingMessages: totalMissing,
    unexpectedDisconnects: totalUnexpectedDisconnects,
    reconnectTested: selected.length,
    reconnectSucceeded: reconnectSuccess,
    replayMissing,
    replayDuplicates,
  };

  console.log('\n=== LOAD TEST SUMMARY ===');
  console.log(JSON.stringify(summary, null, 2));
}

run().catch((err) => {
  console.error('Load test failed:', err.message);
  process.exit(1);
});
