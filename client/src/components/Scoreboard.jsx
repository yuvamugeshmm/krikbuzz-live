const STATUS_CONFIG = {
  live: {
    label: 'Live',
    dotClass: 'bg-pitch-400 animate-pulse',
    pillClass: 'border-pitch-500/40 bg-pitch-500/15 text-pitch-400',
  },
  reconnecting: {
    label: 'Reconnecting',
    dotClass: 'bg-amber-400 animate-pulse',
    pillClass: 'border-amber-400/40 bg-amber-400/15 text-amber-300',
  },
  disconnected: {
    label: 'Disconnected',
    dotClass: 'bg-rose-400',
    pillClass: 'border-rose-500/40 bg-rose-500/15 text-rose-300',
  },
};

export default function Scoreboard({ match, connectionStatus }) {
  const status = STATUS_CONFIG[connectionStatus] || STATUS_CONFIG.disconnected;

  if (!match) return null;

  const isSecondInnings = match.innings === 2 && match.target !== null;
  const runsNeeded = isSecondInnings ? Math.max(0, match.target - match.totalRuns) : null;
  const ballsRemaining = isSecondInnings
    ? Math.max(0, (match.totalOvers || 5) * 6 - (match.legalBalls || 0))
    : null;

  return (
    <section
      aria-label="Live Cricket Scoreboard"
      className="scoreboard-grid overflow-hidden rounded-2xl border border-navy-700 bg-navy-900/95 shadow-2xl shadow-black/40"
    >
      {/* Header strip */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-navy-800 bg-navy-950/70 px-4 py-2.5 sm:px-5">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-display text-sm font-bold tracking-wide text-white">
            {match.name}
          </span>
          <span className="rounded bg-navy-800 px-2 py-0.5 text-[11px] font-medium uppercase tracking-wider text-slate-300">
            Innings {match.innings}
          </span>
          <span className="rounded bg-navy-800 px-2 py-0.5 text-[11px] font-medium text-slate-400 tabular-nums">
            Loop #{match.loopNumber}
          </span>
        </div>

        <span
          role="status"
          aria-live="polite"
          className={`inline-flex items-center gap-2 rounded-full border px-3 py-1 text-xs font-semibold ${status.pillClass}`}
        >
          <span className={`h-2 w-2 rounded-full ${status.dotClass}`} />
          {status.label}
        </span>
      </div>

      {/* Main Scoreboard */}
      <div className="p-4 sm:p-5">
        <div className="flex flex-col gap-4 xl:flex-row xl:items-center xl:justify-between">
          <div>
            <p className="text-[11px] font-medium uppercase tracking-[0.16em] text-slate-400">
              {match.teamA} <span className="text-navy-600 px-1">vs</span> {match.teamB}
            </p>
            <div className="mt-1.5 flex flex-wrap items-baseline gap-2.5">
              <h2 className="font-display text-xl font-bold text-pitch-400">
                {match.battingTeam}
              </h2>
              <span className="rounded bg-pitch-500/15 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-pitch-400">
                Batting
              </span>
            </div>

            <div className="mt-1.5 flex flex-wrap items-baseline gap-2.5 tabular-nums">
              <span className="font-display text-4xl font-bold tracking-tight text-white">
                {match.totalRuns}/{match.wickets}
              </span>
              <span className="font-display text-base sm:text-lg font-semibold text-slate-300">
                ({match.overs} / {match.totalOvers}.0 ov)
              </span>
            </div>

            {isSecondInnings && (
              <p className="mt-1.5 text-xs sm:text-sm font-medium text-amber-300 tabular-nums">
                Target {match.target} &middot; Need {runsNeeded} run
                {runsNeeded === 1 ? '' : 's'} from {ballsRemaining} ball
                {ballsRemaining === 1 ? '' : 's'}
              </p>
            )}

            {!isSecondInnings && match.lastResult && (
              <p className="mt-1.5 text-xs font-medium text-slate-400">
                Last loop result: <span className="text-slate-200">{match.lastResult}</span>
              </p>
            )}
          </div>

          {/* Metrics grid — 2x2 on very narrow 320px phones, 4-across on sm+ */}
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 sm:gap-2.5 xl:min-w-[320px]">
            <div className="rounded-xl border border-navy-700/90 bg-navy-950/80 p-2.5">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                Run Rate
              </p>
              <p className="mt-1 font-display text-base sm:text-lg font-bold text-white tabular-nums">
                {Number(match.runRate || 0).toFixed(2)}
              </p>
            </div>
            <div className="rounded-xl border border-navy-700/90 bg-navy-950/80 p-2.5">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                Overs
              </p>
              <p className="mt-1 font-display text-base sm:text-lg font-bold text-white tabular-nums">
                {match.overs}
              </p>
            </div>
            <div className="rounded-xl border border-navy-700/90 bg-navy-950/80 p-2.5">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                Target
              </p>
              <p className="mt-1 font-display text-base sm:text-lg font-bold text-amber-300 tabular-nums">
                {match.target ?? '—'}
              </p>
            </div>
            <div className="rounded-xl border border-navy-700/90 bg-navy-950/80 p-2.5">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                Status
              </p>
              <p className="mt-1 font-display text-xs sm:text-sm font-bold uppercase text-pitch-400">
                {match.status}
              </p>
            </div>
          </div>
        </div>

        {/* Active players strip */}
        <div className="mt-4 grid gap-2.5 border-t border-navy-800 pt-3.5 text-xs sm:grid-cols-3">
          <div className="flex items-center justify-between gap-2 rounded-lg border border-navy-800 bg-navy-950/60 px-3 py-2">
            <span className="text-slate-400">Striker</span>
            <span className="flex items-center gap-2 font-semibold text-white">
              <span>{match.currentStriker} *</span>
              <span className="rounded bg-pitch-500/15 px-1.5 py-0.5 font-display text-xs font-bold text-pitch-400 tabular-nums">
                {match.strikerRuns ?? 0} ({match.strikerBalls ?? 0})
              </span>
            </span>
          </div>
          <div className="flex items-center justify-between gap-2 rounded-lg border border-navy-800 bg-navy-950/60 px-3 py-2">
            <span className="text-slate-400">Non-Striker</span>
            <span className="flex items-center gap-2 font-semibold text-slate-200">
              <span>{match.currentNonStriker}</span>
              <span className="rounded bg-navy-800 px-1.5 py-0.5 font-display text-xs font-bold text-slate-200 tabular-nums">
                {match.nonStrikerRuns ?? 0} ({match.nonStrikerBalls ?? 0})
              </span>
            </span>
          </div>
          <div className="flex items-center justify-between gap-2 rounded-lg border border-navy-800 bg-navy-950/60 px-3 py-2">
            <span className="shrink-0 text-slate-400">Bowling</span>
            <span className="truncate font-semibold text-pitch-400">{match.currentBowler}</span>
          </div>
        </div>
      </div>
    </section>
  );
}
