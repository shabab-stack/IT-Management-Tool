import { createBrowserRouter, Navigate, Outlet } from 'react-router-dom';
import { useAuth } from './store/authStore.jsx';
import AppLayout from './components/layout/AppLayout.jsx';
import LoginPage from './pages/auth/LoginPage.jsx';
import DashboardPage from './pages/dashboard/DashboardPage.jsx';
import EmployeesPage from './pages/employees/EmployeesPage.jsx';
import AssetsPage from './pages/assets/AssetsPage.jsx';
import TicketsPage from './pages/tickets/TicketsPage.jsx';
import ToolsPage from './pages/tools/ToolsPage.jsx';
import M365Page from './pages/m365/M365Page.jsx';
import LifecyclePage from './pages/lifecycle/LifecyclePage.jsx';
import AuditPage from './pages/audit/AuditPage.jsx';
import UsersPage from './pages/users/UsersPage.jsx';
import DevicePage from './pages/public/DevicePage.jsx';

function RequireAuth() {
  const { user } = useAuth();
  if (!user) return <Navigate to="/login" replace />;
  return <Outlet />;
}

export const router = createBrowserRouter([
  // Public — no login required (QR scan target)
  { path: '/device/:id', element: <DevicePage /> },
  { path: '/login', element: <LoginPage /> },
  {
    element: <RequireAuth />,
    children: [
      {
        element: <AppLayout />,
        children: [
          { index: true, element: <Navigate to="/dashboard" replace /> },
          { path: 'dashboard',  element: <DashboardPage /> },
          { path: 'employees',  element: <EmployeesPage /> },
          { path: 'assets',     element: <AssetsPage /> },
          { path: 'tickets',    element: <TicketsPage /> },
          { path: 'tools',      element: <ToolsPage /> },
          { path: 'm365',       element: <M365Page /> },
          { path: 'lifecycle',  element: <LifecyclePage /> },
          { path: 'audit',      element: <AuditPage /> },
          { path: 'users',      element: <UsersPage /> },
        ],
      },
    ],
  },
]);
