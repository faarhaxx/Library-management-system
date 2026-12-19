import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, BookOpen, Eye, EyeOff, Library, Lock, Mail, ShieldCheck } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { getApiErrorMessage } from '../api/client';

export default function LoginPage() {
  const { login } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();

  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      await login(username.trim(), password);
      toast.success('Welcome back to Athenaeum LMS!');
      navigate('/dashboard');
    } catch (err) {
      setError(getApiErrorMessage(err, 'Invalid username/email or password.'));
    } finally {
      setSubmitting(false);
    }
  };

  const fillDemo = (u, p) => {
    setUsername(u);
    setPassword(p);
    setError('');
  };

  return (
    <div className="flex min-h-screen bg-slate-50">
      {/* Left Hero Panel */}
      <div className="relative hidden w-1/2 flex-col justify-between overflow-hidden bg-navy-900 p-12 text-white lg:flex">
        <div className="absolute -right-24 -top-24 h-96 w-96 rounded-full bg-blue-600/20 blur-3xl" />
        <div className="absolute -bottom-24 -left-24 h-96 w-96 rounded-full bg-blue-400/10 blur-3xl" />

        <div className="relative z-10 flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-blue-600 shadow-lg">
            <Library className="h-6 w-6 text-white" />
          </div>
          <div>
            <p className="font-display text-xl font-bold tracking-tight">Athenaeum LMS</p>
            <p className="text-xs text-blue-200/80">Modern Library Management Platform</p>
          </div>
        </div>

        <div className="relative z-10 max-w-md space-y-6">
          <div className="inline-flex items-center gap-2 rounded-full border border-blue-400/30 bg-blue-500/10 px-3.5 py-1.5 text-xs font-medium text-blue-200">
            <ShieldCheck className="h-3.5 w-3.5" />
            Role-Based Academic Library Operations
          </div>
          <h1 className="font-display text-4xl font-extrabold leading-tight tracking-tight">
            Streamline books, circulation, and student records in one place.
          </h1>
          <p className="text-base leading-relaxed text-blue-100/80">
            Manage catalog inventory, instant issue &amp; return tracking, automated overdue fine
            calculations, reservations, and real-time analytics.
          </p>

          <div className="grid grid-cols-3 gap-4 pt-4">
            <div className="rounded-xl border border-white/10 bg-white/5 p-3.5">
              <BookOpen className="h-5 w-5 text-blue-300" />
              <p className="mt-2 text-xs font-semibold text-white">Smart Catalog</p>
              <p className="mt-0.5 text-[11px] text-blue-200/70">ISBN &amp; copy tracking</p>
            </div>
            <div className="rounded-xl border border-white/10 bg-white/5 p-3.5">
              <ShieldCheck className="h-5 w-5 text-blue-300" />
              <p className="mt-2 text-xs font-semibold text-white">JWT Security</p>
              <p className="mt-0.5 text-[11px] text-blue-200/70">Admin, Staff, Student</p>
            </div>
            <div className="rounded-xl border border-white/10 bg-white/5 p-3.5">
              <Library className="h-5 w-5 text-blue-300" />
              <p className="mt-2 text-xs font-semibold text-white">Live Reports</p>
              <p className="mt-0.5 text-[11px] text-blue-200/70">Daily to monthly insights</p>
            </div>
          </div>
        </div>

        <p className="relative z-10 text-xs text-blue-200/60">
          Powered by Django REST Framework, MySQL &amp; React
        </p>
      </div>

      {/* Right Login Form */}
      <div className="flex flex-1 flex-col justify-center px-6 py-12 sm:px-12 lg:px-16">
        <div className="mx-auto w-full max-w-md">
          <div className="mb-8 flex items-center gap-3 lg:hidden">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-navy-900 text-white">
              <Library className="h-5 w-5" />
            </div>
            <span className="font-display text-xl font-bold text-navy-900">Athenaeum LMS</span>
          </div>

          <h2 className="font-display text-2xl font-bold tracking-tight text-navy-900">
            Sign in to your account
          </h2>
          <p className="mt-1.5 text-sm text-slate-600">
            Enter your username or email address to access the library portal.
          </p>

          {error && (
            <div className="mt-5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-700">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="mt-6 space-y-5">
            <div>
              <label className="mb-1.5 block text-sm font-medium text-slate-700">
                Username or Email
              </label>
              <div className="relative">
                <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  required
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="e.g. admin or student@library.edu"
                  className="w-full rounded-xl border border-slate-300 bg-white py-2.5 pl-10 pr-4 text-sm text-slate-900 outline-none transition focus:border-blue-600 focus:ring-3 focus:ring-blue-600/15"
                />
              </div>
            </div>

            <div>
              <label className="mb-1.5 block text-sm font-medium text-slate-700">Password</label>
              <div className="relative">
                <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your password"
                  className="w-full rounded-xl border border-slate-300 bg-white py-2.5 pl-10 pr-11 text-sm text-slate-900 outline-none transition focus:border-blue-600 focus:ring-3 focus:ring-blue-600/15"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 rounded p-1 text-slate-400 hover:text-slate-600"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-navy-900 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-navy-800 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {submitting ? 'Signing in...' : 'Sign In'}
              <ArrowRight className="h-4 w-4" />
            </button>
          </form>

          {/* Seeded Quick Demo Credentials */}
          <div className="mt-7 rounded-2xl border border-slate-200 bg-white p-4">
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Demo Accounts (after running seed_library)
            </p>
            <div className="mt-2.5 grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => fillDemo('admin', 'Admin@1234')}
                className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs font-semibold text-navy-900 transition hover:border-blue-300 hover:bg-blue-50"
              >
                Admin
              </button>
              <button
                type="button"
                onClick={() => fillDemo('librarian1', 'Librarian@1234')}
                className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs font-semibold text-navy-900 transition hover:border-blue-300 hover:bg-blue-50"
              >
                Librarian
              </button>
              <button
                type="button"
                onClick={() => fillDemo('student1', 'Student@1234')}
                className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs font-semibold text-navy-900 transition hover:border-blue-300 hover:bg-blue-50"
              >
                Student
              </button>
            </div>
          </div>

          <p className="mt-6 text-center text-sm text-slate-600">
            New student?{' '}
            <Link to="/register" className="font-semibold text-blue-600 hover:text-blue-700">
              Create a student account
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
