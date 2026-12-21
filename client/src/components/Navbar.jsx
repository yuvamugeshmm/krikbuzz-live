import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

export default function Navbar() {
  const { user, isAuthenticated, isAdmin, logout } = useAuth();
  const navigate = useNavigate();

  function handleLogout() {
    logout();
    navigate('/login');
  }

  return (
    <header className="sticky top-0 z-20 border-b border-navy-700/80 bg-navy-950/85 backdrop-blur-md">
      <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3 sm:px-6">
        <Link to="/" className="flex items-center gap-2.5 group">
          <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-gradient-to-br from-pitch-400 to-pitch-600 text-navy-950 font-display font-bold shadow-lg shadow-pitch-500/20">
            KB
          </span>
          <div className="leading-tight">
            <span className="block font-display text-base sm:text-lg font-bold tracking-wide text-white group-hover:text-pitch-400 transition-colors">
              KRIKBUZZ <span className="text-pitch-400">LIVE</span>
            </span>
            <span className="block text-[10px] font-medium uppercase tracking-[0.18em] text-slate-400">
              Cricket Match Centre
            </span>
          </div>
        </Link>

        <nav className="flex items-center gap-2 sm:gap-3">
          {isAuthenticated ? (
            <>
              {isAdmin && (
                <Link
                  to="/admin"
                  className="rounded-lg border border-amber-400/40 bg-amber-400/10 px-3 py-1.5 text-xs font-semibold uppercase tracking-wider text-amber-300 hover:bg-amber-400/20 transition-colors"
                >
                  Admin Panel
                </Link>
              )}
              <span className="hidden sm:inline-flex items-center gap-2 rounded-full border border-navy-600 bg-navy-800/80 px-3 py-1 text-xs font-medium text-slate-200">
                <span className={`h-2 w-2 rounded-full ${isAdmin ? 'bg-amber-400' : 'bg-pitch-400'}`} />
                {user.name}
                <span
                  className={`rounded px-1.5 py-0.5 text-[10px] font-semibold uppercase ${
                    isAdmin
                      ? 'bg-amber-400/20 text-amber-300'
                      : 'bg-pitch-500/20 text-pitch-400'
                  }`}
                >
                  {user.role}
                </span>
              </span>
              <button
                type="button"
                onClick={handleLogout}
                className="rounded-lg border border-navy-600 bg-navy-800 px-3.5 py-2 text-xs sm:text-sm font-medium text-slate-200 hover:border-rose-400/60 hover:text-rose-200 transition-colors"
              >
                Log out
              </button>
            </>
          ) : (
            <>
              <Link
                to="/login"
                className="rounded-lg px-3 py-2 text-xs sm:text-sm font-medium text-slate-200 hover:text-pitch-400 transition-colors"
              >
                Log in
              </Link>
              <Link
                to="/signup"
                className="rounded-lg bg-pitch-500 px-3.5 py-2 text-xs sm:text-sm font-semibold text-navy-950 hover:bg-pitch-400 transition-colors shadow-md shadow-pitch-500/20"
              >
                Sign up
              </Link>
            </>
          )}
        </nav>
      </div>
    </header>
  );
}
