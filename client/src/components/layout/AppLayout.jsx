import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import { useAuth } from '../../store/authStore.js';

const NAV = [
  { to: '/dashboard',  label: 'Dashboard' },
  { to: '/employees',  label: 'Employees' },
  { to: '/assets',     label: 'Assets' },
  { to: '/tickets',    label: 'Tickets' },
  { to: '/tools',      label: 'Tools' },
  { to: '/m365',       label: 'M365' },
  { to: '/lifecycle',  label: 'Lifecycle' },
  { to: '/audit',      label: 'Audit' },
];

export default function AppLayout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  async function handleLogout() {
    await logout();
    navigate('/login');
  }

  return (
    <div style={{ display: 'flex', height: '100vh' }}>
      <nav style={{ width: 200, borderRight: '1px solid #ccc', padding: 16 }}>
        <p><strong>{user?.email}</strong><br /><small>{user?.role}</small></p>
        <ul style={{ listStyle: 'none', padding: 0 }}>
          {NAV.map(({ to, label }) => (
            <li key={to}><NavLink to={to}>{label}</NavLink></li>
          ))}
        </ul>
        <button onClick={handleLogout}>Logout</button>
      </nav>
      <main style={{ flex: 1, padding: 24, overflow: 'auto' }}>
        <Outlet />
      </main>
    </div>
  );
}
