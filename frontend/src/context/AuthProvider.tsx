import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { authApi } from '../api/auth';
import { setSessionExpiredHandler, tokenStore } from '../api/client';
import { useToast } from '../hooks/useToast';
import type { Role, User } from '../types/user';
import { AuthContext, type AuthContextValue, type AuthStatus } from './auth-context';

/**
 * One restore attempt per page load. React StrictMode runs effects twice in
 * development; sharing the promise avoids two refresh calls racing (the second
 * would present an already-rotated refresh token and end the session).
 */
let restorePromise: Promise<User | null> | null = null;

function restoreSession(): Promise<User | null> {
  restorePromise ??= authApi
    .refresh()
    .then((data) => data.user)
    .catch(() => null);
  return restorePromise;
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [status, setStatus] = useState<AuthStatus>('loading');
  const { showToast } = useToast();

  useEffect(() => {
    let active = true;
    restoreSession().then((restored) => {
      if (!active) return;
      setUser(restored);
      setStatus(restored ? 'authenticated' : 'unauthenticated');
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    setSessionExpiredHandler(() => {
      setUser(null);
      setStatus('unauthenticated');
      showToast('error', 'Your session has expired. Please sign in again.');
    });
    return () => setSessionExpiredHandler(null);
  }, [showToast]);

  const login = useCallback(async (email: string, password: string) => {
    const data = await authApi.login(email, password);
    restorePromise = Promise.resolve(data.user);
    setUser(data.user);
    setStatus('authenticated');
    return data.user;
  }, []);

  const logout = useCallback(async () => {
    try {
      await authApi.logout();
    } catch {
      // Logging out locally must succeed even if the server is unreachable.
      tokenStore.clear();
    }
    restorePromise = Promise.resolve(null);
    setUser(null);
    setStatus('unauthenticated');
  }, []);

  const updateUser = useCallback((next: User) => setUser(next), []);

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      status,
      isAuthenticated: status === 'authenticated',
      role: user?.role ?? null,
      login,
      logout,
      updateUser,
      hasRole: (...roles: Role[]) => !!user && roles.includes(user.role),
    }),
    [user, status, login, logout, updateUser],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
