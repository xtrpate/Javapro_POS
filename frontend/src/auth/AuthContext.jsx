import { useEffect, useMemo, useState } from 'react';
import { AuthContext } from './context.js';
import api, { setCsrfToken } from '../services/api.js';

let bootstrapPromise;

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null),
    [ready, setReady] = useState(false);
  useEffect(() => {
    bootstrapPromise ||= (async () => {
      try {
        const csrf = await api.get('/auth/csrf');
        setCsrfToken(csrf.data.data.csrfToken);
        const me = await api.get('/auth/me');
        setCsrfToken(me.data.data.csrfToken);
        return me.data.data.user;
      } catch {
        return null;
      }
    })();
    bootstrapPromise.then((account) => {
      setUser(account);
      setReady(true);
    });
  }, []);
  const value = useMemo(
    () => ({
      user,
      ready,
      async login(credentials) {
        const r = await api.post('/auth/login', credentials);
        setUser(r.data.data.user);
        setCsrfToken(r.data.data.csrfToken);
        return r.data.data.user;
      },
      async logout() {
        try {
          await api.post('/auth/logout');
        } finally {
          setUser(null);
          setCsrfToken(null);
        }
      },
    }),
    [user, ready],
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
