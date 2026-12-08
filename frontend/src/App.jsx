import { Navigate, Route, Routes } from 'react-router-dom';
import AppLayout from './layouts/AppLayout.jsx';
import NotFound from './routes/NotFound.jsx';
import PlaceholderPage from './routes/PlaceholderPage.jsx';
import Login from './routes/Login.jsx';
import RequireAuth from './routes/RequireAuth.jsx';
import Unauthorized from './routes/Unauthorized.jsx';
import { useAuth } from './auth/useAuth.js';
import ProductManagement from './features/products/ProductManagement.jsx';
import CategoryManagement from './features/products/CategoryManagement.jsx';
import InventoryManagement from './features/inventory/InventoryManagement.jsx';

const pages = [
  {
    path: 'dashboard',
    title: 'Dashboard',
    description: 'A starting point for operational summaries and reports.',
  },
  {
    path: 'pos',
    title: 'Point of Sale',
    description: 'Sales entry and checkout workflows will be added in a later phase.',
  },
  {
    path: 'products',
    title: 'Product Management',
    description: 'The product catalog and category tools are planned for a later phase.',
  },
  {
    path: 'sales',
    title: 'Sales History',
    description: 'Transaction history and receipts are planned for a later phase.',
  },
  {
    path: 'sales/:id',
    title: 'Transaction Details',
    description: 'Transaction details will be available after sales workflows are implemented.',
  },
  {
    path: 'users',
    title: 'User Management',
    description: 'Account and role management are planned for a later phase.',
  },
  {
    path: 'settings',
    title: 'Settings',
    description: 'Application settings will be added as requirements are confirmed.',
  },
];

export default function App() {
  const { user } = useAuth();
  return (
    <Routes>
      <Route path="login" element={<Login />} />
      <Route element={<RequireAuth />}>
        <Route element={<AppLayout />}>
          <Route
            index
            element={<Navigate replace to={user?.role === 'admin' ? '/dashboard' : '/pos'} />}
          />
          <Route path="unauthorized" element={<Unauthorized />} />
          <Route element={<RequireAuth roles={['admin']} />}>
            <Route path="products" element={<ProductManagement />} />
            <Route path="categories" element={<CategoryManagement />} />
            <Route path="inventory" element={<InventoryManagement />} />
            {pages
              .filter(({ path }) => ['dashboard', 'users', 'settings'].includes(path))
              .map(({ path, title, description }) => (
                <Route
                  key={path}
                  path={path}
                  element={<PlaceholderPage title={title} description={description} />}
                />
              ))}
          </Route>
          {pages
            .filter(({ path }) => ['pos', 'sales', 'sales/:id'].includes(path))
            .map(({ path, title, description }) => (
              <Route
                key={path}
                path={path}
                element={<PlaceholderPage title={title} description={description} />}
              />
            ))}
        </Route>
      </Route>
      <Route path="*" element={<NotFound />} />
    </Routes>
  );
}
