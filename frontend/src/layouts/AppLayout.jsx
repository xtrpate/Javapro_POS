import { NavLink, Outlet } from 'react-router-dom';
import {
  BarChart3,
  Boxes,
  ClipboardList,
  Cog,
  LayoutDashboard,
  Package,
  ScanLine,
  ShieldCheck,
  Tags,
  Wrench,
} from 'lucide-react';
import ApiStatus from '../components/common/ApiStatus.jsx';
import { useAuth } from '../auth/useAuth.js';
import { useNavigate } from 'react-router-dom';

const links = [
  { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/pos', label: 'Point of Sale', icon: ScanLine },
  { to: '/products', label: 'Products', icon: Package },
  { to: '/categories', label: 'Categories', icon: Tags },
  { to: '/inventory', label: 'Inventory', icon: Boxes },
  { to: '/sales', label: 'Sales History', icon: ClipboardList },
  { to: '/users', label: 'User Management', icon: ShieldCheck },
  { to: '/settings', label: 'Settings', icon: Cog },
];

export default function AppLayout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const visibleLinks = links.filter(
    ({ to }) => user?.role === 'admin' || ['/pos', '/sales'].includes(to),
  );
  return (
    <div className="min-h-screen bg-slate-100 text-slate-900 md:flex">
      <aside className="flex w-full flex-col bg-[#10243a] text-white md:min-h-screen md:w-64 md:shrink-0">
        <div className="flex items-center gap-3 border-b border-white/10 px-5 py-5">
          <div className="rounded-lg bg-blue-500/20 p-2 text-blue-200">
            <Wrench size={20} />
          </div>
          <div>
            <p className="font-semibold">Javapro POS</p>
            <p className="text-xs text-slate-400">Machinery Works</p>
          </div>
        </div>
        <nav
          className="flex gap-1 overflow-x-auto p-3 md:flex-1 md:flex-col"
          aria-label="Main navigation"
        >
          {visibleLinks.map(({ to, label, icon: Icon }) => (
            <NavLink
              key={to}
              to={to}
              className={({ isActive }) =>
                `flex shrink-0 items-center gap-3 rounded-lg px-3 py-2.5 text-sm transition ${isActive ? 'bg-blue-600 text-white' : 'text-slate-300 hover:bg-white/10 hover:text-white'}`
              }
            >
              <Icon size={17} />
              {label}
            </NavLink>
          ))}
        </nav>
        <div className="hidden border-t border-white/10 p-4 md:block">
          <div className="flex items-center gap-2 text-xs text-slate-400">
            <BarChart3 size={15} />
            Phase 2.4 inventory
          </div>
        </div>
      </aside>
      <div className="min-w-0 flex-1">
        <header className="flex min-h-16 items-center justify-between border-b border-slate-200 bg-white px-5 md:px-8">
          <p className="text-sm font-medium text-slate-600">Operations workspace</p>
          <span className="mr-auto ml-4 text-sm">
            {user?.firstName} {user?.lastName} · {user?.role}
          </span>
          <ApiStatus />
          <button
            className="ml-4 text-sm text-blue-700"
            onClick={async () => {
              await logout();
              navigate('/login', { replace: true });
            }}
          >
            Log out
          </button>
        </header>
        <main className="mx-auto max-w-7xl p-5 md:p-8">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
