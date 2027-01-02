import { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { authApi } from '../api/endpoints';
import { getStoredAuth, setStoredAuth } from '../api/client';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [auth, setAuth] = useState(() => getStoredAuth());
  const [initializing, setInitializing] = useState(true);

  useEffect(() => {
    let active = true;

    async function verifySession() {
      const stored = getStoredAuth();
      if (!stored?.accessToken) {
        if (active) setInitializing(false);
        return;
      }
      try {
        const user = await authApi.me();
        if (active) {
          const latest = getStoredAuth();
          if (!latest?.accessToken) return;
          const updated = { ...latest, user };
          setStoredAuth(updated);
          setAuth(updated);
        }
      } catch {
        if (active) {
          const latest = getStoredAuth();
          if (!latest || latest.accessToken === stored.accessToken) {
            setStoredAuth(null);
            setAuth(null);
          }
        }
      } finally {
        if (active) setInitializing(false);
      }
    }

    verifySession();

    const handleExpired = () => setAuth(null);
    const handleRefreshed = (e) => setAuth(e.detail);
    const handleStorage = (e) => {
      if (e.key === 'bwms_auth') {
        setAuth(getStoredAuth());
      }
    };
    window.addEventListener('bwms:auth-expired', handleExpired);
    window.addEventListener('bwms:unauthorized', handleExpired);
    window.addEventListener('bwms:auth-refreshed', handleRefreshed);
    window.addEventListener('storage', handleStorage);
    return () => {
      active = false;
      window.removeEventListener('bwms:auth-expired', handleExpired);
      window.removeEventListener('bwms:unauthorized', handleExpired);
      window.removeEventListener('bwms:auth-refreshed', handleRefreshed);
      window.removeEventListener('storage', handleStorage);
    };
  }, []);

  const login = async (username, password) => {
    const data = await authApi.login({ username, password });
    setStoredAuth(data);
    setAuth(data);
    return data;
  };

  const logout = async () => {
    const latest = getStoredAuth();
    const refreshToken = auth?.refreshToken || latest?.refreshToken;
    const accessToken = auth?.accessToken || latest?.accessToken;
    setStoredAuth(null);
    setAuth(null);
    if (refreshToken || accessToken) {
      try {
        await authApi.logout(refreshToken, accessToken);
      } catch {
        // Ignore network errors on logout
      }
    }
  };

  const updateCurrentUser = (updatedUser) => {
    if (!updatedUser) return;
    setAuth((prev) => {
      const base = prev || getStoredAuth();
      if (!base?.accessToken) return prev;
      const next = { ...base, user: { ...base.user, ...updatedUser } };
      setStoredAuth(next);
      return next;
    });
  };

  const value = useMemo(() => {
    const user = auth?.user || null;
    const role = user?.role || null;
    return {
      user,
      role,
      isAuthenticated: Boolean(auth?.accessToken && user),
      initializing,
      isAdmin: role === 'ROLE_ADMIN',
      isManagerOrAdmin: role === 'ROLE_ADMIN' || role === 'ROLE_MANAGER',
      login,
      logout,
      updateCurrentUser,
    };
  }, [auth, initializing]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
