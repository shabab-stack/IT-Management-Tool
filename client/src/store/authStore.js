import { createContext, useContext, useState, useCallback } from 'react';
import * as authApi from '../api/auth.js';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);

  const login = useCallback(async (email, password) => {
    const { accessToken } = await authApi.login(email, password);
    sessionStorage.setItem('accessToken', accessToken);
    const me = await authApi.me();
    setUser(me);
    return me;
  }, []);

  const logout = useCallback(async () => {
    await authApi.logout().catch(() => {});
    sessionStorage.removeItem('accessToken');
    setUser(null);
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

  return (
    <AuthContext.Provider value={{ user, login, logout, refreshSession }}>
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => useContext(AuthContext);
