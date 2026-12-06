import { Navigate, Route, Routes } from 'react-router-dom';
import AppLayout from './layouts/AppLayout.jsx';
import NotFound from './routes/NotFound.jsx';
import PlaceholderPage from './routes/PlaceholderPage.jsx';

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
    path: 'inventory',
    title: 'Inventory Management',
    description: 'Stock monitoring and movement workflows are planned for a later phase.',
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

function LoginPlaceholder() {
  return (
    <PlaceholderPage
      title="Login"
      description="Authentication is planned for a later phase. This development shell does not protect routes."
    />
  );
}

export default function App() {
  return (
    <Routes>
      <Route element={<AppLayout />}>
        <Route index element={<Navigate replace to="/dashboard" />} />
        <Route path="login" element={<LoginPlaceholder />} />
        {pages.map(({ path, title, description }) => (
          <Route
            key={path}
            path={path}
            element={<PlaceholderPage title={title} description={description} />}
          />
        ))}
      </Route>
      <Route path="*" element={<NotFound />} />
    </Routes>
  );
}
