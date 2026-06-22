import { createBrowserRouter, Navigate, Outlet } from 'react-router-dom';
import { useAuth } from './store/authStore.jsx';
import AppLayout from './components/layout/AppLayout.jsx';
import LoginPage from './pages/auth/LoginPage.jsx';
import SignUpPage from './pages/auth/SignUpPage.jsx';
import SetPasswordPage from './pages/auth/SetPasswordPage.jsx';
import ForgotPasswordPage from './pages/auth/ForgotPasswordPage.jsx';
import ResetPasswordPage from './pages/auth/ResetPasswordPage.jsx';
import DashboardPage from './pages/dashboard/DashboardPage.jsx';
import EmployeesPage from './pages/employees/EmployeesPage.jsx';
import EmployeeProfilePage from './pages/employees/EmployeeProfilePage.jsx';
import AssetsPage from './pages/assets/AssetsPage.jsx';
import AssetProfilePage from './pages/assets/AssetProfilePage.jsx';
import TicketsPage from './pages/tickets/TicketsPage.jsx';
import ToolsPage from './pages/tools/ToolsPage.jsx';
import M365Page from './pages/m365/M365Page.jsx';
import LifecyclePage from './pages/lifecycle/LifecyclePage.jsx';
import AuditPage from './pages/audit/AuditPage.jsx';
import UsersPage from './pages/users/UsersPage.jsx';
import EquipmentRequestsPage from './pages/equipment-requests/EquipmentRequestsPage.jsx';
import AccessControlPage from './pages/access-control/AccessControlPage.jsx';
import ServersPage from './pages/infrastructure/ServersPage.jsx';
import NetworkPage from './pages/infrastructure/NetworkPage.jsx';
import PortalLayout from './pages/self/PortalLayout.jsx';
import OverviewPage from './pages/self/OverviewPage.jsx';
import DevicesPage from './pages/self/DevicesPage.jsx';
import ToolsLicensesPage from './pages/self/ToolsLicensesPage.jsx';
import MyTicketsPage from './pages/self/MyTicketsPage.jsx';
import MyRequestsPage from './pages/self/MyRequestsPage.jsx';
import HelpPage from './pages/self/HelpPage.jsx';
import DevicePage from './pages/public/DevicePage.jsx';
import ProfilePage from './pages/profile/ProfilePage.jsx';
import LandingPage from './pages/landing/LandingPage.jsx';

function RequireAuth() {
  const { user } = useAuth();
  if (!user) return <Navigate to="/login" replace />;
  return <Outlet />;
}

// Normal employees (READ_ONLY) only get the self-service portal — keep them out of IT staff pages.
function StaffOnly() {
  const { user } = useAuth();
  if (user?.role === 'READ_ONLY') return <Navigate to="/my" replace />;
  return <Outlet />;
}

export const router = createBrowserRouter([
  // Public — no login required
  { path: '/', element: <LandingPage /> },
  { path: '/device/:id', element: <DevicePage /> },
  { path: '/login', element: <LoginPage /> },
  { path: '/signup', element: <SignUpPage /> },
  { path: '/set-password',    element: <SetPasswordPage /> },
  { path: '/forgot-password', element: <ForgotPasswordPage /> },
  { path: '/reset-password',  element: <ResetPasswordPage /> },
  {
    element: <RequireAuth />,
    children: [
      {
        element: <AppLayout />,
        children: [
          { path: 'profile', element: <ProfilePage /> },
          {
            path: 'my',
            element: <PortalLayout />,
            children: [
              { index: true, element: <OverviewPage /> },
              { path: 'devices', element: <DevicesPage /> },
              { path: 'tools', element: <ToolsLicensesPage /> },
              { path: 'tickets',  element: <MyTicketsPage /> },
              { path: 'requests', element: <MyRequestsPage /> },
              { path: 'help',     element: <HelpPage /> },
            ],
          },
          {
            element: <StaffOnly />,
            children: [
              { path: 'dashboard',  element: <DashboardPage /> },
              { path: 'employees',    element: <EmployeesPage /> },
              { path: 'employees/:id', element: <EmployeeProfilePage /> },
              { path: 'assets',      element: <AssetsPage /> },
              { path: 'assets/:id',  element: <AssetProfilePage /> },
              { path: 'servers',     element: <ServersPage /> },
              { path: 'network',     element: <NetworkPage /> },
              { path: 'tickets',    element: <TicketsPage /> },
              { path: 'tools',      element: <ToolsPage /> },
              { path: 'm365',       element: <M365Page /> },
              { path: 'lifecycle',  element: <LifecyclePage /> },
              { path: 'audit',               element: <AuditPage /> },
              { path: 'equipment-requests',  element: <EquipmentRequestsPage /> },
              { path: 'access-control',      element: <AccessControlPage /> },
              { path: 'users',               element: <UsersPage /> },
            ],
          },
        ],
      },
    ],
  },
]);
