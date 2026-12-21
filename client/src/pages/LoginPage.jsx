import { useState } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { getApiErrorMessage } from '../services/api';
import Alert from '../components/Alert';
import Spinner from '../components/Spinner';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default function LoginPage() {
  const { login, adminLogin, isAuthenticated, isAdmin } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const redirectTo = location.state?.from || '/';

  const [form, setForm] = useState({ email: '', password: '' });
  const [loginAsAdmin, setLoginAsAdmin] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [fieldErrors, setFieldErrors] = useState({});
  const [submitting, setSubmitting] = useState(false);

  if (isAuthenticated) {
    return <Navigate to={isAdmin ? '/admin' : redirectTo} replace />;
  }

  function validate() {
    const errors = {};
    if (!EMAIL_REGEX.test(form.email.trim())) {
      errors.email = loginAsAdmin
        ? 'Enter a valid admin email address.'
        : 'Enter a valid email address.';
    }
    if (!form.password) {
      errors.password = 'Password is required.';
    }
    setFieldErrors(errors);
    return Object.keys(errors).length === 0;
  }

  function handleChange(event) {
    const { name, value } = event.target;
    setForm((prev) => ({ ...prev, [name]: value }));
    setFieldErrors((prev) => ({ ...prev, [name]: '' }));
    setError('');
  }

  function handleAdminCheckbox(event) {
    setLoginAsAdmin(event.target.checked);
    setError('');
    setFieldErrors({});
  }

  async function handleSubmit(event) {
    event.preventDefault();
    if (!validate()) return;

    setSubmitting(true);
    setError('');
    try {
      const credentials = { email: form.email.trim(), password: form.password };
      if (loginAsAdmin) {
        await adminLogin(credentials);
        navigate('/admin', { replace: true });
      } else {
        await login(credentials);
        navigate(redirectTo, { replace: true });
      }
    } catch (err) {
      setError(
        getApiErrorMessage(
          err,
          loginAsAdmin ? 'Admin login failed.' : 'Invalid email or password.'
        )
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="mx-auto flex w-full max-w-md flex-col justify-center px-4 py-10 sm:py-16">
      <div className="mb-6 text-center">
        <span
          className={`inline-flex items-center gap-2 rounded-full border px-3 py-1 text-xs font-semibold uppercase tracking-wider ${
            loginAsAdmin
              ? 'border-amber-400/40 bg-amber-400/10 text-amber-300'
              : 'border-pitch-500/30 bg-pitch-500/10 text-pitch-400'
          }`}
        >
          {loginAsAdmin ? 'Admin Portal' : 'Welcome Back'}
        </span>
        <h1 className="mt-4 font-display text-3xl font-bold text-white">
          {loginAsAdmin ? 'Admin Sign In' : 'Log in to KRIKBUZZ LIVE'}
        </h1>
        <p className="mt-2 text-sm text-slate-400">
          {loginAsAdmin
            ? 'Enter your admin ID (email) and password to open the Admin Panel.'
            : 'Sign in to access your match centre dashboard.'}
        </p>
      </div>

      <section
        className={`rounded-2xl border bg-navy-900/90 p-6 sm:p-7 shadow-2xl shadow-black/40 transition-colors ${
          loginAsAdmin ? 'border-amber-500/40' : 'border-navy-700/80'
        }`}
      >
        <form onSubmit={handleSubmit} noValidate className="space-y-4">
          <Alert message={error} />

          <div>
            <label htmlFor="email" className="mb-1.5 block text-sm font-medium text-slate-200">
              {loginAsAdmin ? 'Admin ID (Email)' : 'Email address'}
            </label>
            <input
              id="email"
              name="email"
              type="email"
              autoComplete="email"
              value={form.email}
              onChange={handleChange}
              placeholder={loginAsAdmin ? 'admin@example.com' : 'fan@example.com'}
              className={`w-full rounded-lg border border-navy-600 bg-navy-950/90 px-3.5 py-2.5 text-sm text-white placeholder-slate-500 outline-none transition focus:ring-2 ${
                loginAsAdmin
                  ? 'focus:border-amber-400 focus:ring-amber-400/20'
                  : 'focus:border-pitch-500 focus:ring-pitch-500/20'
              }`}
            />
            {fieldErrors.email && (
              <p className="mt-1 text-xs text-rose-300">{fieldErrors.email}</p>
            )}
          </div>

          <div>
            <label htmlFor="password" className="mb-1.5 block text-sm font-medium text-slate-200">
              {loginAsAdmin ? 'Admin Password' : 'Password'}
            </label>
            <div className="relative">
              <input
                id="password"
                name="password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="current-password"
                value={form.password}
                onChange={handleChange}
                placeholder="Enter your password"
                className={`w-full rounded-lg border border-navy-600 bg-navy-950/90 px-3.5 py-2.5 pr-16 text-sm text-white placeholder-slate-500 outline-none transition focus:ring-2 ${
                  loginAsAdmin
                    ? 'focus:border-amber-400 focus:ring-amber-400/20'
                    : 'focus:border-pitch-500 focus:ring-pitch-500/20'
                }`}
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-medium text-slate-400 hover:text-pitch-400"
              >
                {showPassword ? 'Hide' : 'Show'}
              </button>
            </div>
            {fieldErrors.password && (
              <p className="mt-1 text-xs text-rose-300">{fieldErrors.password}</p>
            )}
          </div>

          {/* Admin Login Checkbox */}
          <label
            htmlFor="admin-login-checkbox"
            className={`flex cursor-pointer items-center gap-3 rounded-lg border px-3.5 py-2.5 transition ${
              loginAsAdmin
                ? 'border-amber-400/50 bg-amber-400/10'
                : 'border-navy-700 bg-navy-950/60 hover:border-navy-600'
            }`}
          >
            <input
              id="admin-login-checkbox"
              type="checkbox"
              checked={loginAsAdmin}
              onChange={handleAdminCheckbox}
              className="h-4 w-4 rounded border-navy-500 bg-navy-950 accent-amber-400"
            />
            <div className="leading-tight">
              <span className="block text-sm font-medium text-slate-100">
                Log in as Admin
              </span>
              <span className="block text-[11px] text-slate-400">
                Verified by server — opens the Admin Panel
              </span>
            </div>
          </label>

          <button
            type="submit"
            disabled={submitting}
            className={`flex w-full items-center justify-center gap-2 rounded-lg px-4 py-2.5 text-sm font-semibold text-navy-950 shadow-lg transition disabled:cursor-not-allowed disabled:opacity-60 ${
              loginAsAdmin
                ? 'bg-amber-400 shadow-amber-500/20 hover:bg-amber-300'
                : 'bg-pitch-500 shadow-pitch-500/20 hover:bg-pitch-400'
            }`}
          >
            {submitting && <Spinner />}
            {submitting
              ? loginAsAdmin
                ? 'Verifying admin...'
                : 'Signing in...'
              : loginAsAdmin
                ? 'Enter Admin Panel'
                : 'Log In'}
          </button>
        </form>

        <div className="mt-6 space-y-3 border-t border-navy-800 pt-5 text-center text-sm">
          <p className="text-slate-400">
            New to KRIKBUZZ LIVE?{' '}
            <Link to="/signup" className="font-semibold text-pitch-400 hover:underline">
              Create a fan account
            </Link>
          </p>
          <p>
            <Link
              to="/admin/login"
              className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-amber-300 hover:text-amber-200 hover:underline"
            >
              Open separate Admin Login &rarr;
            </Link>
          </p>
        </div>
      </section>
    </main>
  );
}
