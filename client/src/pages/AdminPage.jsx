import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import api, { getApiErrorMessage } from '../services/api';
import Alert from '../components/Alert';
import Spinner from '../components/Spinner';

const FUTURE_ADMIN_TOOLS = [
  {
    title: 'Match Creation & Toss Setup',
    phase: 'Day 2+',
    description: 'Create fixtures, teams, overs, and manage match status.',
  },
  {
    title: 'Ball-by-Ball Simulator Controls',
    phase: 'Day 2+',
    description: 'Start, pause, and broadcast live cricket ball events over WebSockets.',
  },
  {
    title: 'Chat & Prediction Moderation',
    phase: 'Future Phase',
    description: 'Review flagged messages and manage prediction windows.',
  },
];

export default function AdminPage() {
  const { user } = useAuth();
  const [status, setStatus] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;

    async function verifyAdminApi() {
      try {
        const { data } = await api.get('/admin/status');
        if (active) setStatus(data);
      } catch (err) {
        if (active) setError(getApiErrorMessage(err, 'Could not verify admin status.'));
      } finally {
        if (active) setLoading(false);
      }
    }

    verifyAdminApi();
    return () => {
      active = false;
    };
  }, []);

  return (
    <main className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-6 sm:py-12">
      <section className="scoreboard-grid rounded-2xl border border-amber-500/40 bg-navy-900/90 p-6 sm:p-8 shadow-2xl shadow-black/40">
        <div className="flex flex-col gap-6 md:flex-row md:items-center md:justify-between">
          <div>
            <span className="inline-flex items-center gap-2 rounded-full border border-amber-400/40 bg-amber-400/10 px-3 py-1 text-xs font-semibold uppercase tracking-wider text-amber-300">
              <span className="h-2 w-2 rounded-full bg-amber-400" />
              Admin Control Panel
            </span>
            <h1 className="mt-4 font-display text-3xl sm:text-4xl font-bold text-white">
              Welcome, <span className="text-amber-300">{user?.name}</span>
            </h1>
            <p className="mt-2 max-w-xl text-sm sm:text-base text-slate-300">
              You are authenticated with verified <strong className="text-white">ADMIN</strong>{' '}
              privileges from MongoDB Atlas (<code className="text-pitch-400">krikbuzz_live</code>).
            </p>
          </div>

          <div className="rounded-xl border border-navy-700 bg-navy-950/80 p-4 sm:min-w-[260px]">
            <p className="text-[11px] font-medium uppercase tracking-wider text-slate-400">
              Live Backend Verification
            </p>
            {loading ? (
              <div className="mt-2 flex items-center gap-2 text-sm text-slate-300">
                <Spinner /> Checking <code>/api/admin/status</code>...
              </div>
            ) : error ? (
              <div className="mt-2">
                <Alert message={error} />
              </div>
            ) : (
              <div className="mt-2 space-y-1">
                <p className="font-display text-lg font-bold text-pitch-400">
                  {status?.message}
                </p>
                <p className="text-xs text-slate-400">
                  Verified role:{' '}
                  <span className="font-semibold uppercase text-amber-300">
                    {status?.role}
                  </span>
                </p>
              </div>
            )}
          </div>
        </div>

        <div className="mt-6 flex flex-wrap items-center gap-3 border-t border-navy-800 pt-5">
          <Link
            to="/"
            className="rounded-lg border border-navy-600 bg-navy-800 px-4 py-2 text-xs sm:text-sm font-medium text-slate-200 hover:border-pitch-500/60 hover:text-pitch-400 transition-colors"
          >
            View Fan Dashboard
          </Link>
        </div>
      </section>

      <section className="mt-8">
        <h2 className="mb-4 font-display text-xl font-bold text-white">
          Admin Tools (Planned for Next Days)
        </h2>
        <div className="grid gap-4 md:grid-cols-3">
          {FUTURE_ADMIN_TOOLS.map((tool) => (
            <article
              key={tool.title}
              className="rounded-xl border border-navy-700/80 bg-navy-900/70 p-5"
            >
              <span className="inline-block rounded bg-amber-400/10 px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-amber-300">
                {tool.phase}
              </span>
              <h3 className="mt-3 font-display text-base font-bold text-white">
                {tool.title}
              </h3>
              <p className="mt-1.5 text-sm text-slate-400 leading-relaxed">
                {tool.description}
              </p>
            </article>
          ))}
        </div>
      </section>
    </main>
  );
}
