import React, { useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import {
  Activity,
  Bot,
  CalendarCheck,
  LayoutDashboard,
  LifeBuoy,
  LogOut,
  Menu,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import type { SupportedLang } from '../types';

export function Layout({ children }: { children: React.ReactNode }) {
  const { user, logout, resetDemoData } = useAuth();
  const { lang, setLang, t } = useLanguage();
  const navigate = useNavigate();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [resetting, setResetting] = useState(false);

  const navItems = [
    { to: '/dashboard', label: t('navDashboard'), icon: LayoutDashboard },
    { to: '/pulse', label: t('navPulse'), icon: Activity },
    { to: '/shield', label: t('navShield'), icon: ShieldAlert },
    { to: '/resolve', label: t('navResolve'), icon: LifeBuoy },
    { to: '/ai', label: t('navAi'), icon: Bot },
    { to: '/weekly-report', label: t('navWeekly'), icon: CalendarCheck },
    { to: '/security', label: t('navSecurity'), icon: ShieldCheck },
  ];

  const handleReset = async () => {
    setResetting(true);
    try {
      await resetDemoData();
      window.location.reload();
    } finally {
      setResetting(false);
    }
  };

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  const isDemoUser = user?.email.endsWith('.demo@paygle.in');

  const sidebarContent = (
    <div className="flex h-full flex-col bg-[#0B1220] text-slate-200">
      <div className="flex items-center justify-between border-b border-slate-800 px-5 py-4">
        <Link to="/dashboard" className="flex items-center gap-2.5" onClick={() => setMobileOpen(false)}>
          <div className="flex h-8 w-8 items-center justify-center rounded-md bg-emerald-600 text-white">
            <ShieldCheck className="h-4 w-4" />
          </div>
          <div>
            <div className="text-sm font-semibold tracking-tight text-white">{t('brand')}</div>
            <div className="text-[11px] text-slate-400">{t('demoBadge')}</div>
          </div>
        </Link>
        <button
          type="button"
          className="rounded p-1 text-slate-400 hover:text-white lg:hidden"
          onClick={() => setMobileOpen(false)}
          aria-label="Close navigation"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-4">
        {navItems.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              onClick={() => setMobileOpen(false)}
              className={({ isActive }) =>
                `flex items-center gap-3 rounded-md px-3 py-2.5 text-sm font-medium transition-colors ${
                  isActive
                    ? 'bg-slate-800 text-white'
                    : 'text-slate-300 hover:bg-slate-800/60 hover:text-white'
                }`
              }
            >
              <Icon className="h-4 w-4 shrink-0 text-emerald-400" />
              <span>{item.label}</span>
            </NavLink>
          );
        })}
      </nav>

      <div className="border-t border-slate-800 p-4 space-y-3">
        <div className="flex items-center justify-between gap-1 rounded-md bg-slate-900 p-1">
          {(['en', 'hi', 'mr'] as SupportedLang[]).map((code) => (
            <button
              key={code}
              type="button"
              onClick={() => setLang(code)}
              className={`flex-1 rounded px-2 py-1 text-xs font-medium transition-colors ${
                lang === code ? 'bg-emerald-600 text-white' : 'text-slate-400 hover:text-white'
              }`}
            >
              {code === 'en' ? 'EN' : code === 'hi' ? 'हिं' : 'मर'}
            </button>
          ))}
        </div>

        {isDemoUser && (
          <button
            type="button"
            onClick={handleReset}
            disabled={resetting}
            className="flex w-full items-center justify-center gap-2 rounded-md border border-slate-700 bg-slate-900 px-3 py-2 text-xs font-medium text-slate-200 hover:bg-slate-800 disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${resetting ? 'animate-spin' : ''}`} />
            {t('resetDemo')}
          </button>
        )}

        <div className="flex items-center justify-between pt-1">
          <div className="min-w-0">
            <p className="truncate text-xs font-medium text-white">{user?.name}</p>
            <p className="truncate text-[11px] text-slate-400">{user?.email}</p>
          </div>
          <button
            type="button"
            onClick={handleLogout}
            className="rounded p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
            title={t('signOut')}
          >
            <LogOut className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-slate-50">
      {/* Desktop Sidebar */}
      <aside className="hidden w-64 shrink-0 lg:block">{sidebarContent}</aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div className="fixed inset-0 bg-slate-900/60" onClick={() => setMobileOpen(false)} />
          <div className="relative z-10 w-72 max-w-full">{sidebarContent}</div>
        </div>
      )}

      {/* Main Content */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex items-center justify-between border-b border-slate-200 bg-white px-4 py-3 lg:px-8">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="rounded-md border border-slate-200 p-1.5 text-slate-700 lg:hidden"
              aria-label="Open navigation"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="text-xs font-medium text-slate-500">
              <span className="hidden sm:inline">{t('tagline')}</span>
              <span className="sm:hidden font-semibold text-slate-900">{t('brand')}</span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <span className="hidden sm:inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-700">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-600" />
              Synthetic UPI Mode
            </span>
            <Link
              to="/ai"
              className="inline-flex items-center gap-1.5 rounded-md bg-[#0B1220] px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-800"
            >
              <Bot className="h-3.5 w-3.5 text-emerald-400" />
              <span>{t('navAi')}</span>
            </Link>
          </div>
        </header>

        <main className="flex-1 px-4 py-6 lg:px-8">
          <div className="mx-auto max-w-7xl">{children}</div>
        </main>
      </div>
    </div>
  );
}
