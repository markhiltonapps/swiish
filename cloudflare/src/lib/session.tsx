import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { isManager, type SessionAccount, type SessionUser } from '../../shared/types';
import { api, ApiError } from './api';

interface SessionPayload {
  user: SessionUser | null;
  account?: SessionAccount;
  needs_setup?: boolean;
  app_name?: string;
}

export interface SetupInput {
  admin_password: string;
  account_name: string;
  name: string;
  email: string;
  password: string;
}

export interface SignupInput {
  name: string;
  email: string;
  password: string;
  company: string;
  website: string;
}

interface SessionState {
  loading: boolean;
  user: SessionUser | null;
  account: SessionAccount | null;
  /** Owner or admin of the account. */
  manager: boolean;
  needsSetup: boolean;
  appName: string;
  login: (email: string, password: string) => Promise<void>;
  setup: (input: SetupInput) => Promise<void>;
  signup: (input: SignupInput) => Promise<void>;
  changePassword: (current: string, next: string) => Promise<void>;
  logout: () => Promise<void>;
  refresh: () => Promise<void>;
}

const SessionContext = createContext<SessionState | null>(null);

export function SessionProvider({ children }: { children: ReactNode }) {
  const [loading, setLoading] = useState(true);
  const [user, setUser] = useState<SessionUser | null>(null);
  const [account, setAccount] = useState<SessionAccount | null>(null);
  const [needsSetup, setNeedsSetup] = useState(false);
  const [appName, setAppName] = useState('Digital Cards');

  const apply = useCallback((d: SessionPayload) => {
    setUser(d.user ?? null);
    setAccount(d.account ?? null);
    setNeedsSetup(Boolean(d.needs_setup));
    if (d.app_name) setAppName(d.app_name);
  }, []);

  const refresh = useCallback(async () => {
    try {
      const res = await fetch('/api/auth/me', { credentials: 'same-origin' });
      apply((await res.json().catch(() => ({ user: null }))) as SessionPayload);
    } catch {
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, [apply]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  useEffect(() => {
    document.title = appName;
  }, [appName]);

  const login = useCallback(
    async (email: string, password: string) => apply(await api<SessionPayload>('/api/auth/login', { body: { email, password } })),
    [apply],
  );

  const setup = useCallback(async (input: SetupInput) => apply(await api<SessionPayload>('/api/auth/setup', { body: input })), [apply]);

  const signup = useCallback(async (input: SignupInput) => apply(await api<SessionPayload>('/api/auth/signup', { body: input })), [apply]);

  const changePassword = useCallback(
    async (current: string, next: string) =>
      apply(await api<SessionPayload>('/api/auth/password', { method: 'PUT', body: { current_password: current, new_password: next } })),
    [apply],
  );

  const logout = useCallback(async () => {
    await api('/api/auth/logout', { method: 'POST' }).catch(() => undefined);
    setUser(null);
    setAccount(null);
  }, []);

  return (
    <SessionContext.Provider
      value={{ loading, user, account, manager: isManager(user?.role), needsSetup, appName, login, setup, signup, changePassword, logout, refresh }}
    >
      {children}
    </SessionContext.Provider>
  );
}

export function useSession(): SessionState {
  const ctx = useContext(SessionContext);
  if (!ctx) throw new Error('useSession must be used inside <SessionProvider>');
  return ctx;
}

/** Call from data loaders: a 401 means the session expired or was signed out elsewhere. */
export function isAuthError(err: unknown): boolean {
  return err instanceof ApiError && err.status === 401;
}
