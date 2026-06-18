import { createContext, useContext, useState, useCallback, useEffect, useRef } from 'react';
import * as authApi from '../api/auth.js';

const AuthContext = createContext(null);

const INACTIVITY_MS = 5 * 60 * 1000; // 5 minutes
const ACTIVITY_EVENTS = ['mousemove', 'mousedown', 'keydown', 'scroll', 'touchstart', 'click'];

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [initialising, setInitialising] = useState(true);
  const timerRef = useRef(null);

  const doLogout = useCallback(async () => {
    await authApi.logout().catch(() => {});
    sessionStorage.removeItem('accessToken');
    setUser(null);
  }, []);

  // Reset inactivity timer on any user interaction
  const resetTimer = useCallback(() => {
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(doLogout, INACTIVITY_MS);
  }, [doLogout]);

  // Attach/detach activity listeners whenever we have a logged-in user
  useEffect(() => {
    if (!user) {
      if (timerRef.current) clearTimeout(timerRef.current);
      return;
    }
    ACTIVITY_EVENTS.forEach(e => window.addEventListener(e, resetTimer, { passive: true }));
    resetTimer(); // start the clock
    return () => {
      ACTIVITY_EVENTS.forEach(e => window.removeEventListener(e, resetTimer));
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, [user, resetTimer]);

  // On mount: try to restore session via the HTTP-only refresh cookie
  useEffect(() => {
    authApi.refresh()
      .then(({ accessToken }) => {
        sessionStorage.setItem('accessToken', accessToken);
        return authApi.me();
      })
      .then(setUser)
      .catch(() => setUser(null))
      .finally(() => setInitialising(false));
  }, []);

  const login = useCallback(async (email, password) => {
    const { accessToken } = await authApi.login(email, password);
    sessionStorage.setItem('accessToken', accessToken);
    const me = await authApi.me();
    setUser(me);
    return me;
  }, []);

  const register = useCallback(async (data) => {
    const { accessToken } = await authApi.register(data);
    sessionStorage.setItem('accessToken', accessToken);
    const me = await authApi.me();
    setUser(me);
    return me;
  }, []);

  const logout = doLogout;

  // Merge fields into the current user without a token refresh (e.g. after a profile edit).
  // Never logs out — purely a local display update.
  const patchUser = useCallback((fields) => {
    setUser(u => (u ? { ...u, ...fields } : u));
  }, []);

  const refreshSession = useCallback(async () => {
    try {
      const { accessToken } = await authApi.refresh();
      sessionStorage.setItem('accessToken', accessToken);
      const me = await authApi.me();
      setUser(me);
    } catch {
      setUser(null);
    }
  }, []);

  // Don't render anything until we know whether the user is logged in
  if (initialising) return null;

  return (
    <AuthContext.Provider value={{ user, login, register, logout, refreshSession, patchUser }}>
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => useContext(AuthContext);
