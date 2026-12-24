import { useCallback, useEffect, useState } from 'react';
import api, { getApiErrorMessage } from '../services/api';
import Alert from './Alert';
import Spinner from './Spinner';

const BUCKETS = [
  { value: '0-5', label: '0–5 runs', hint: 'Tight over' },
  { value: '6-10', label: '6–10 runs', hint: 'Balanced over' },
  { value: '11+', label: '11+ runs', hint: 'Big hitting' },
];

const RESULT_BADGES = {
  exact: { label: 'Exact (+10 pts)', className: 'bg-pitch-500/20 text-pitch-400 border-pitch-500/40' },
  neighbour: { label: 'Neighbour (+3 pts)', className: 'bg-amber-400/20 text-amber-300 border-amber-400/40' },
  incorrect: { label: 'Incorrect (0 pts)', className: 'bg-rose-500/15 text-rose-300 border-rose-500/40' },
  pending: { label: 'Pending result', className: 'bg-navy-800 text-slate-300 border-navy-600' },
};

export default function PredictionPanel({ matchId = 'demo', match, lastScoredEvent, onScored }) {
  const [status, setStatus] = useState(null);
  const [selectedBucket, setSelectedBucket] = useState('');
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const loadStatus = useCallback(async () => {
    try {
      const { data } = await api.get(`/matches/${encodeURIComponent(matchId)}/predictions`);
      setStatus(data);
      setError('');
    } catch (err) {
      setError(getApiErrorMessage(err, 'Could not load prediction status.'));
    } finally {
      setLoading(false);
    }
  }, [matchId]);

  useEffect(() => {
    loadStatus();
  }, [loadStatus, match?.innings, match?.loopNumber, match?.legalBalls === 0, match?.overs]);

  // Refresh immediately when the backend finishes scoring an over.
  useEffect(() => {
    if (!lastScoredEvent) return;
    loadStatus();
    onScored?.();
  }, [lastScoredEvent, loadStatus, onScored]);

  const openOver = status?.openOver ?? null;
  const currentInnings = status?.innings ?? match?.innings ?? 1;

  const existingForOpenOver = (status?.myPredictions || []).find(
    (pred) => pred.innings === currentInnings && pred.over === openOver
  );

  const isPredictionLocked = Boolean(status?.isLocked) || openOver === null;
  const canSubmit = !isPredictionLocked && !existingForOpenOver && Boolean(selectedBucket) && !submitting;

  async function handleSubmit(event) {
    event.preventDefault();
    if (!canSubmit) return;

    setSubmitting(true);
    setError('');
    setSuccess('');
    try {
      await api.post(`/matches/${encodeURIComponent(matchId)}/predictions`, {
        innings: currentInnings,
        over: openOver,
        bucket: selectedBucket,
      });
      setSuccess(`Prediction saved for Innings ${currentInnings}, Over ${openOver}: ${selectedBucket} runs.`);
      setSelectedBucket('');
      await loadStatus();
    } catch (err) {
      setError(getApiErrorMessage(err, 'Could not submit prediction.'));
      await loadStatus();
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <section
      aria-label="Over predictions"
      className="rounded-2xl border border-navy-700/90 bg-navy-900/90 shadow-xl shadow-black/30"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-navy-800 px-4 py-3.5 sm:px-6">
        <div>
          <h2 className="font-display text-lg font-bold text-white">Predict Next Over</h2>
          <p className="text-xs text-slate-400">
            Exact = <span className="text-pitch-400 font-semibold">10 pts</span> &middot;
            Neighbour = <span className="text-amber-300 font-semibold">3 pts</span> &middot;
            Wrong = 0 pts
          </p>
        </div>

        <span
          className={`rounded-full border px-3 py-1 text-[11px] font-semibold uppercase tracking-wider ${
            isPredictionLocked
              ? 'border-rose-500/40 bg-rose-500/15 text-rose-300'
              : 'border-pitch-500/40 bg-pitch-500/15 text-pitch-400'
          }`}
        >
          {isPredictionLocked ? 'Prediction Locked' : `Open: Over ${openOver}`}
        </span>
      </div>

      <div className="space-y-4 p-4 sm:p-6">
        {loading ? (
          <div className="flex items-center justify-center gap-2 py-8 text-sm text-slate-300">
            <Spinner /> Loading predictions...
          </div>
        ) : (
          <>
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-navy-800 bg-navy-950/70 px-3.5 py-2.5 text-xs">
              <span className="font-medium text-slate-300">
                {status?.matchName || match?.name || 'Krikbuzz Demo'}
              </span>
              <span className="text-slate-400 tabular-nums">
                Innings <strong className="text-white">{currentInnings}</strong> &middot;
                {openOver ? (
                  <>
                    {' '}Upcoming <strong className="text-pitch-400">Over {openOver}</strong>
                  </>
                ) : (
                  <strong className="text-rose-300"> Final over in progress</strong>
                )}
              </span>
            </div>

            <Alert type="error" message={error} />
            <Alert type="success" message={success} />

            {existingForOpenOver ? (
              <div className="rounded-xl border border-pitch-500/40 bg-pitch-500/10 p-4">
                <p className="text-xs font-semibold uppercase tracking-wider text-pitch-400">
                  Prediction Submitted
                </p>
                <p className="mt-1 font-display text-xl font-bold text-white">
                  {existingForOpenOver.bucket} runs
                  <span className="ml-2 text-sm font-normal text-slate-300">
                    (Innings {existingForOpenOver.innings}, Over {existingForOpenOver.over})
                  </span>
                </p>
                <p className="mt-1 text-xs text-slate-300">
                  Points are awarded automatically once Over {existingForOpenOver.over} finishes.
                </p>
              </div>
            ) : isPredictionLocked ? (
              <div className="rounded-xl border border-dashed border-rose-500/40 bg-rose-500/5 p-4 text-center">
                <p className="font-display text-sm font-bold text-rose-300">
                  Prediction Locked
                </p>
                <p className="mt-1 text-xs text-slate-400">
                  No upcoming overs remain in Innings {currentInnings}. Predictions reopen when the next innings begins.
                </p>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="space-y-3">
                <div className="grid grid-cols-3 gap-2.5">
                  {BUCKETS.map((bucket) => {
                    const isSelected = selectedBucket === bucket.value;
                    return (
                      <button
                        key={bucket.value}
                        type="button"
                        onClick={() => {
                          setSelectedBucket(bucket.value);
                          setError('');
                        }}
                        className={`rounded-xl border px-2 py-3 text-center transition ${
                          isSelected
                            ? 'border-pitch-400 bg-pitch-500/20 text-white shadow-md shadow-pitch-500/15'
                            : 'border-navy-700 bg-navy-950/70 text-slate-300 hover:border-navy-500 hover:text-white'
                        }`}
                      >
                        <span className="block font-display text-base font-bold tabular-nums">
                          {bucket.label}
                        </span>
                        <span className="mt-0.5 block text-[10px] text-slate-400">
                          {bucket.hint}
                        </span>
                      </button>
                    );
                  })}
                </div>

                <button
                  type="submit"
                  disabled={!canSubmit}
                  className="flex w-full items-center justify-center gap-2 rounded-lg bg-pitch-500 px-4 py-2.5 text-sm font-semibold text-navy-950 shadow-lg shadow-pitch-500/20 transition hover:bg-pitch-400 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {submitting && <Spinner />}
                  {submitting
                    ? 'Submitting...'
                    : selectedBucket
                      ? `Submit "${selectedBucket}" for Over ${openOver}`
                      : `Select a bucket for Over ${openOver}`}
                </button>
              </form>
            )}

            {/* Current loop / recent scored predictions */}
            <div>
              <h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-400">
                Your Recent Predictions
              </h3>
              {(status?.myPredictions || []).length === 0 && (status?.recentScored || []).length === 0 ? (
                <p className="rounded-lg border border-dashed border-navy-800 px-3 py-4 text-center text-xs text-slate-500">
                  No predictions yet. Pick a bucket for the next over!
                </p>
              ) : (
                <ul className="max-h-52 space-y-2 overflow-y-auto pr-1">
                  {(() => {
                    const seenIds = new Set();
                    const combined = [...(status?.myPredictions || []), ...(status?.recentScored || [])]
                      .filter((item) => {
                        if (seenIds.has(item.id)) return false;
                        seenIds.add(item.id);
                        return true;
                      })
                      .slice(0, 6);

                    return combined.map((pred) => {
                      const badge = RESULT_BADGES[pred.result] || RESULT_BADGES.pending;
                      return (
                        <li
                          key={pred.id}
                          className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-navy-800 bg-navy-950/60 px-3 py-2 text-xs"
                        >
                          <div className="tabular-nums">
                            <span className="font-semibold text-white">
                              Loop #{pred.loopNumber} &middot; Inn {pred.innings} &middot; Over {pred.over}
                            </span>
                            <span className="ml-2 text-slate-400">
                              Picked <strong className="text-slate-200">{pred.bucket}</strong>
                              {pred.isScored && pred.actualRuns !== null && (
                                <> &middot; Actual <strong className="text-white">{pred.actualRuns}</strong></>
                              )}
                            </span>
                          </div>
                          <span className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${badge.className}`}>
                            {badge.label}
                          </span>
                        </li>
                      );
                    });
                  })()}
                </ul>
              )}
            </div>
          </>
        )}
      </div>
    </section>
  );
}
