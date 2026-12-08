import { useState } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../auth/useAuth.js';

export default function Login() {
  const { user, ready, login } = useAuth(),
    navigate = useNavigate(),
    location = useLocation();
  const [username, setUsername] = useState(''),
    [password, setPassword] = useState(''),
    [error, setError] = useState(''),
    [busy, setBusy] = useState(false),
    [visible, setVisible] = useState(false);
  if (!ready) return <p className="p-8">Loading…</p>;
  if (user) return <Navigate replace to={user.role === 'admin' ? '/dashboard' : '/pos'} />;
  async function submit(event) {
    event.preventDefault();
    setError('');
    setBusy(true);
    try {
      const account = await login({ username, password });
      navigate(location.state?.from || (account.role === 'admin' ? '/dashboard' : '/pos'), {
        replace: true,
      });
    } catch {
      setError('Unable to sign in. Check your username and password.');
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="mx-auto mt-12 max-w-md rounded-xl bg-white p-8 shadow">
      <h1 className="text-2xl font-semibold">Sign in to Javapro POS</h1>
      <form onSubmit={submit} className="mt-6 space-y-4">
        <label className="block text-sm">
          Username
          <input
            autoComplete="username"
            required
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            className="mt-1 w-full rounded border p-3"
          />
        </label>
        <label className="block text-sm">
          Password
          <div className="mt-1 flex">
            <input
              autoComplete="current-password"
              required
              type={visible ? 'text' : 'password'}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full rounded-l border p-3"
            />
            <button
              type="button"
              onClick={() => setVisible(!visible)}
              className="rounded-r border border-l-0 px-3"
            >
              {visible ? 'Hide' : 'Show'}
            </button>
          </div>
        </label>
        {error && (
          <p role="alert" className="text-sm text-red-700">
            {error}
          </p>
        )}
        <button
          disabled={busy}
          className="w-full rounded bg-blue-700 p-3 font-medium text-white disabled:opacity-60"
        >
          {busy ? 'Signing in…' : 'Sign in'}
        </button>
      </form>
    </div>
  );
}
