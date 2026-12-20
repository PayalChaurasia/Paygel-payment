import React, { createContext, useContext, useEffect, useState } from 'react';
import { apiRequest } from '../api/client';
import type { User } from '../types';

interface AuthContextValue {
  user: User | null;
  loading: boolean;
  refreshUser: () => Promise<void>;
  loginDemo: (account: 'aarav' | 'priya') => Promise<void>;
  loginWithPassword: (email: string, password: string) => Promise<void>;
  registerAccount: (payload: { name: string; email: string; password: string; preferred_language: 'en' | 'hi' | 'mr' }) => Promise<void>;
  logout: () => Promise<void>;
  resetDemoData: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  const refreshUser = async () => {
    try {
      const res = await apiRequest<{ user: User }>('/auth/me');
      setUser(res.user);
    } catch {
      setUser(null);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    refreshUser();
  }, []);

  const loginDemo = async (account: 'aarav' | 'priya') => {
    const res = await apiRequest<{ user: User }>('/auth/demo', {
      method: 'POST',
      body: JSON.stringify({ account }),
    });
    setUser(res.user);
  };

  const loginWithPassword = async (email: string, password: string) => {
    const res = await apiRequest<{ user: User }>('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    });
    setUser(res.user);
  };

  const registerAccount = async (payload: {
    name: string;
    email: string;
    password: string;
    preferred_language: 'en' | 'hi' | 'mr';
  }) => {
    const res = await apiRequest<{ user: User }>('/auth/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    setUser(res.user);
  };

  const logout = async () => {
    await apiRequest('/auth/logout', { method: 'POST' });
    setUser(null);
  };

  const resetDemoData = async () => {
    const res = await apiRequest<{ user: User }>('/auth/demo-reset', { method: 'POST' });
    if (res.user) setUser(res.user);
  };

  return (
    <AuthContext.Provider
      value={{ user, loading, refreshUser, loginDemo, loginWithPassword, registerAccount, logout, resetDemoData }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
