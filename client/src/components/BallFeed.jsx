import Spinner from './Spinner';
import Alert from './Alert';

function getBallBadge(ball) {
  if (ball.isWicket) {
    return {
      label: 'W',
      title: `Wicket (${ball.wicketType || 'out'})`,
      className: 'bg-rose-500 text-white border-rose-400 shadow-rose-500/30',
    };
  }
  if (ball.extraType === 'wide') {
    return {
      label: 'WD',
      title: `Wide (+${ball.extras})`,
      className: 'bg-amber-400/20 text-amber-300 border-amber-400/50',
    };
  }
  if (ball.extraType === 'noball') {
    return {
      label: 'NB',
      title: `No-ball (+${ball.totalRuns})`,
      className: 'bg-orange-500/20 text-orange-300 border-orange-400/50',
    };
  }
  if (ball.extraType === 'bye') {
    return {
      label: 'B',
      title: `Bye (+${ball.extras})`,
      className: 'bg-violet-500/20 text-violet-300 border-violet-400/50',
    };
  }
  if (ball.extraType === 'legbye') {
    return {
      label: 'LB',
      title: `Leg bye (+${ball.extras})`,
      className: 'bg-violet-500/20 text-violet-300 border-violet-400/50',
    };
  }
  if (ball.runs === 6) {
    return {
      label: '6',
      title: 'Six!',
      className: 'bg-pitch-500 text-navy-950 border-pitch-400 shadow-pitch-500/30',
    };
  }
  if (ball.runs === 4) {
    return {
      label: '4',
      title: 'Four!',
      className: 'bg-sky-500 text-navy-950 border-sky-400 shadow-sky-500/30',
    };
  }
  if (ball.totalRuns === 0) {
    return {
      label: '•',
      title: 'Dot ball',
      className: 'bg-navy-800 text-slate-400 border-navy-600',
    };
  }
  return {
    label: String(ball.totalRuns),
    title: `${ball.totalRuns} run${ball.totalRuns === 1 ? '' : 's'}`,
    className: 'bg-navy-700 text-slate-100 border-navy-600',
  };
}

export default function BallFeed({ balls, loading, error, lastSeq }) {
  return (
    <section
      aria-label="Ball-by-ball commentary"
      className="rounded-2xl border border-navy-700/90 bg-navy-900/90 shadow-xl shadow-black/30"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-navy-800 px-4 py-3.5 sm:px-6">
        <div>
          <h2 className="font-display text-lg font-bold text-white">Ball-by-Ball Feed</h2>
          <p className="text-xs text-slate-400">
            Real-time deliveries synced with sequence replay
          </p>
        </div>
        <span className="rounded-full border border-navy-700 bg-navy-950 px-3 py-1 text-[11px] font-semibold text-slate-300 tabular-nums">
          Latest Seq: #{lastSeq || 0}
        </span>
      </div>

      <div className="p-4 sm:p-6">
        {error && (
          <div className="mb-4">
            <Alert message={error} />
          </div>
        )}

        {loading ? (
          <div className="flex flex-col items-center justify-center gap-3 py-12 text-slate-300">
            <Spinner size="lg" className="text-pitch-400" />
            <p className="text-sm">Loading live deliveries...</p>
          </div>
        ) : balls.length === 0 ? (
          <div className="rounded-xl border border-dashed border-navy-700 bg-navy-950/60 px-4 py-10 text-center">
            <p className="font-display text-base font-semibold text-white">
              Waiting for the next delivery...
            </p>
            <p className="mt-1 text-sm text-slate-400">
              The automatic simulator bowls a new ball every 3 seconds.
            </p>
          </div>
        ) : (
          <ul className="max-h-[460px] space-y-2.5 overflow-y-auto pr-1">
            {balls.map((ball) => {
              const badge = getBallBadge(ball);
              return (
                <li
                  key={ball.seq}
                  className="flex items-start gap-3 rounded-xl border border-navy-800 bg-navy-950/70 p-3 transition hover:border-navy-600"
                >
                  {/* Over & Ball */}
                  <div className="flex min-w-[46px] flex-col items-center pt-0.5 tabular-nums">
                    <span className="font-display text-sm font-bold text-slate-200">
                      {ball.overNumber}.{ball.ballNumber}
                    </span>
                    <span className="text-[10px] text-slate-500">#{ball.seq}</span>
                  </div>

                  {/* Event badge */}
                  <span
                    title={badge.title}
                    aria-label={badge.title}
                    className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full border font-display text-xs font-bold shadow-sm ${badge.className}`}
                  >
                    {badge.label}
                  </span>

                  {/* Details */}
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs">
                      <span className="font-semibold text-white">{ball.bowler}</span>
                      <span className="text-slate-500">to</span>
                      <span className="font-semibold text-pitch-400">{ball.batter}</span>
                      {ball.extras > 0 && ball.extraType && (
                        <span className="rounded bg-navy-800 px-1.5 py-0.5 text-[10px] font-medium uppercase text-amber-300">
                          {ball.extraType} +{ball.extras}
                        </span>
                      )}
                      {ball.isWicket && ball.wicketType && (
                        <span className="rounded bg-rose-500/20 px-1.5 py-0.5 text-[10px] font-semibold uppercase text-rose-300">
                          {ball.wicketType}
                        </span>
                      )}
                    </div>
                    <p className="mt-1 text-sm text-slate-300 leading-snug">
                      {ball.commentary}
                      {ball.commentarySource === 'gemini' && (
                        <span className="ml-2 inline-block rounded border border-sky-400/30 bg-sky-400/10 px-1.5 py-0.5 align-middle text-[9px] font-semibold uppercase tracking-wider text-sky-300">
                          AI
                        </span>
                      )}
                    </p>
                  </div>

                  {/* Score after ball */}
                  {ball.scoreAfter && (
                    <div className="hidden shrink-0 text-right sm:block tabular-nums">
                      <span className="block font-display text-sm font-bold text-white">
                        {ball.scoreAfter.totalRuns}/{ball.scoreAfter.wickets}
                      </span>
                      <span className="block text-[10px] text-slate-500">
                        Inn {ball.scoreAfter.innings} &middot; {ball.scoreAfter.overs} ov
                      </span>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </section>
  );
}
