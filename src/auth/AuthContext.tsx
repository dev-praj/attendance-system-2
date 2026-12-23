import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import {
  getCurrentAuthenticatedUser,
  logoutUser,
  signInWithEmailPassword,
} from '../services/authService';
import { resetDemoData } from '../services/storage';
import type { Role, User } from '../types/models';

type Theme = 'light' | 'dark';

interface AuthContextValue {
  user: User | null;
  authLoading: boolean;
  supabaseReady: boolean;
  theme: Theme;
  toggleTheme: () => void;
  signIn: (email: string, password: string, expectedRole: Role) => Promise<User>;
  signOut: () => Promise<void>;
  resetLocalData: () => Promise<void>;
  dataVersion: number;
}

const AuthContext = createContext<AuthContextValue | null>(null);
const THEME_KEY = 'campus_attend_theme_v1';

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState<boolean>(isSupabaseConfigured);
  const [dataVersion, setDataVersion] = useState(0);
  const [theme, setTheme] = useState<Theme>(() => {
    const saved = localStorage.getItem(THEME_KEY);
    if (saved === 'dark' || saved === 'light') return saved;
    return 'dark';
  });

  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    localStorage.setItem(THEME_KEY, theme);
  }, [theme]);

  useEffect(() => {
    if (!isSupabaseConfigured || !supabase) {
      setAuthLoading(false);
      return;
    }

    let active = true;
    getCurrentAuthenticatedUser()
      .then((profile) => {
        if (active) setUser(profile);
      })
      .finally(() => {
        if (active) setAuthLoading(false);
      });

    const { data: listener } = supabase.auth.onAuthStateChange((event) => {
      if (event === 'SIGNED_OUT') {
        setUser(null);
      }
    });

    return () => {
      active = false;
      listener.subscription.unsubscribe();
    };
  }, []);

  const toggleTheme = useCallback(() => {
    setTheme((prev) => (prev === 'light' ? 'dark' : 'light'));
  }, []);

  const signIn = useCallback(async (email: string, password: string, expectedRole: Role) => {
    const loggedIn = await signInWithEmailPassword(email, password, expectedRole);
    setUser(loggedIn);
    return loggedIn;
  }, []);

  const signOut = useCallback(async () => {
    await logoutUser();
    setUser(null);
  }, []);

  const resetLocalData = useCallback(async () => {
    await resetDemoData();
    setDataVersion((v) => v + 1);
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        authLoading,
        supabaseReady: isSupabaseConfigured,
        theme,
        toggleTheme,
        signIn,
        signOut,
        resetLocalData,
        dataVersion,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
