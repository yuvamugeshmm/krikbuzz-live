import { useCallback, useEffect, useRef, useState } from 'react';
import api, { getApiErrorMessage } from '../services/api';

const MAX_DISPLAY_BALLS = 80;
const BASE_RETRY_MS = 1000;
const MAX_RETRY_MS = 10000;

function buildWsUrl(matchId, sinceSeq) {
  const configuredWs = import.meta.env.VITE_WS_URL;
  let base;

  if (configuredWs) {
    base = configuredWs.replace(/\/$/, '');
  } else if (import.meta.env.VITE_API_URL && /^https?:\/\//i.test(import.meta.env.VITE_API_URL)) {
    const apiUrl = new URL(import.meta.env.VITE_API_URL);
    const protocol = apiUrl.protocol === 'https:' ? 'wss:' : 'ws:';
    base = `${protocol}//${apiUrl.host}/ws`;
  } else {
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    base = `${protocol}//${window.location.host}/ws`;
  }

  const params = new URLSearchParams({ matchId });
  if (sinceSeq !== null && sinceSeq !== undefined && sinceSeq >= 0) {
    params.set('since', String(sinceSeq));
  }
  return `${base}?${params.toString()}`;
}

export function useMatchSocket(matchId = 'demo') {
  const [match, setMatch] = useState(null);
  const [balls, setBalls] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [connectionStatus, setConnectionStatus] = useState('reconnecting'); // 'live' | 'reconnecting' | 'disconnected'
  const [matchWinner, setMatchWinner] = useState(null);

  const lastSeqRef = useRef(0);
  const seenSeqsRef = useRef(new Set());
  const wsRef = useRef(null);
  const reconnectTimerRef = useRef(null);
  const retryCountRef = useRef(0);
  const unmountedRef = useRef(false);
  const isLiveSyncedRef = useRef(false);
  const lastShownWinnerSeqRef = useRef(0);

  const dismissWinner = useCallback(() => {
    setMatchWinner(null);
  }, []);

  const mergeBalls = useCallback((incomingBalls) => {
    if (!Array.isArray(incomingBalls) || incomingBalls.length === 0) return;

    const fresh = [];
    for (const ball of incomingBalls) {
      if (!ball || typeof ball.seq !== 'number') continue;
      if (seenSeqsRef.current.has(ball.seq)) continue;
      seenSeqsRef.current.add(ball.seq);
      if (ball.seq > lastSeqRef.current) {
        lastSeqRef.current = ball.seq;
      }
      fresh.push(ball);
    }

    if (fresh.length === 0) return;

    setBalls((prev) => {
      const merged = [...prev, ...fresh];
      merged.sort((a, b) => b.seq - a.seq); // Newest delivery at the top of the feed
      return merged.slice(0, MAX_DISPLAY_BALLS);
    });
  }, []);

  useEffect(() => {
    unmountedRef.current = false;
    seenSeqsRef.current = new Set();
    lastSeqRef.current = 0;
    retryCountRef.current = 0;

    function clearReconnectTimer() {
      if (reconnectTimerRef.current) {
        clearTimeout(reconnectTimerRef.current);
        reconnectTimerRef.current = null;
      }
    }

    function connectWebSocket() {
      if (unmountedRef.current) return;
      clearReconnectTimer();

      setConnectionStatus((prev) => (prev === 'live' ? 'reconnecting' : prev));
      const wsUrl = buildWsUrl(matchId, lastSeqRef.current);

      let socket;
      try {
        socket = new WebSocket(wsUrl);
      } catch {
        setConnectionStatus('disconnected');
        scheduleReconnect();
        return;
      }

      wsRef.current = socket;

      socket.onopen = () => {
        if (unmountedRef.current) {
          socket.close();
          return;
        }
        retryCountRef.current = 0;
      };

      socket.onmessage = (event) => {
        if (unmountedRef.current) return;

        let data;
        try {
          data = JSON.parse(event.data);
        } catch {
          return;
        }

        if (data.type === 'snapshot') {
          if (data.match) setMatch(data.match);
          if (typeof data.lastSeq === 'number' && data.lastSeq > lastSeqRef.current) {
            lastSeqRef.current = data.lastSeq;
          }
        } else if (data.type === 'ball' && data.ball) {
          const isNewBall = !seenSeqsRef.current.has(data.ball.seq);
          mergeBalls([data.ball]);
          if (data.match) {
            setMatch(data.match);
          } else if (data.ball.scoreAfter) {
            setMatch((prev) => (prev ? { ...prev, ...data.ball.scoreAfter } : prev));
          }

          // Trigger the 3-second full-screen winner overlay only for live match endings
          // (never replaying old finished matches on initial page load).
          if (
            isNewBall &&
            isLiveSyncedRef.current &&
            data.ball.scoreAfter?.status === 'completed' &&
            data.ball.seq > lastShownWinnerSeqRef.current
          ) {
            lastShownWinnerSeqRef.current = data.ball.seq;
            setMatchWinner({
              seq: data.ball.seq,
              winningTeam: data.ball.scoreAfter.winningTeam || data.match?.lastWinner || null,
              resultSummary:
                data.ball.scoreAfter.resultSummary ||
                data.match?.lastResult ||
                'Match finished!',
              nextLoop:
                data.match?.loopNumber ||
                (data.ball.scoreAfter.loopNumber || data.ball.loopNumber || 1) + 1,
            });
          }
        } else if (data.type === 'sync_complete') {
          isLiveSyncedRef.current = true;
          if (data.match) setMatch(data.match);
          if (typeof data.lastSeq === 'number' && data.lastSeq > lastSeqRef.current) {
            lastSeqRef.current = data.lastSeq;
          }
          setConnectionStatus('live');
          setError('');
        } else if (data.type === 'error') {
          setError(data.message || 'Live stream reported an error.');
        }
      };

      socket.onerror = () => {
        // onclose always follows and handles reconnection.
      };

      socket.onclose = () => {
        if (unmountedRef.current) return;
        setConnectionStatus('reconnecting');
        scheduleReconnect();
      };
    }

    function scheduleReconnect() {
      if (unmountedRef.current) return;
      const delay = Math.min(
        MAX_RETRY_MS,
        BASE_RETRY_MS * Math.pow(2, retryCountRef.current)
      );
      retryCountRef.current += 1;
      clearReconnectTimer();
      reconnectTimerRef.current = setTimeout(() => {
        connectWebSocket();
      }, delay);
    }

    async function hydrateAndConnect() {
      setLoading(true);
      setError('');
      try {
        const [matchesRes, ballsRes] = await Promise.all([
          api.get('/matches'),
          api.get(`/matches/${encodeURIComponent(matchId)}/balls`, {
            params: { limit: 50 },
          }),
        ]);

        if (unmountedRef.current) return;

        const foundMatch = (matchesRes.data?.matches || []).find(
          (item) => item.matchId === matchId
        );
        if (foundMatch) {
          setMatch(foundMatch);
          if (typeof foundMatch.lastSeq === 'number' && foundMatch.lastSeq > lastSeqRef.current) {
            lastSeqRef.current = foundMatch.lastSeq;
          }
        }

        mergeBalls(ballsRes.data?.balls || []);
      } catch (err) {
        if (!unmountedRef.current) {
          setError(getApiErrorMessage(err, 'Could not load live match data.'));
          setConnectionStatus('disconnected');
        }
      } finally {
        if (!unmountedRef.current) {
          setLoading(false);
          connectWebSocket();
        }
      }
    }

    hydrateAndConnect();

    return () => {
      unmountedRef.current = true;
      clearReconnectTimer();
      if (wsRef.current) {
        wsRef.current.close();
        wsRef.current = null;
      }
    };
  }, [matchId, mergeBalls]);

  return {
    match,
    balls,
    loading,
    error,
    connectionStatus,
    lastSeq: lastSeqRef.current,
    matchWinner,
    dismissWinner,
  };
}
