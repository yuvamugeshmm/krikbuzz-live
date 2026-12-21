import { useAuth } from '../context/AuthContext';

const UPCOMING_MODULES = [
  {
    title: 'Live Scoreboard & Ball Simulator',
    phase: 'Coming in Next Phase',
    description: 'Real-time overs, run rate, wickets, and ball-by-ball commentary stream.',
  },
  {
    title: 'Match Predictions & Leaderboard',
    phase: 'Coming Soon',
    description: 'Pick over winners and match results to climb the fan leaderboard.',
  },
  {
    title: 'Fan Chat & AI Match Q&A',
    phase: 'Coming Soon',
    description: 'Discuss every boundary with fans and ask AI questions about match stats.',
  },
];

export default function HomePage() {
  const { user } = useAuth();

  const joinedDate = user?.createdAt
    ? new Date(user.createdAt).toLocaleDateString(undefined, {
        year: 'numeric',
        month: 'short',
        day: 'numeric',
      })
    : 'Today';

  return (
    <main className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-6 sm:py-12">
      {/* Welcome Banner — Scoreboard style */}
      <section className="scoreboard-grid relative overflow-hidden rounded-2xl border border-navy-700 bg-navy-900/90 p-6 sm:p-8 shadow-2xl shadow-black/40">
        <div className="flex flex-col gap-6 md:flex-row md:items-center md:justify-between">
          <div>
            <span className="inline-flex items-center gap-2 rounded-full border border-pitch-500/30 bg-pitch-500/10 px-3 py-1 text-xs font-semibold uppercase tracking-wider text-pitch-400">
              <span className="h-2 w-2 rounded-full bg-pitch-400" />
              Day 1 Match Centre Ready
            </span>
            <h1 className="mt-4 font-display text-3xl sm:text-4xl font-bold tracking-tight text-white">
              Welcome, <span className="text-pitch-400">{user?.name}</span>
            </h1>
            <p className="mt-2 max-w-xl text-sm sm:text-base text-slate-300">
              You are signed in to <strong className="text-white">KRIKBUZZ LIVE</strong>.
              Your account is authenticated and connected to the match centre backend.
            </p>
          </div>

          {/* Account Summary Scoreboard Tile */}
          <div className="grid grid-cols-2 gap-3 sm:min-w-[260px]">
            <div className="rounded-xl border border-navy-700 bg-navy-950/80 p-3.5">
              <p className="text-[11px] font-medium uppercase tracking-wider text-slate-400">
                Role
              </p>
              <p className="mt-1 font-display text-lg font-bold uppercase text-pitch-400">
                {user?.role}
              </p>
            </div>
            <div className="rounded-xl border border-navy-700 bg-navy-950/80 p-3.5">
              <p className="text-[11px] font-medium uppercase tracking-wider text-slate-400">
                Member Since
              </p>
              <p className="mt-1 font-display text-base font-bold text-white tabular-nums">
                {joinedDate}
              </p>
            </div>
            <div className="col-span-2 rounded-xl border border-navy-700 bg-navy-950/80 p-3.5">
              <p className="text-[11px] font-medium uppercase tracking-wider text-slate-400">
                Signed-in Email
              </p>
              <p className="mt-1 truncate text-sm font-medium text-slate-100">
                {user?.email}
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Upcoming Live Matches Placeholder */}
      <section className="mt-8">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="font-display text-xl font-bold text-white">
            Upcoming Live Matches
          </h2>
          <span className="rounded-full border border-amber-400/30 bg-amber-400/10 px-2.5 py-0.5 text-xs font-medium text-amber-300">
            Schedule Pending
          </span>
        </div>

        <div className="rounded-2xl border border-dashed border-navy-600 bg-navy-900/60 p-6 sm:p-8 text-center">
          <div className="mx-auto flex max-w-md flex-col items-center">
            <div className="flex items-center gap-4 text-navy-600 font-display text-2xl font-bold tabular-nums">
              <span className="rounded-lg border border-navy-700 bg-navy-950 px-3 py-1.5 text-slate-400">
                TBD
              </span>
              <span className="text-xs uppercase tracking-[0.2em] text-pitch-400">VS</span>
              <span className="rounded-lg border border-navy-700 bg-navy-950 px-3 py-1.5 text-slate-400">
                TBD
              </span>
            </div>
            <h3 className="mt-4 font-display text-lg font-semibold text-white">
              No live matches on Day 1
            </h3>
            <p className="mt-1.5 text-sm text-slate-400">
              Live match fixtures, ball-by-ball updates, and WebSocket scoreboards will
              appear here in upcoming phases.
            </p>
          </div>
        </div>
      </section>

      {/* Roadmap Preview */}
      <section className="mt-8 grid gap-4 md:grid-cols-3">
        {UPCOMING_MODULES.map((item) => (
          <article
            key={item.title}
            className="rounded-xl border border-navy-700/80 bg-navy-900/70 p-5"
          >
            <span className="inline-block rounded bg-navy-800 px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-slate-300">
              {item.phase}
            </span>
            <h3 className="mt-3 font-display text-base font-bold text-white">
              {item.title}
            </h3>
            <p className="mt-1.5 text-sm text-slate-400 leading-relaxed">
              {item.description}
            </p>
          </article>
        ))}
      </section>
    </main>
  );
}
