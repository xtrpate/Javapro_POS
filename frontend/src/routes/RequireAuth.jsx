import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../auth/useAuth.js';
export default function RequireAuth({ roles }) {
  const { user, ready } = useAuth(),
    location = useLocation();
  if (!ready) return <p className="p-8">Loading…</p>;
  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  if (roles && !roles.includes(user.role))
    return <Navigate to="/unauthorized" replace state={{ from: location.pathname }} />;
  return <Outlet />;
}
