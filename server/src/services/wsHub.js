const { WebSocketServer, WebSocket } = require('ws');
const {
  getMatchById,
  getBallsSince,
  setBallBroadcastHandler,
  setCommentaryTriggerHandler,
} = require('./matchService');
const { setChatBroadcastHandler } = require('./chatService');
const { setLeaderboardBroadcastHandler } = require('./predictionService');
const {
  generateCommentaryForBall,
  setCommentaryBroadcastHandler,
} = require('./commentaryService');

function safeSend(ws, payload) {
  if (ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(payload));
  }
}

/**
 * Builds a WebSocket hub mounted at `/ws?matchId=<id>&since=<seq>`.
 *
 * Zero-loss, zero-duplicate replay strategy:
 * 1. Register the socket in `replaying = true` mode BEFORE awaiting MongoDB.
 * 2. Any live ball emitted during replay is appended to `client.buffer`.
 * 3. Send missed deliveries from MongoDB strictly in ascending `seq` order.
 * 4. Synchronously drain `client.buffer` sorted ascending, skipping any `seq <= lastSentSeq`.
 * 5. Flip `replaying = false` and emit `sync_complete`.
 */
function createWsHub({ server, path = '/ws', heartbeatMs = 30000 } = {}) {
  const wss = new WebSocketServer({ noServer: true });
  const clientsByMatch = new Map();

  function addClient(matchId, client) {
    if (!clientsByMatch.has(matchId)) {
      clientsByMatch.set(matchId, new Set());
    }
    clientsByMatch.get(matchId).add(client);
  }

  function removeClient(matchId, client) {
    const set = clientsByMatch.get(matchId);
    if (!set) return;
    set.delete(client);
    if (set.size === 0) {
      clientsByMatch.delete(matchId);
    }
  }

  function buildBallMessage(matchId, ball, match) {
    return {
      type: 'ball',
      seq: ball.seq,
      matchId,
      ball,
      match,
    };
  }

  function broadcastBall(matchId, { ball, match }) {
    const clients = clientsByMatch.get(matchId);
    if (!clients || clients.size === 0) return;

    const message = buildBallMessage(matchId, ball, match);

    for (const client of clients) {
      if (client.ws.readyState !== WebSocket.OPEN) continue;

      if (client.replaying) {
        client.buffer.push(message);
      } else if (message.seq > client.lastSentSeq) {
        client.lastSentSeq = message.seq;
        safeSend(client.ws, message);
      }
    }
  }

  function broadcastChat(matchId, message) {
    const clients = clientsByMatch.get(matchId);
    if (!clients || clients.size === 0) return;

    const payload = {
      type: 'chat',
      matchId,
      message,
    };

    for (const client of clients) {
      safeSend(client.ws, payload);
    }
  }

  function broadcastLeaderboard(matchId, { leaderboard, scored }) {
    const clients = clientsByMatch.get(matchId);
    if (!clients || clients.size === 0) return;

    const payload = {
      type: 'leaderboard',
      matchId,
      leaderboard,
      scored,
    };

    for (const client of clients) {
      safeSend(client.ws, payload);
    }
  }

  function broadcastCommentary(matchId, commentaryPayload) {
    const clients = clientsByMatch.get(matchId);
    if (!clients || clients.size === 0) return;

    for (const client of clients) {
      safeSend(client.ws, commentaryPayload);
    }
  }

  setBallBroadcastHandler(broadcastBall);
  setChatBroadcastHandler(broadcastChat);
  setLeaderboardBroadcastHandler(broadcastLeaderboard);
  setCommentaryBroadcastHandler(broadcastCommentary);
  setCommentaryTriggerHandler(generateCommentaryForBall);

  wss.on('connection', async (ws, _req, meta) => {
    const { matchId, since } = meta;
    const client = {
      ws,
      isAlive: true,
      replaying: true,
      buffer: [],
      lastSentSeq: since !== null ? since : -1,
    };

    ws.on('pong', () => {
      client.isAlive = true;
    });

    ws.on('error', (err) => {
      console.error('[WS] Client socket error:', err.message);
    });

    ws.on('close', () => {
      removeClient(matchId, client);
    });

    // Register immediately so live broadcasts emitted during DB replay are buffered.
    addClient(matchId, client);

    try {
      const match = await getMatchById(matchId);
      if (!match) {
        safeSend(ws, { type: 'error', message: `Match "${matchId}" not found.` });
        removeClient(matchId, client);
        ws.close(1008, 'Invalid matchId');
        return;
      }

      if (since !== null) {
        const missedBalls = await getBallsSince(matchId, since);
        for (const ball of missedBalls) {
          if (ws.readyState !== WebSocket.OPEN) break;
          if (ball.seq > client.lastSentSeq) {
            client.lastSentSeq = ball.seq;
            safeSend(ws, buildBallMessage(matchId, ball, ball.scoreAfter || match));
          }
        }
      } else {
        // Fresh connection without `since`: send current scoreboard snapshot and start live.
        client.lastSentSeq = match.lastSeq || 0;
        safeSend(ws, {
          type: 'snapshot',
          matchId,
          lastSeq: client.lastSentSeq,
          match,
        });
      }

      // Synchronously drain any buffered live deliveries before enabling direct broadcast.
      while (client.buffer.length > 0 && ws.readyState === WebSocket.OPEN) {
        const pending = client.buffer.splice(0, client.buffer.length);
        pending.sort((a, b) => a.seq - b.seq);
        for (const message of pending) {
          if (message.seq > client.lastSentSeq) {
            client.lastSentSeq = message.seq;
            safeSend(ws, message);
          }
        }
      }

      client.replaying = false;

      if (ws.readyState === WebSocket.OPEN) {
        const latestMatch = (await getMatchById(matchId)) || match;
        safeSend(ws, {
          type: 'sync_complete',
          matchId,
          lastSeq: client.lastSentSeq,
          match: latestMatch,
        });
      }
    } catch (error) {
      console.error('[WS] Sync error:', error.message);
      safeSend(ws, { type: 'error', message: 'Failed to synchronize match stream.' });
      removeClient(matchId, client);
      ws.close(1011, 'Sync error');
    }
  });

  function handleUpgrade(req, socket, head) {
    let url;
    try {
      url = new URL(req.url, 'http://localhost');
    } catch {
      socket.destroy();
      return;
    }

    if (url.pathname !== path) {
      socket.destroy();
      return;
    }

    const matchId = (url.searchParams.get('matchId') || '').trim();
    const rawSince = url.searchParams.get('since');

    let since = null;
    if (rawSince !== null && rawSince !== '') {
      if (!/^\d+$/.test(rawSince)) {
        wss.handleUpgrade(req, socket, head, (ws) => {
          safeSend(ws, {
            type: 'error',
            message: 'Invalid "since" sequence number. Must be a non-negative integer.',
          });
          ws.close(1008, 'Invalid since');
        });
        return;
      }
      since = Number(rawSince);
    }

    if (!matchId) {
      wss.handleUpgrade(req, socket, head, (ws) => {
        safeSend(ws, {
          type: 'error',
          message: 'Query parameter "matchId" is required.',
        });
        ws.close(1008, 'Missing matchId');
      });
      return;
    }

    wss.handleUpgrade(req, socket, head, (ws) => {
      wss.emit('connection', ws, req, { matchId, since });
    });
  }

  server.on('upgrade', handleUpgrade);

  const heartbeatInterval = setInterval(() => {
    for (const clients of clientsByMatch.values()) {
      for (const client of clients) {
        if (!client.isAlive) {
          client.ws.terminate();
          continue;
        }
        client.isAlive = false;
        if (client.ws.readyState === WebSocket.OPEN) {
          client.ws.ping();
        }
      }
    }
  }, heartbeatMs);

  if (typeof heartbeatInterval.unref === 'function') {
    heartbeatInterval.unref();
  }

  function closeAll() {
    clearInterval(heartbeatInterval);
    setBallBroadcastHandler(null);
    setChatBroadcastHandler(null);
    setLeaderboardBroadcastHandler(null);
    setCommentaryBroadcastHandler(null);
    setCommentaryTriggerHandler(null);
    server.off('upgrade', handleUpgrade);
    for (const ws of wss.clients) {
      ws.close(1001, 'Server shutting down');
    }
    return new Promise((resolve) => {
      wss.close(() => resolve());
    });
  }

  return { wss, broadcastBall, broadcastChat, broadcastLeaderboard, broadcastCommentary, closeAll };
}

module.exports = { createWsHub };
