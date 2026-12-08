import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import type { Role } from '../../shared/types';
import { api, ApiError } from './api';

interface SessionState {
  loading: boolean;
  role: Role | null;
  appName: string;
  login: (password: string) => Promise<Role>;
  logout: () => Promise<void>;
}

const SessionContext = createContext<SessionState | null>(null);

export function SessionProvider({ children }: { children: ReactNode }) {
  const [loading, setLoading] = useState(true);
  const [role, setRole] = useState<Role | null>(null);
  const [appName, setAppName] = useState('Digital Cards');

  useEffect(() => {
    fetch('/api/auth/me', { credentials: 'same-origin' })
      .then((r) => r.json().catch(() => ({})))
      .then((d: { role?: Role | null; app_name?: string }) => {
        setRole(d.role ?? null);
        if (d.app_name) setAppName(d.app_name);
      })
      .catch(() => setRole(null))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    document.title = appName;
  }, [appName]);

  const login = useCallback(async (password: string) => {
    const d = await api<{ role: Role }>('/api/auth/login', { body: { password } });
    setRole(d.role);
    return d.role;
  }, []);

  const logout = useCallback(async () => {
    await api('/api/auth/logout', { method: 'POST' }).catch(() => undefined);
    setRole(null);
  }, []);

  return <SessionContext.Provider value={{ loading, role, appName, login, logout }}>{children}</SessionContext.Provider>;
}

export function useSession(): SessionState {
  const ctx = useContext(SessionContext);
  if (!ctx) throw new Error('useSession must be used inside <SessionProvider>');
  return ctx;
}

/** Call from data loaders: a 401 means the session expired. */
export function isAuthError(err: unknown): boolean {
  return err instanceof ApiError && (err.status === 401 || err.status === 403);
}
