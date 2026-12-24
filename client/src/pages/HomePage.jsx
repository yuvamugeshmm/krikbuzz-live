import { useAuth } from '../context/AuthContext';
import { useMatchSocket } from '../hooks/useMatchSocket';
import Scoreboard from '../components/Scoreboard';
import BallFeed from '../components/BallFeed';
import PredictionPanel from '../components/PredictionPanel';
import LeaderboardPanel from '../components/LeaderboardPanel';
import ChatPanel from '../components/ChatPanel';
import MatchWinnerOverlay from '../components/MatchWinnerOverlay';
import Spinner from '../components/Spinner';
import Alert from '../components/Alert';

export default function HomePage() {
  const { user } = useAuth();
  const {
    match,
    balls,
    chatMessages,
    mergeChatMessages,
    leaderboard,
    leaderboardLoading,
    leaderboardError,
    refreshLeaderboard,
    lastScoredEvent,
    loading,
    error,
    connectionStatus,
    lastSeq,
    matchWinner,
    dismissWinner,
  } = useMatchSocket('demo');

  return (
    <main className="mx-auto w-full max-w-6xl space-y-6 px-4 py-6 sm:px-6 sm:py-8">
      <MatchWinnerOverlay winner={matchWinner} onDismiss={dismissWinner} />

      {/* Compact Welcome Strip */}
      <section className="flex flex-col gap-3 rounded-xl border border-navy-800 bg-navy-900/70 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <div>
          <h1 className="font-display text-lg sm:text-xl font-bold text-white">
            Welcome back, <span className="text-pitch-400">{user?.name}</span>
          </h1>
          <p className="text-xs text-slate-400">
            Signed in as <span className="text-slate-200">{user?.email}</span>
          </p>
        </div>
        <div className="flex items-center gap-2 text-xs">
          <span className="rounded-full border border-navy-700 bg-navy-950 px-3 py-1 font-semibold uppercase tracking-wider text-pitch-400">
            {user?.role}
          </span>
          <span className="rounded-full border border-navy-700 bg-navy-950 px-3 py-1 text-slate-300">
            Match: <strong className="text-white">demo</strong>
          </span>
        </div>
      </section>

      {/* Live Scoreboard */}
      {loading && !match ? (
        <div className="flex flex-col items-center justify-center gap-3 rounded-2xl border border-navy-700 bg-navy-900/80 py-14 text-slate-300">
          <Spinner size="lg" className="text-pitch-400" />
          <p className="text-sm">Connecting to KRIKBUZZ LIVE match centre...</p>
        </div>
      ) : !match && error ? (
        <Alert message={error} />
      ) : (
        <Scoreboard match={match} connectionStatus={connectionStatus} />
      )}

      {/* Day 3 Grid: Predictions & Leaderboard */}
      <div className="grid gap-6 lg:grid-cols-2">
        <PredictionPanel
          matchId="demo"
          match={match}
          lastScoredEvent={lastScoredEvent}
          onScored={refreshLeaderboard}
        />
        <LeaderboardPanel
          leaderboard={leaderboard}
          loading={leaderboardLoading}
          error={leaderboardError}
          currentUserId={user?.id}
          onRefresh={refreshLeaderboard}
        />
      </div>

      {/* Live Feed & Fan Chat */}
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="lg:col-span-2">
          <BallFeed balls={balls} loading={loading} error={error} lastSeq={lastSeq} />
        </div>
        <ChatPanel
          matchId="demo"
          messages={chatMessages}
          onMessageSent={mergeChatMessages}
          connectionStatus={connectionStatus}
          currentUserId={user?.id}
        />
      </div>
    </main>
  );
}
