import Spinner from './Spinner';
import Alert from './Alert';

function getRankStyle(rank) {
  if (rank === 1) return 'border-amber-400/50 bg-amber-400/10 text-amber-300';
  if (rank === 2) return 'border-slate-300/40 bg-slate-300/10 text-slate-200';
  if (rank === 3) return 'border-orange-400/40 bg-orange-500/10 text-orange-300';
  return 'border-navy-700 bg-navy-950 text-slate-400';
}

export default function LeaderboardPanel({
  leaderboard,
  loading,
  error,
  currentUserId,
  onRefresh,
}) {
  const myEntry = (leaderboard || []).find((entry) => entry.userId === currentUserId);

  return (
    <section
      aria-label="Prediction Leaderboard"
      className="rounded-2xl border border-navy-700/90 bg-navy-900/90 shadow-xl shadow-black/30"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-navy-800 px-4 py-3.5 sm:px-6">
        <div>
          <h2 className="font-display text-lg font-bold text-white">Leaderboard</h2>
          <p className="text-xs text-slate-400">
            Live prediction rankings across all fans
          </p>
        </div>

        <button
          type="button"
          onClick={onRefresh}
          disabled={loading}
          className="rounded-lg border border-navy-600 bg-navy-800 px-3 py-1.5 text-xs font-medium text-slate-200 hover:border-pitch-500/60 hover:text-pitch-400 transition disabled:opacity-50"
        >
          {loading ? 'Refreshing...' : 'Refresh'}
        </button>
      </div>

      <div className="space-y-4 p-4 sm:p-6">
        {myEntry && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-pitch-500/40 bg-pitch-500/10 px-3.5 py-2.5 text-xs">
            <span className="font-medium text-pitch-400">
              Your Position: <strong className="text-white">#{myEntry.rank}</strong>
            </span>
            <span className="text-slate-200 tabular-nums">
              <strong className="text-white">{myEntry.points}</strong> pts &middot;{' '}
              {myEntry.correctPredictions}/{myEntry.totalPredictions} exact
            </span>
          </div>
        )}

        {error && <Alert type="error" message={error} />}

        {loading && (!leaderboard || leaderboard.length === 0) ? (
          <div className="flex items-center justify-center gap-2 py-8 text-sm text-slate-300">
            <Spinner /> Loading leaderboard...
          </div>
        ) : !leaderboard || leaderboard.length === 0 ? (
          <div className="rounded-xl border border-dashed border-navy-700 bg-navy-950/60 px-4 py-8 text-center">
            <p className="font-display text-sm font-semibold text-white">
              No predictions scored yet
            </p>
            <p className="mt-1 text-xs text-slate-400">
              Submit a prediction for the next over to claim #1!
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[290px] text-left text-sm">
              <thead>
                <tr className="border-b border-navy-800 text-[11px] uppercase tracking-wider text-slate-400">
                  <th className="pb-2.5 pr-2">Rank</th>
                  <th className="pb-2.5 pr-2">Fan</th>
                  <th className="pb-2.5 pr-2 text-right">Exact</th>
                  <th className="pb-2.5 pr-2 text-right">Total</th>
                  <th className="pb-2.5 text-right">Points</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-navy-800/70">
                {leaderboard.map((row) => {
                  const isMe = row.userId === currentUserId;
                  return (
                    <tr
                      key={row.userId}
                      className={isMe ? 'bg-pitch-500/10' : 'hover:bg-navy-950/50'}
                    >
                      <td className="py-2.5 pr-2">
                        <span
                          className={`inline-flex h-7 w-7 items-center justify-center rounded-full border font-display text-xs font-bold tabular-nums ${getRankStyle(row.rank)}`}
                        >
                          {row.rank}
                        </span>
                      </td>
                      <td className="py-2.5 pr-2 font-medium text-white">
                        {row.name}
                        {isMe && (
                          <span className="ml-2 rounded bg-pitch-500/20 px-1.5 py-0.5 text-[10px] font-semibold uppercase text-pitch-400">
                            You
                          </span>
                        )}
                      </td>
                      <td className="py-2.5 pr-2 text-right text-slate-300 tabular-nums">
                        {row.correctPredictions}
                      </td>
                      <td className="py-2.5 pr-2 text-right text-slate-400 tabular-nums">
                        {row.totalPredictions}
                      </td>
                      <td className="py-2.5 text-right font-display font-bold text-pitch-400 tabular-nums">
                        {row.points}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </section>
  );
}
