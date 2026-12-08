import { Link } from 'react-router-dom';
import { useAuth } from '../auth/useAuth.js';

export default function Unauthorized() {
  const { user } = useAuth();
  const home = user?.role === 'admin' ? '/dashboard' : '/pos';
  return (
    <section className="mx-auto max-w-xl rounded-xl border border-amber-200 bg-white p-8 shadow-sm">
      <p className="text-sm font-semibold uppercase tracking-wide text-amber-700">Access denied</p>
      <h1 className="mt-2 text-2xl font-semibold">You don’t have permission to view this page</h1>
      <p className="mt-3 text-slate-600">
        Your {user?.role} account cannot access this area. Contact an administrator if you need
        access.
      </p>
      <Link
        className="mt-6 inline-block rounded-lg bg-blue-700 px-4 py-2 text-sm text-white"
        to={home}
      >
        Return to your workspace
      </Link>
    </section>
  );
}
