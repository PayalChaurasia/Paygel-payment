import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowRight, Lock, ShieldCheck, UserCheck } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export function LoginPage() {
  const { user, loginDemo, loginWithPassword, registerAccount } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('aarav.demo@paygle.in');
  const [password, setPassword] = useState('PaygleDemo@2026');
  const [language, setLanguage] = useState<'en' | 'hi' | 'mr'>('en');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (user) {
      navigate('/dashboard', { replace: true });
    }
  }, [user, navigate]);

  const handleDemo = async (account: 'aarav' | 'priya') => {
    setError(null);
    setBusy(true);
    try {
      await loginDemo(account);
      navigate('/dashboard');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to start demo session');
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    const demoParam = searchParams.get('demo');
    if (demoParam === 'aarav' || demoParam === 'priya') {
      handleDemo(demoParam);
    }
  }, [searchParams]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      if (mode === 'login') {
        await loginWithPassword(email, password);
      } else {
        await registerAccount({ name, email, password, preferred_language: language });
      }
      navigate('/dashboard');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col justify-center bg-slate-50 px-4 py-10">
      <div className="mx-auto w-full max-w-4xl grid gap-6 md:grid-cols-2">
        {/* Demo Access Panel */}
        <div className="rounded-lg border border-slate-800 bg-[#0B1220] p-6 text-white flex flex-col justify-between">
          <div>
            <Link to="/" className="inline-flex items-center gap-2 text-emerald-400 text-xs font-semibold">
              <ShieldCheck className="h-4 w-4" /> PAYGLE GUARDIAN
            </Link>
            <h1 className="mt-4 text-2xl font-bold tracking-tight">Instant Hackathon Demo Access</h1>
            <p className="mt-2 text-sm text-slate-300">
              Choose a pre-loaded synthetic Indian UPI profile to explore Paygle Pulse, Shield, Resolve, AI Companion, and Weekly Reports immediately.
            </p>

            <div className="mt-6 space-y-3">
              <button
                type="button"
                disabled={busy}
                onClick={() => handleDemo('aarav')}
                className="w-full rounded-lg border border-emerald-500/40 bg-emerald-600/15 p-4 text-left hover:bg-emerald-600/25 transition-colors disabled:opacity-50"
              >
                <div className="flex items-center justify-between">
                  <span className="text-sm font-semibold text-white flex items-center gap-2">
                    <UserCheck className="h-4 w-4 text-emerald-400" />
                    Aarav Kulkarni · Working Professional
                  </span>
                  <ArrowRight className="h-4 w-4 text-emerald-400" />
                </div>
                <p className="mt-1 text-xs text-slate-300">
                  110+ UPI transactions · ₹1,500 failed-debited case · Late-night high-risk alert · Duplicate debit · English
                </p>
              </button>

              <button
                type="button"
                disabled={busy}
                onClick={() => handleDemo('priya')}
                className="w-full rounded-lg border border-slate-700 bg-slate-900 p-4 text-left hover:bg-slate-800 transition-colors disabled:opacity-50"
              >
                <div className="flex items-center justify-between">
                  <span className="text-sm font-semibold text-white flex items-center gap-2">
                    <UserCheck className="h-4 w-4 text-slate-400" />
                    Priya Sharma · College Student (Isolated Profile)
                  </span>
                  <ArrowRight className="h-4 w-4 text-slate-400" />
                </div>
                <p className="mt-1 text-xs text-slate-400">
                  44 UPI transactions · ₹750 hostel mess failed debit · Prize-lure alert · Hindi default
                </p>
              </button>
            </div>
          </div>

          <div className="mt-6 rounded-md border border-slate-800 bg-slate-900/70 p-3 text-[11px] text-slate-400">
            Demo credentials (if signing in manually): <span className="text-slate-200">aarav.demo@paygle.in</span> /{' '}
            <span className="text-slate-200">PaygleDemo@2026</span>. All sessions use HttpOnly signed cookies.
          </div>
        </div>

        {/* Standard Email/Password Form */}
        <div className="rounded-lg border border-slate-200 bg-white p-6 shadow-xs">
          <div className="flex gap-2 border-b border-slate-200 pb-3">
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setError(null);
              }}
              className={`rounded-md px-3 py-1.5 text-xs font-semibold ${
                mode === 'login' ? 'bg-[#0B1220] text-white' : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('register');
                setEmail('');
                setPassword('');
                setError(null);
              }}
              className={`rounded-md px-3 py-1.5 text-xs font-semibold ${
                mode === 'register' ? 'bg-[#0B1220] text-white' : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              Create Account
            </button>
          </div>

          <form onSubmit={handleSubmit} className="mt-5 space-y-4">
            {mode === 'register' && (
              <div>
                <label className="block text-xs font-medium text-slate-700">Full Name</label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Rohan Deshmukh"
                  className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-emerald-600 focus:outline-none"
                />
              </div>
            )}

            <div>
              <label className="block text-xs font-medium text-slate-700">Email Address</label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-emerald-600 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700">Password</label>
              <input
                type="password"
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-emerald-600 focus:outline-none"
              />
            </div>

            {mode === 'register' && (
              <div>
                <label className="block text-xs font-medium text-slate-700">Preferred Language</label>
                <select
                  value={language}
                  onChange={(e) => setLanguage(e.target.value as 'en' | 'hi' | 'mr')}
                  className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-emerald-600 focus:outline-none"
                >
                  <option value="en">English</option>
                  <option value="hi">Hindi (हिन्दी)</option>
                  <option value="mr">Marathi (मराठी)</option>
                </select>
              </div>
            )}

            {error && (
              <div className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={busy}
              className="flex w-full items-center justify-center gap-2 rounded-md bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-500 disabled:opacity-50"
            >
              <Lock className="h-4 w-4" />
              {busy ? 'Authenticating...' : mode === 'login' ? 'Sign In' : 'Create Protected Account'}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
