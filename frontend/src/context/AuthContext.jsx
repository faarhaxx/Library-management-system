import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import api from '../api/client';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => {
    try {
      const saved = localStorage.getItem('lms_user');
      return saved ? JSON.parse(saved) : null;
    } catch {
      return null;
    }
  });
  const [loading, setLoading] = useState(() => Boolean(localStorage.getItem('lms_access_token')));

  const persistAuth = useCallback((access, refresh, userData) => {
    if (access) localStorage.setItem('lms_access_token', access);
    if (refresh) localStorage.setItem('lms_refresh_token', refresh);
    if (userData) {
      localStorage.setItem('lms_user', JSON.stringify(userData));
      setUser(userData);
    }
  }, []);

  const clearAuth = useCallback(() => {
    localStorage.removeItem('lms_access_token');
    localStorage.removeItem('lms_refresh_token');
    localStorage.removeItem('lms_user');
    setUser(null);
  }, []);

  const fetchMe = useCallback(async () => {
    const token = localStorage.getItem('lms_access_token');
    if (!token) {
      setLoading(false);
      return null;
    }
    try {
      const res = await api.get('/accounts/auth/me/');
      localStorage.setItem('lms_user', JSON.stringify(res.data));
      setUser(res.data);
      return res.data;
    } catch {
      clearAuth();
      return null;
    } finally {
      setLoading(false);
    }
  }, [clearAuth]);

  useEffect(() => {
    fetchMe();
  }, [fetchMe]);

  const login = async (username, password) => {
    const res = await api.post('/accounts/auth/login/', { username, password });
    persistAuth(res.data.access, res.data.refresh, res.data.user);
    return res.data.user;
  };

  const register = async (payload) => {
    const res = await api.post('/accounts/auth/register/', payload);
    persistAuth(res.data.access, res.data.refresh, res.data.user);
    return res.data.user;
  };

  const logout = async () => {
    const refresh = localStorage.getItem('lms_refresh_token');
    try {
      if (refresh) {
        await api.post('/accounts/auth/logout/', { refresh });
      }
    } catch {
      // Ignore logout network error and clear local tokens regardless
    } finally {
      clearAuth();
    }
  };

  const role = user?.role || null;
  const value = {
    user,
    loading,
    role,
    isAuthenticated: Boolean(user),
    isAdmin: role === 'ADMIN',
    isLibrarian: role === 'LIBRARIAN',
    isStaff: role === 'ADMIN' || role === 'LIBRARIAN',
    isStudent: role === 'STUDENT',
    login,
    register,
    logout,
    refreshUser: fetchMe,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
