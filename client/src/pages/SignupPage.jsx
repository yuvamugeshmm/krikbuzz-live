import { useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { getApiErrorMessage } from '../services/api';
import Alert from '../components/Alert';
import Spinner from '../components/Spinner';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default function SignupPage() {
  const { signup, isAuthenticated } = useAuth();
  const navigate = useNavigate();

  const [form, setForm] = useState({ name: '', email: '', password: '' });
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [fieldErrors, setFieldErrors] = useState({});
  const [submitting, setSubmitting] = useState(false);

  if (isAuthenticated) {
    return <Navigate to="/" replace />;
  }

  function validate() {
    const errors = {};
    if (form.name.trim().length < 2) {
      errors.name = 'Name must be at least 2 characters.';
    }
    if (!EMAIL_REGEX.test(form.email.trim())) {
      errors.email = 'Enter a valid email address.';
    }
    if (form.password.length < 8) {
      errors.password = 'Password must be at least 8 characters.';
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
      await signup({
        name: form.name.trim(),
        email: form.email.trim(),
        password: form.password,
      });
      navigate('/', { replace: true });
    } catch (err) {
      setError(getApiErrorMessage(err, 'Could not create your account.'));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="mx-auto flex w-full max-w-md flex-col justify-center px-4 py-10 sm:py-16">
      <div className="mb-6 text-center">
        <span className="inline-flex items-center gap-2 rounded-full border border-pitch-500/30 bg-pitch-500/10 px-3 py-1 text-xs font-semibold uppercase tracking-wider text-pitch-400">
          Join the Pavilion
        </span>
        <h1 className="mt-4 font-display text-3xl font-bold text-white">
          Create your fan account
        </h1>
        <p className="mt-2 text-sm text-slate-400">
          Get ready for live cricket scoreboards on KRIKBUZZ LIVE.
        </p>
      </div>

      <section className="rounded-2xl border border-navy-700/80 bg-navy-900/90 p-6 sm:p-7 shadow-2xl shadow-black/40">
        <form onSubmit={handleSubmit} noValidate className="space-y-4">
          <Alert message={error} />

          <div>
            <label htmlFor="name" className="mb-1.5 block text-sm font-medium text-slate-200">
              Full name
            </label>
            <input
              id="name"
              name="name"
              type="text"
              autoComplete="name"
              value={form.name}
              onChange={handleChange}
              placeholder="e.g. Virat Fan"
              className="w-full rounded-lg border border-navy-600 bg-navy-950/90 px-3.5 py-2.5 text-sm text-white placeholder-slate-500 outline-none transition focus:border-pitch-500 focus:ring-2 focus:ring-pitch-500/20"
            />
            {fieldErrors.name && (
              <p className="mt-1 text-xs text-rose-300">{fieldErrors.name}</p>
            )}
          </div>

          <div>
            <label htmlFor="email" className="mb-1.5 block text-sm font-medium text-slate-200">
              Email address
            </label>
            <input
              id="email"
              name="email"
              type="email"
              autoComplete="email"
              value={form.email}
              onChange={handleChange}
              placeholder="fan@example.com"
              className="w-full rounded-lg border border-navy-600 bg-navy-950/90 px-3.5 py-2.5 text-sm text-white placeholder-slate-500 outline-none transition focus:border-pitch-500 focus:ring-2 focus:ring-pitch-500/20"
            />
            {fieldErrors.email && (
              <p className="mt-1 text-xs text-rose-300">{fieldErrors.email}</p>
            )}
          </div>

          <div>
            <label htmlFor="password" className="mb-1.5 block text-sm font-medium text-slate-200">
              Password
            </label>
            <div className="relative">
              <input
                id="password"
                name="password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="new-password"
                value={form.password}
                onChange={handleChange}
                placeholder="At least 8 characters"
                className="w-full rounded-lg border border-navy-600 bg-navy-950/90 px-3.5 py-2.5 pr-16 text-sm text-white placeholder-slate-500 outline-none transition focus:border-pitch-500 focus:ring-2 focus:ring-pitch-500/20"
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

          <p className="text-xs text-slate-400">
            All new signups are created with a <span className="font-semibold text-pitch-400">fan</span> account.
          </p>

          <button
            type="submit"
            disabled={submitting}
            className="flex w-full items-center justify-center gap-2 rounded-lg bg-pitch-500 px-4 py-2.5 text-sm font-semibold text-navy-950 shadow-lg shadow-pitch-500/20 transition hover:bg-pitch-400 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {submitting && <Spinner />}
            {submitting ? 'Creating account...' : 'Create Account'}
          </button>
        </form>

        <p className="mt-6 text-center text-sm text-slate-400">
          Already have an account?{' '}
          <Link to="/login" className="font-semibold text-pitch-400 hover:underline">
            Log in
          </Link>
        </p>
      </section>
    </main>
  );
}
