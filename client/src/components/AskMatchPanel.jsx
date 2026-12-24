import { useState } from 'react';
import api, { getApiErrorMessage } from '../services/api';
import Alert from './Alert';
import Spinner from './Spinner';

const SAMPLE_QUESTIONS = [
  'Current score?',
  'Wickets fallen?',
  'Run rate?',
  'Target?',
  'Last over?',
];

const MAX_QUESTION_LENGTH = 250;

export default function AskMatchPanel({ matchId = 'demo' }) {
  const [question, setQuestion] = useState('');
  const [answer, setAnswer] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  async function submitQuestion(textToAsk) {
    const clean = textToAsk.trim();
    if (!clean) {
      setError('Please enter a question about the match.');
      return;
    }

    setQuestion(clean);
    setLoading(true);
    setError('');
    try {
      const { data } = await api.post(`/matches/${encodeURIComponent(matchId)}/ask`, {
        question: clean,
      });
      setAnswer({
        question: clean,
        text: data.answer,
        source: data.source,
      });
      setQuestion('');
    } catch (err) {
      setError(getApiErrorMessage(err, 'Could not get an answer right now.'));
    } finally {
      setLoading(false);
    }
  }

  function handleFormSubmit(event) {
    event.preventDefault();
    submitQuestion(question);
  }

  return (
    <section
      aria-label="Ask the Match AI Assistant"
      className="flex h-full flex-col rounded-2xl border border-navy-700/90 bg-navy-900/90 shadow-xl shadow-black/30"
    >
      <div className="flex items-center justify-between gap-2 border-b border-navy-800 px-4 py-2.5">
        <div>
          <h2 className="font-display text-sm font-bold text-white">Ask the Match</h2>
          <p className="text-[10px] text-slate-400">Verified live match stats</p>
        </div>
        <span className="rounded-full border border-sky-400/40 bg-sky-400/10 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-sky-300">
          AI
        </span>
      </div>

      <div className="flex flex-1 flex-col justify-between gap-2.5 p-3.5">
        {/* Compact quick-question chips */}
        <div className="flex flex-wrap gap-1.5">
          {SAMPLE_QUESTIONS.map((sample) => (
            <button
              key={sample}
              type="button"
              disabled={loading}
              onClick={() => submitQuestion(sample)}
              className="rounded-full border border-navy-700 bg-navy-950/80 px-2.5 py-1 text-[11px] text-slate-300 transition hover:border-sky-400/50 hover:text-white disabled:opacity-50"
            >
              {sample}
            </button>
          ))}
        </div>

        {/* Answer area */}
        {loading ? (
          <div className="flex items-center gap-2 rounded-xl border border-navy-800 bg-navy-950/70 px-3 py-3 text-xs text-slate-300">
            <Spinner className="text-sky-400" />
            Checking live stats...
          </div>
        ) : answer ? (
          <div className="rounded-xl border border-sky-400/35 bg-sky-500/10 p-3">
            <div className="flex items-center justify-between gap-2 text-[10px]">
              <span className="truncate font-semibold text-sky-300">Q: {answer.question}</span>
              <span className="shrink-0 rounded bg-navy-950/80 px-1.5 py-0.5 font-semibold uppercase text-pitch-400">
                {answer.source === 'gemini' ? 'Gemini' : 'Live DB'}
              </span>
            </div>
            <p className="mt-1.5 text-xs text-white leading-relaxed">{answer.text}</p>
          </div>
        ) : (
          <div className="rounded-xl border border-dashed border-navy-700 bg-navy-950/50 px-3 py-3 text-center text-[11px] text-slate-400">
            Tap a quick chip or ask about the match.
          </div>
        )}

        <Alert type="error" message={error} />

        {/* Compact input row */}
        <form onSubmit={handleFormSubmit} className="flex gap-2 border-t border-navy-800 pt-3">
          <input
            type="text"
            value={question}
            maxLength={MAX_QUESTION_LENGTH}
            onChange={(e) => {
              setQuestion(e.target.value);
              if (error) setError('');
            }}
            placeholder="Ask AI about the match..."
            aria-label="Ask a question about the match"
            className="min-w-0 flex-1 rounded-lg border border-navy-600 bg-navy-950 px-3 py-2 text-xs text-white placeholder-slate-500 outline-none transition focus:border-sky-400 focus:ring-2 focus:ring-sky-400/20"
          />
          <button
            type="submit"
            disabled={loading || !question.trim()}
            className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-lg bg-sky-400 px-3.5 py-2 text-xs font-semibold text-navy-950 transition hover:bg-sky-300 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {loading && <Spinner />}
            Ask
          </button>
        </form>
      </div>
    </section>
  );
}
