import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import { useAuth } from '../../store/authStore.jsx';
import Badge from './../../components/common/Badge.jsx';

const NAV = [
  { to: '/dashboard',  label: '⬛ Dashboard' },
  { to: '/employees',  label: '👤 Employees' },
  { to: '/assets',     label: '💻 Assets' },
  { to: '/tickets',    label: '🎫 Tickets' },
  { to: '/tools',      label: '🔧 Tools' },
  { to: '/m365',       label: '📧 M365' },
  { to: '/lifecycle',  label: '🔄 Lifecycle' },
  { to: '/audit',      label: '🔍 Audit' },
];

export default function AppLayout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  async function handleLogout() {
    await logout();
    navigate('/login');
  }

  return (
    <div style={S.root}>
      <nav style={S.nav}>
        <div style={S.brand}>IT Manager</div>

        <div style={S.userBox}>
          <div style={S.userEmail}>{user?.email}</div>
          <Badge value={user?.role} />
        </div>

        <ul style={S.navList}>
          {NAV.map(({ to, label }) => (
            <li key={to}>
              <NavLink
                to={to}
                style={({ isActive }) => ({ ...S.navLink, ...(isActive ? S.navLinkActive : {}) })}
              >
                {label}
              </NavLink>
            </li>
          ))}
          {user?.role === 'IT_ADMIN' && (
            <li key="/users">
              <NavLink
                to="/users"
                style={({ isActive }) => ({ ...S.navLink, ...(isActive ? S.navLinkActive : {}) })}
              >
                ⚙️ Users
              </NavLink>
            </li>
          )}
        </ul>

        <button style={S.logoutBtn} onClick={handleLogout}>Sign out</button>
      </nav>

      <main style={S.main}>
        <Outlet />
      </main>
    </div>
  );
}

const S = {
  root:          { display: 'flex', height: '100vh', background: '#f9fafb' },
  nav:           { width: 220, background: '#1e293b', display: 'flex', flexDirection: 'column', padding: '0 0 16px', flexShrink: 0 },
  brand:         { padding: '20px 20px 12px', fontSize: 16, fontWeight: 700, color: '#f1f5f9', letterSpacing: '.5px', borderBottom: '1px solid #334155' },
  userBox:       { padding: '12px 20px', borderBottom: '1px solid #334155', marginBottom: 8 },
  userEmail:     { fontSize: 12, color: '#94a3b8', marginBottom: 6, wordBreak: 'break-all' },
  navList:       { listStyle: 'none', padding: 0, margin: 0, flex: 1 },
  navLink:       { display: 'block', padding: '9px 20px', fontSize: 13, color: '#94a3b8', textDecoration: 'none', borderRadius: 0, transition: 'background .15s' },
  navLinkActive: { background: '#2563eb', color: '#fff', fontWeight: 600 },
  logoutBtn:     { margin: '0 16px', padding: '8px 0', background: 'none', border: '1px solid #334155', borderRadius: 8, color: '#94a3b8', cursor: 'pointer', fontSize: 13 },
  main:          { flex: 1, overflowY: 'auto', background: '#f9fafb' },
};
