import React, { createContext, useState, useContext, useEffect, useCallback } from 'react';
import { queryClientInstance } from '@/lib/query-client';

const AuthContext = createContext(null);

function readUserFromStorage() {
  for (const key of ['user', 'userInfo']) {
    try {
      const raw = localStorage.getItem(key);
      if (!raw) continue;
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') {
        return parsed.user && typeof parsed.user === 'object' ? parsed.user : parsed;
      }
    } catch {
      // ignore malformed JSON
    }
  }
  return null;
}

function readTokenFromStorage() {
  try {
    const rawInfo = localStorage.getItem('userInfo');
    const parsedInfo = rawInfo ? JSON.parse(rawInfo) : null;
    return (
      localStorage.getItem('token') ||
      localStorage.getItem('authToken') ||
      parsedInfo?.token ||
      parsedInfo?.accessToken ||
      ''
    );
  } catch {
    return localStorage.getItem('token') || localStorage.getItem('authToken') || '';
  }
}

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [isLoadingAuth, setIsLoadingAuth] = useState(true);
  const [authChecked, setAuthChecked] = useState(false);
  const [authError, setAuthError] = useState(null);

  const checkUserAuth = useCallback(() => {
    try {
      setIsLoadingAuth(true);
      setAuthError(null);

      const token = readTokenFromStorage();
      const storedUser = readUserFromStorage();

      if (token && storedUser) {
        setUser(storedUser);
        setIsAuthenticated(true);
      } else {
        setUser(null);
        setIsAuthenticated(false);
      }
    } catch (error) {
      console.error('Auth check failed:', error);
      setUser(null);
      setIsAuthenticated(false);
      setAuthError({ type: 'auth_required', message: 'Failed to restore session' });
    } finally {
      setIsLoadingAuth(false);
      setAuthChecked(true);
    }
  }, []);

  useEffect(() => {
    checkUserAuth();
    const onStorage = () => checkUserAuth();
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, [checkUserAuth]);

  const setSession = useCallback(({ token, user: nextUser }) => {
    const cleanToken = token || '';
    const cleanUser = nextUser || {};
    localStorage.setItem('token', cleanToken);
    localStorage.setItem('user', JSON.stringify(cleanUser));
    localStorage.setItem('userInfo', JSON.stringify({ ...cleanUser, token: cleanToken }));
    setUser(cleanUser);
    setIsAuthenticated(Boolean(cleanToken));
    setAuthError(null);
  }, []);

  const logout = useCallback(() => {
    localStorage.removeItem('token');
    localStorage.removeItem('authToken');
    localStorage.removeItem('user');
    localStorage.removeItem('userInfo');
    queryClientInstance.clear();
    setUser(null);
    setIsAuthenticated(false);
    setAuthError(null);
    window.location.replace('/login');
  }, []);

  const navigateToLogin = useCallback(() => {
    window.location.replace('/login');
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        isAuthenticated,
        isLoadingAuth,
        isLoadingPublicSettings: false,
        authChecked,
        authError,
        setSession,
        logout,
        checkUserAuth,
        navigateToLogin,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};