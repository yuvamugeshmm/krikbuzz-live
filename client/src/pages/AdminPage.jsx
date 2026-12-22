import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import api, { getApiErrorMessage } from '../services/api';
import { useMatchSocket } from '../hooks/useMatchSocket';
import Scoreboard from '../components/Scoreboard';
import MatchWinnerOverlay from '../components/MatchWinnerOverlay';
import Alert from '../components/Alert';
import Spinner from '../components/Spinner';

const FUTURE_ADMIN_TOOLS = [
  {
    title: 'Match Creation & Toss Setup',
    phase: 'Future Phase',
    description: 'Create custom fixtures, teams, overs, and manage match status.',
  },
  {
    title: 'Chat & Prediction Moderation',
    phase: 'Future Phase',
    description: 'Review flagged messages and manage prediction windows.',
  },
  {
    title: 'AI Commentary Controls',
    phase: 'Future Phase',
    description: 'Toggle AI-generated commentary and match Q&A moderation.',
  },
];

export default function AdminPage() {
  const { user } = useAuth();
  const { match, connectionStatus, matchWinner, dismissWinner } = useMatchSocket('demo');
  const [status, setStatus] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [simulating, setSimulating] = useState(false);
  const [simMessage, setSimMessage] = useState('');
  const [simError, setSimError] = useState('');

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

  async function handleSimulateBall() {
    setSimulating(true);
    setSimError('');
    setSimMessage('');
    try {
      const { data } = await api.post('/matches/demo/simulate');
      setSimMessage(
        `Bowled seq #${data.ball.seq}: ${data.ball.commentary}`
      );
    } catch (err) {
      setSimError(getApiErrorMessage(err, 'Failed to simulate a delivery.'));
    } finally {
      setSimulating(false);
    }
  }

  return (
    <main className="mx-auto w-full max-w-6xl space-y-6 px-4 py-8 sm:px-6 sm:py-10">
      <MatchWinnerOverlay winner={matchWinner} onDismiss={dismissWinner} />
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
              Authenticated with verified <strong className="text-white">ADMIN</strong>{' '}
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

        {/* Day 2 Manual Simulation Control */}
        <div className="mt-6 flex flex-wrap items-center gap-3 border-t border-navy-800 pt-5">
          <button
            type="button"
            onClick={handleSimulateBall}
            disabled={simulating}
            className="inline-flex items-center gap-2 rounded-lg bg-amber-400 px-4 py-2.5 text-sm font-semibold text-navy-950 shadow-lg shadow-amber-500/20 transition hover:bg-amber-300 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {simulating && <Spinner />}
            {simulating ? 'Bowling delivery...' : 'Simulate Next Ball'}
          </button>

          <Link
            to="/"
            className="rounded-lg border border-navy-600 bg-navy-800 px-4 py-2.5 text-sm font-medium text-slate-200 hover:border-pitch-500/60 hover:text-pitch-400 transition-colors"
          >
            Open Live Scoreboard
          </Link>
        </div>

        {simMessage && (
          <div className="mt-4">
            <Alert type="success" message={simMessage} />
          </div>
        )}
        {simError && (
          <div className="mt-4">
            <Alert type="error" message={simError} />
          </div>
        )}
      </section>

      {match && <Scoreboard match={match} connectionStatus={connectionStatus} />}

      <section>
        <h2 className="mb-4 font-display text-xl font-bold text-white">
          Upcoming Admin Tools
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
