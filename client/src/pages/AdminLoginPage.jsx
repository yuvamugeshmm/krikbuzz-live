import { useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { getApiErrorMessage } from '../services/api';
import Alert from '../components/Alert';
import Spinner from '../components/Spinner';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default function AdminLoginPage() {
  const { adminLogin, isAuthenticated, isAdmin } = useAuth();
  const navigate = useNavigate();

  const [form, setForm] = useState({ email: '', password: '' });
  const [confirmAdmin, setConfirmAdmin] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [fieldErrors, setFieldErrors] = useState({});
  const [submitting, setSubmitting] = useState(false);

  if (isAuthenticated && isAdmin) {
    return <Navigate to="/admin" replace />;
  }

  function validate() {
    const errors = {};
    if (!confirmAdmin) {
      errors.confirmAdmin = 'Tick the Admin checkbox to continue.';
    }
    if (!EMAIL_REGEX.test(form.email.trim())) {
      errors.email = 'Enter a valid admin email address.';
    }
    if (!form.password) {
      errors.password = 'Admin password is required.';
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

  async function handleSubmit(event) {
    event.preventDefault();
    if (!validate()) return;

    setSubmitting(true);
    setError('');
    try {
      await adminLogin({ email: form.email.trim(), password: form.password });
      navigate('/admin', { replace: true });
    } catch (err) {
      setError(getApiErrorMessage(err, 'Invalid admin credentials.'));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="mx-auto flex w-full max-w-md flex-col justify-center px-4 py-10 sm:py-16">
      <div className="mb-6 text-center">
        <span className="inline-flex items-center gap-2 rounded-full border border-amber-400/40 bg-amber-400/10 px-3 py-1 text-xs font-semibold uppercase tracking-wider text-amber-300">
          Restricted Access
        </span>
        <h1 className="mt-4 font-display text-3xl font-bold text-white">
          Admin Login
        </h1>
        <p className="mt-2 text-sm text-slate-400">
          Authorized KRIKBUZZ LIVE administrators only.
        </p>
      </div>

      <section className="rounded-2xl border border-amber-500/40 bg-navy-900/90 p-6 sm:p-7 shadow-2xl shadow-black/40">
        <form onSubmit={handleSubmit} noValidate className="space-y-4">
          <Alert message={error} />

          <label
            htmlFor="confirm-admin"
            className={`flex cursor-pointer items-center gap-3 rounded-lg border px-3.5 py-2.5 transition ${
              confirmAdmin
                ? 'border-amber-400/60 bg-amber-400/10'
                : 'border-navy-700 bg-navy-950/70 hover:border-navy-600'
            }`}
          >
            <input
              id="confirm-admin"
              type="checkbox"
              checked={confirmAdmin}
              onChange={(e) => {
                setConfirmAdmin(e.target.checked);
                setFieldErrors((prev) => ({ ...prev, confirmAdmin: '' }));
                setError('');
              }}
              className="h-4 w-4 rounded border-navy-500 bg-navy-950 accent-amber-400"
            />
            <span className="text-sm font-medium text-slate-100">
              I am logging in as an Admin
            </span>
          </label>
          {fieldErrors.confirmAdmin && (
            <p className="-mt-2 text-xs text-rose-300">{fieldErrors.confirmAdmin}</p>
          )}

          <div>
            <label htmlFor="admin-email" className="mb-1.5 block text-sm font-medium text-slate-200">
              Admin ID (Email)
            </label>
            <input
              id="admin-email"
              name="email"
              type="email"
              autoComplete="email"
              value={form.email}
              onChange={handleChange}
              placeholder="admin@example.com"
              className="w-full rounded-lg border border-navy-600 bg-navy-950/90 px-3.5 py-2.5 text-sm text-white placeholder-slate-500 outline-none transition focus:border-amber-400 focus:ring-2 focus:ring-amber-400/20"
            />
            {fieldErrors.email && (
              <p className="mt-1 text-xs text-rose-300">{fieldErrors.email}</p>
            )}
          </div>

          <div>
            <label htmlFor="admin-password" className="mb-1.5 block text-sm font-medium text-slate-200">
              Admin Password
            </label>
            <div className="relative">
              <input
                id="admin-password"
                name="password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="current-password"
                value={form.password}
                onChange={handleChange}
                placeholder="Enter admin password"
                className="w-full rounded-lg border border-navy-600 bg-navy-950/90 px-3.5 py-2.5 pr-16 text-sm text-white placeholder-slate-500 outline-none transition focus:border-amber-400 focus:ring-2 focus:ring-amber-400/20"
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-medium text-slate-400 hover:text-amber-300"
              >
                {showPassword ? 'Hide' : 'Show'}
              </button>
            </div>
            {fieldErrors.password && (
              <p className="mt-1 text-xs text-rose-300">{fieldErrors.password}</p>
            )}
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="flex w-full items-center justify-center gap-2 rounded-lg bg-amber-400 px-4 py-2.5 text-sm font-semibold text-navy-950 shadow-lg shadow-amber-500/20 transition hover:bg-amber-300 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {submitting && <Spinner />}
            {submitting ? 'Verifying admin...' : 'Enter Admin Panel'}
          </button>
        </form>

        <p className="mt-6 text-center text-sm text-slate-400">
          Are you a fan?{' '}
          <Link to="/login" className="font-semibold text-pitch-400 hover:underline">
            &larr; Back to Fan Login
          </Link>
        </p>
      </section>
    </main>
  );
}
