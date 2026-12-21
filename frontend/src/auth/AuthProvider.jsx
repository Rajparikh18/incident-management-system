import { useEffect, useState } from 'react';
import api, { clearCsrfToken } from '../api/client.js';
import AuthContext from './AuthContext.js';

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    const handleRefreshed = (event) => setUser(event.detail);
    const handleExpired = () => setUser(null);
    window.addEventListener('auth:refreshed', handleRefreshed);
    window.addEventListener('auth:expired', handleExpired);

    api.get('/auth/me')
      .then(({ data }) => {
        if (active) setUser(data.user);
      })
      .catch(() => {
        if (active) setUser(null);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
      window.removeEventListener('auth:refreshed', handleRefreshed);
      window.removeEventListener('auth:expired', handleExpired);
    };
  }, []);

  const signIn = async (credentials) => {
    const { data } = await api.post('/auth/login', credentials);
    clearCsrfToken();
    setUser(data.user);
    return data.user;
  };

  const signOut = async () => {
    try {
      await api.post('/auth/logout');
    } finally {
      clearCsrfToken();
      setUser(null);
    }
  };

  return <AuthContext value={{ user, loading, signIn, signOut }}>{children}</AuthContext>;
}