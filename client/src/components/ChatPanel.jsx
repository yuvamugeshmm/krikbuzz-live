import { useEffect, useRef, useState } from 'react';
import api, { getApiErrorMessage } from '../services/api';
import Alert from './Alert';
import Spinner from './Spinner';

const MAX_LENGTH = 300;

export default function ChatPanel({
  matchId = 'demo',
  messages,
  onMessageSent,
  connectionStatus,
  currentUserId,
}) {
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const listEndRef = useRef(null);

  useEffect(() => {
    listEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }, [messages.length]);

  const trimmedLength = text.trim().length;
  const canSend = trimmedLength > 0 && text.length <= MAX_LENGTH && !sending;

  async function handleSend(event) {
    event.preventDefault();
    if (!canSend) return;

    setSending(true);
    setError('');
    try {
      const { data } = await api.post(`/matches/${encodeURIComponent(matchId)}/chat`, {
        text: text.trim(),
      });
      if (data.message) {
        onMessageSent?.([data.message]);
      }
      setText('');
    } catch (err) {
      const status = err.response?.status;
      if (status === 429) {
        setError('Too many messages (max 5 in 10s). Please wait a few seconds and try again.');
      } else if (status === 422) {
        setError(getApiErrorMessage(err, 'Your message contains prohibited language.'));
      } else {
        setError(getApiErrorMessage(err, 'Could not send message.'));
      }
    } finally {
      setSending(false);
    }
  }

  return (
    <section
      aria-label="Live Fan Chat"
      className="flex flex-col rounded-2xl border border-navy-700/90 bg-navy-900/90 shadow-xl shadow-black/30"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-navy-800 px-4 py-3.5 sm:px-6">
        <div>
          <h2 className="font-display text-lg font-bold text-white">Live Fan Chat</h2>
          <p className="text-xs text-slate-400">Max 5 messages per 10s &middot; Filtered</p>
        </div>

        <span
          className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
            connectionStatus === 'live'
              ? 'border-pitch-500/40 bg-pitch-500/15 text-pitch-400'
              : 'border-amber-400/40 bg-amber-400/15 text-amber-300'
          }`}
        >
          <span
            className={`h-1.5 w-1.5 rounded-full ${
              connectionStatus === 'live' ? 'bg-pitch-400' : 'bg-amber-400'
            }`}
          />
          {connectionStatus === 'live' ? 'Live' : connectionStatus === 'reconnecting' ? 'Reconnecting' : 'Offline'}
        </span>
      </div>

      {/* Scrollable messages */}
      <div className="flex-1 space-y-3 p-4 sm:p-5">
        <div
          role="log"
          aria-live="polite"
          aria-relevant="additions"
          aria-label="Fan chat messages"
          className="max-h-[340px] min-h-[200px] space-y-2.5 overflow-y-auto pr-1"
        >
          {messages.length === 0 ? (
            <div className="flex h-[180px] flex-col items-center justify-center rounded-xl border border-dashed border-navy-700 bg-navy-950/60 px-4 text-center">
              <p className="font-display text-sm font-semibold text-white">
                Be the first to cheer!
              </p>
              <p className="mt-1 text-xs text-slate-400">
                Messages appear live for everyone watching this match.
              </p>
            </div>
          ) : (
            messages.map((msg) => {
              const isMine = msg.userId === currentUserId;
              const timeStr = msg.createdAt
                ? new Date(msg.createdAt).toLocaleTimeString([], {
                    hour: '2-digit',
                    minute: '2-digit',
                  })
                : '';

              return (
                <div
                  key={msg.id}
                  className={`rounded-xl border px-3.5 py-2.5 ${
                    isMine
                      ? 'border-pitch-500/35 bg-pitch-500/10'
                      : 'border-navy-800 bg-navy-950/75'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className={`font-semibold ${isMine ? 'text-pitch-400' : 'text-slate-200'}`}>
                      {msg.name} {isMine ? '(You)' : ''}
                    </span>
                    <span className="text-[10px] text-slate-500 tabular-nums">{timeStr}</span>
                  </div>
                  <p className="mt-1 break-words text-sm text-slate-100 leading-snug">
                    {msg.text}
                  </p>
                </div>
              );
            })
          )}
          <div ref={listEndRef} />
        </div>

        <Alert type="error" message={error} />

        <form onSubmit={handleSend} className="space-y-2 border-t border-navy-800 pt-3">
          <div className="flex gap-2">
            <input
              type="text"
              value={text}
              onChange={(e) => {
                setText(e.target.value);
                if (error) setError('');
              }}
              maxLength={MAX_LENGTH}
              placeholder="Write a message to fans..."
              aria-label="Chat message"
              className="min-w-0 flex-1 rounded-lg border border-navy-600 bg-navy-950 px-3.5 py-2 text-sm text-white placeholder-slate-500 outline-none transition focus:border-pitch-500 focus:ring-2 focus:ring-pitch-500/20"
            />
            <button
              type="submit"
              disabled={!canSend}
              className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-lg bg-pitch-500 px-4 py-2 text-sm font-semibold text-navy-950 transition hover:bg-pitch-400 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {sending && <Spinner />}
              Send
            </button>
          </div>
          <p className="text-right text-[10px] text-slate-500 tabular-nums">
            {text.length}/{MAX_LENGTH}
          </p>
        </form>
      </div>
    </section>
  );
}
