import React, { createContext, useContext, useEffect, useState } from 'react';
import { translations } from '../i18n/translations';
import type { SupportedLang } from '../types';
import { useAuth } from './AuthContext';
import { apiRequest } from '../api/client';

interface LanguageContextValue {
  lang: SupportedLang;
  setLang: (lang: SupportedLang) => Promise<void>;
  t: (key: string) => string;
}

const LanguageContext = createContext<LanguageContextValue | null>(null);

export function LanguageProvider({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  const [lang, setLangState] = useState<SupportedLang>('en');

  useEffect(() => {
    if (user?.preferred_language && ['en', 'hi', 'mr'].includes(user.preferred_language)) {
      setLangState(user.preferred_language);
    }
  }, [user?.preferred_language]);

  const setLang = async (next: SupportedLang) => {
    setLangState(next);
    if (user) {
      await apiRequest('/auth/language', {
        method: 'PATCH',
        body: JSON.stringify({ preferred_language: next }),
      }).catch(() => {});
    }
  };

  const t = (key: string) => translations[lang]?.[key] || translations.en[key] || key;

  return <LanguageContext.Provider value={{ lang, setLang, t }}>{children}</LanguageContext.Provider>;
}

export function useLanguage() {
  const ctx = useContext(LanguageContext);
  if (!ctx) throw new Error('useLanguage must be used within LanguageProvider');
  return ctx;
}
