import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../../store/authStore.jsx';

const NAV_SECTIONS = [
  {
    label: 'Overview',
    items: [
      { to: '/dashboard', icon: 'ti-layout-dashboard', label: 'Dashboard' },
    ],
  },
  {
    label: 'People & Devices',
    items: [
      { to: '/employees', icon: 'ti-users',   label: 'Employees' },
      { to: '/assets',    icon: 'ti-package', label: 'Assets' },
      { to: '/lifecycle', icon: 'ti-route',   label: 'Lifecycle' },
    ],
  },
  {
    label: 'Software',
    items: [
      { to: '/tools',  icon: 'ti-apps',     label: 'Tools & Apps' },
      { to: '/m365',   icon: 'ti-mail-cog', label: 'M365 & Email' },
    ],
  },
  {
    label: 'Support',
    items: [
      { to: '/tickets', icon: 'ti-ticket', label: 'IT Tickets' },
      { to: '/audit',   icon: 'ti-shield-check', label: 'Audit Log' },
    ],
  },
];

const PANEL_META = {
  dashboard: { title: 'Dashboard',              sub: 'KPIs, alerts and recent activity' },
  employees:  { title: 'People & Employees',     sub: 'All employees, devices & tool assignments' },
  assets:     { title: 'Asset Register',         sub: 'Hardware inventory across all locations' },
  tickets:    { title: 'IT Support Tickets',     sub: 'Helpdesk queue & resolution tracking' },
  tools:      { title: 'Tools & Subscriptions',  sub: 'SaaS inventory, renewals & spend' },
  m365:       { title: 'Microsoft 365 & Access', sub: 'Licenses, groups, mailboxes & access reviews' },
  lifecycle:  { title: 'Lifecycle Workflow',     sub: 'Onboarding & offboarding events' },
  audit:      { title: 'Audit Log',              sub: 'Immutable activity record — all mutations logged' },
  users:      { title: 'IT Staff Users',         sub: 'Platform access — people who can log in here' },
};

export default function AppLayout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const segment = location.pathname.replace('/', '') || 'dashboard';
  const meta = PANEL_META[segment] ?? PANEL_META.dashboard;

  const initials = user?.full_name
    ? user.full_name.split(' ').map(w => w[0]).slice(0, 2).join('').toUpperCase()
    : (user?.email?.[0] ?? '?').toUpperCase();

  async function handleLogout() {
    await logout();
    navigate('/login');
  }

  return (
    <div style={{ display: 'flex', height: '100vh', width: '100%' }}>
      {/* ── Sidebar ── */}
      <nav className="sidebar">
        <div className="sidebar-logo">
          <div className="logo-icon"><i className="ti ti-cpu" /></div>
          <div>
            <div className="logo-text">IT Manager</div>
            <div className="logo-sub">v1.0 · {user?.role ?? 'USER'}</div>
          </div>
        </div>

        {NAV_SECTIONS.map(section => (
          <div key={section.label} className="nav-section">
            <div className="nav-label">{section.label}</div>
            {section.items.map(item => (
              <NavLink
                key={item.to}
                to={item.to}
                className={({ isActive }) => `nav-item${isActive ? ' active' : ''}`}
              >
                <i className={`ti ${item.icon}`} />
                {item.label}
              </NavLink>
            ))}
          </div>
        ))}

        {user?.role === 'IT_ADMIN' && (
          <div className="nav-section">
            <div className="nav-label">Admin</div>
            <NavLink
              to="/users"
              className={({ isActive }) => `nav-item${isActive ? ' active' : ''}`}
            >
              <i className="ti ti-user-cog" />
              IT Staff Users
            </NavLink>
          </div>
        )}

        <div className="sidebar-footer">
          <div className="user-card">
            <div className="user-av">{initials}</div>
            <div className="user-info">
              <div className="user-name">{user?.full_name || user?.email}</div>
              <div className="user-role">{user?.role?.replace(/_/g, ' ')}</div>
            </div>
            <i
              className="ti ti-logout"
              style={{ color: 'rgba(255,255,255,.56)', fontSize: 16, cursor: 'pointer', flexShrink: 0 }}
              onClick={handleLogout}
              title="Sign out"
            />
          </div>
        </div>
      </nav>

      {/* ── Main ── */}
      <div className="main">
        <div className="topbar">
          <div>
            <div className="topbar-title">{meta.title}</div>
            <div className="topbar-sub">{meta.sub}</div>
          </div>
          <div className="topbar-right">
            <button className="btn btn-ghost" style={{ fontSize: 11 }}>
              <i className="ti ti-bell" style={{ fontSize: 14 }} />
            </button>
          </div>
        </div>
        <div className="content">
          <Outlet />
        </div>
      </div>
    </div>
  );
}
