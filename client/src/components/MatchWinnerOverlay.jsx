import { useEffect } from 'react';

export default function MatchWinnerOverlay({ winner, onDismiss }) {
  useEffect(() => {
    if (!winner) return undefined;

    const timer = setTimeout(() => {
      onDismiss?.();
    }, 3000);

    function handleKeyDown(event) {
      if (event.key === 'Escape') {
        onDismiss?.();
      }
    }

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      clearTimeout(timer);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [winner, onDismiss]);

  if (!winner) return null;

  const isTie = !winner.winningTeam;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Match finished"
      onClick={onDismiss}
      className="fixed inset-0 z-50 flex cursor-pointer items-center justify-center bg-navy-950/95 p-4 backdrop-blur-md"
    >
      <div className="scoreboard-grid relative w-full max-w-xl overflow-hidden rounded-3xl border border-amber-400/50 bg-gradient-to-b from-navy-800/95 via-navy-900/95 to-navy-950/95 p-8 text-center shadow-2xl shadow-amber-500/15 sm:p-12">
        <div
          aria-hidden="true"
          className="mx-auto mb-5 flex h-20 w-20 items-center justify-center rounded-full border border-amber-400/50 bg-amber-400/15 text-4xl shadow-lg shadow-amber-500/20"
        >
          {isTie ? '🤝' : '🏆'}
        </div>

        <span className="inline-flex items-center gap-2 rounded-full border border-pitch-500/40 bg-pitch-500/15 px-3.5 py-1 text-xs font-semibold uppercase tracking-[0.2em] text-pitch-400">
          Match Finished
        </span>

        <h2 className="mt-5 font-display text-3xl font-bold tracking-tight text-white sm:text-5xl">
          {isTie ? 'Match Tied!' : winner.winningTeam}
        </h2>

        {!isTie && (
          <p className="mt-2 font-display text-lg font-semibold uppercase tracking-[0.18em] text-amber-300">
            Champions
          </p>
        )}

        <p className="mt-4 text-base text-slate-200 sm:text-lg">
          {winner.resultSummary}
        </p>

        <p className="mt-6 text-xs uppercase tracking-[0.16em] text-slate-400">
          Starting Loop #{winner.nextLoop} shortly &middot; Tap anywhere to dismiss
        </p>

        {/* 3-second countdown bar */}
        <div className="mt-5 h-1.5 w-full overflow-hidden rounded-full bg-navy-800">
          <div
            key={winner.seq}
            className="animate-winner-timer h-full rounded-full bg-gradient-to-r from-pitch-400 via-amber-300 to-pitch-500"
          />
        </div>
      </div>
    </div>
  );
}
