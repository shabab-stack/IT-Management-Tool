import { useState, useEffect, useRef, useCallback } from 'react';
import { NavLink, Link, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../../store/authStore.jsx';
import { useConfirm } from '../common/ConfirmProvider.jsx';
import * as self from '../../api/self.js';
import * as dashboardApi from '../../api/dashboard.js';
import murzilliLogo from '../../assets/murzilli-logo.svg';

// Per-user "seen" tracking so a checked notification count clears (and stays
// cleared across reloads) until something new arrives.
const seenKey = (scope, uid) => `notifSeen:${scope}:${uid ?? 'anon'}`;
const getSeen = (scope, uid) => Number(localStorage.getItem(seenKey(scope, uid)) || 0);
const setSeen = (scope, uid, n) => { try { localStorage.setItem(seenKey(scope, uid), String(n)); } catch { /* ignore */ } };

// Bell notifications are derived (no server-side read flag), so we track "seen" by item
// identity in localStorage. The badge then counts only items NEW since the bell was last
// opened — e.g. 6 arrive, you open (all seen), 1 more arrives → badge shows 1, not 7.
const bellSeenKey = (uid) => `notifSeenItems:${uid ?? 'anon'}`;
const itemKey = (n) => `${n.type}:${n.ticket_id ?? n.request_id ?? n.asset_id ?? n.at ?? ''}`;
const loadSeenItems = (uid) => { try { return new Set(JSON.parse(localStorage.getItem(bellSeenKey(uid)) || '[]')); } catch { return new Set(); } };
const saveSeenItems = (uid, set) => { try { localStorage.setItem(bellSeenKey(uid), JSON.stringify([...set])); } catch { /* ignore */ } };

function NotificationBell() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const [data, setData]   = useState({ count: 0, items: [] });
  const [seenItems, setSeenItems] = useState(() => loadSeenItems(user?.id));
  const [open, setOpen]   = useState(false);
  const ref = useRef(null);
  const dataRef = useRef(data);
  dataRef.current = data;

  useEffect(() => { setSeenItems(loadSeenItems(user?.id)); }, [user?.id]);

  const reload = useCallback(async () => {
    try { const d = await self.getNotifications(); setData(d); return d; } catch { return null; }
  }, []);

  // Poll often enough that new notifications appear without a page refresh.
  useEffect(() => {
    let alive = true;
    async function load() { try { const d = await self.getNotifications(); if (alive) setData(d); } catch { /* ignore */ } }
    load();
    const id = setInterval(load, 20000);
    return () => { alive = false; clearInterval(id); };
  }, [user?.id]);

  useEffect(() => {
    function onClick(e) { if (!ref.current?.contains(e.target)) setOpen(false); }
    document.addEventListener('mousedown', onClick);
    return () => document.removeEventListener('mousedown', onClick);
  }, []);

  // Mark every currently-shown notification as seen (and prune keys that no longer exist).
  const markAllSeen = useCallback((items) => {
    const next = new Set((items ?? []).map(itemKey));
    saveSeenItems(user?.id, next);
    setSeenItems(next);
  }, [user?.id]);

  // Opening the panel = the user has checked their notifications. Fetch the latest first
  // so nothing that arrived since the last poll is missed, then clear the unread badge.
  function togglePanel() {
    const next = !open;
    setOpen(next);
    if (next) reload().then(d => markAllSeen((d ?? dataRef.current).items));
  }

  const unreadCount = (data.items ?? []).filter(n => !seenItems.has(itemKey(n))).length;

  return (
    <div ref={ref} style={{ position: 'relative' }}>
      <button className="bell-btn" onClick={togglePanel} title="Notifications" aria-label="Notifications">
        <i className="ti ti-bell" aria-hidden="true" />
        {unreadCount > 0 && (
          <span className="bell-badge">{unreadCount > 99 ? '99+' : unreadCount}</span>
        )}
      </button>
      {open && (
        <div style={{ position: 'absolute', right: 0, top: 'calc(100% + 8px)', width: 300, background: '#fff', border: '1px solid var(--border)', borderRadius: 10, boxShadow: '0 8px 32px rgba(0,0,0,.13)', zIndex: 200, overflow: 'hidden' }}>
          <div style={{ padding: '10px 14px', borderBottom: '1px solid var(--border)', fontSize: 12, fontWeight: 700 }}>Notifications</div>
          {data.items.length === 0
            ? <div style={{ padding: '18px 14px', fontSize: 12, color: 'var(--text2)', textAlign: 'center' }}>You’re all caught up.</div>
            : data.items.map((n, i) => {
                const dest = n.type === 'ticket_reply' ? '/my/tickets'
                  : n.type === 'request_decision' ? '/my/requests'
                  : '/my';
                const icon = n.type === 'ticket_reply' ? 'ti-message-dots'
                  : n.type === 'approval_request' ? 'ti-shield-check'
                  : n.type === 'request_decision' ? 'ti-package-import'
                  : 'ti-shield-exclamation';
                return (
                  <button key={i} onClick={() => { setOpen(false); navigate(dest); }}
                    style={{ display: 'flex', gap: 9, alignItems: 'flex-start', width: '100%', background: n.type === 'approval_request' ? '#faf5ff' : 'none', border: 'none', borderBottom: '1px solid var(--border)', padding: '10px 14px', cursor: 'pointer', textAlign: 'left' }}>
                    <i className={`ti ${icon}`} style={{ color: n.type === 'approval_request' ? '#7c3aed' : 'var(--primary)', fontSize: 15, marginTop: 1 }} />
                    <span style={{ fontSize: 12, color: 'var(--text1)', lineHeight: 1.4 }}>{n.text}</span>
                  </button>
                );
              })}
        </div>
      )}
    </div>
  );
}

// Sidebar shown to normal employees (READ_ONLY) — self-service only.
const EMPLOYEE_NAV_SECTIONS = [
  {
    label: 'My IT',
    items: [
      { to: '/my', icon: 'ti-home', label: 'Overview', end: true },
      { to: '/my/devices', icon: 'ti-device-laptop', label: 'My Devices' },
      { to: '/my/tools', icon: 'ti-apps', label: 'Tools & Licenses' },
      { to: '/my/tickets',  icon: 'ti-ticket',         label: 'Support Tickets' },
      { to: '/my/requests', icon: 'ti-package-import', label: 'Equipment Requests' },
      { to: '/my/help',     icon: 'ti-help-circle',    label: 'Help & FAQ' },
    ],
  },
];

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
    label: 'Infrastructure',
    items: [
      { to: '/servers', icon: 'ti-server',  label: 'Servers' },
      { to: '/network', icon: 'ti-network', label: 'Network' },
    ],
  },
  {
    label: 'Software',
    items: [
      { to: '/tools', icon: 'ti-apps',     label: 'Tools & Apps' },
      { to: '/m365',  icon: 'ti-mail-cog', label: 'M365 & Email' },
    ],
  },
  {
    label: 'Support',
    items: [
      { to: '/tickets',            icon: 'ti-ticket',         label: 'IT Tickets' },
      { to: '/equipment-requests', icon: 'ti-package-import', label: 'Equipment Requests' },
      { to: '/access-control',     icon: 'ti-lock-access',    label: 'Access Control' },
      { to: '/audit',              icon: 'ti-shield-check',   label: 'Audit Log' },
    ],
  },
];

const PANEL_META = {
  dashboard: { title: 'Dashboard',              sub: 'KPIs, alerts and recent activity' },
  employees:  { title: 'People & Employees',     sub: 'All employees, devices & tool assignments' },
  'employees/': { title: 'Employee Profile',      sub: 'Full profile, devices, tools & ticket history' },
  assets:     { title: 'Asset Register',         sub: 'Hardware inventory across all locations' },
  'assets/':  { title: 'Asset Profile',          sub: 'Device details, assignment & QR code' },
  servers:    { title: 'Servers',                sub: 'The servers we manage — specs, access & credentials' },
  network:    { title: 'Network',                sub: 'Network devices, passwords & connection details' },
  tickets:    { title: 'IT Support Tickets',     sub: 'Helpdesk queue & resolution tracking' },
  tools:          { title: 'Tools & Apps',           sub: 'SaaS inventory, seat usage & assignments' },
  subscriptions:  { title: 'Subscriptions & Billing', sub: 'Billing, renewals & cost management' },
  m365:       { title: 'Microsoft 365 & Access', sub: 'Licenses, groups & shared mailboxes' },
  lifecycle:  { title: 'Lifecycle Workflow',     sub: 'Onboarding & offboarding events' },
  audit:      { title: 'Audit Log',              sub: 'Immutable activity record — all mutations logged' },
  users:                { title: 'IT Staff Users',         sub: 'Platform access — people who can log in here' },
  'equipment-requests': { title: 'Equipment Requests',     sub: 'Pending and reviewed equipment requests from employees' },
  'access-control':     { title: 'Access Control',          sub: 'Permission matrix — who has access to which tools' },
  profile:      { title: 'My Profile',        sub: 'Manage your account details and password' },
  my:           { title: 'My Workspace',     sub: 'Your IT overview, profile & quick actions' },
  'my/devices': { title: 'My Devices',       sub: 'Hardware assigned to you' },
  'my/tools':   { title: 'Tools & Licenses', sub: 'Software and M365 licenses assigned to you' },
  'my/tickets':  { title: 'Support Tickets',     sub: 'Raise and track your IT requests' },
  'my/requests': { title: 'Equipment Requests', sub: 'Request hardware or peripherals from IT' },
  'my/help':     { title: 'Help & FAQ',          sub: 'Quick answers to common questions' },
};

export default function AppLayout() {
  const { user, logout } = useAuth();
  const confirm = useConfirm();
  const navigate = useNavigate();
  const location = useLocation();

  // READ_ONLY logins are employees only. IT staff (admin/manager) are employees too,
  // so they can drop into their personal self-service portal at /my and switch back.
  // The sidebar follows the route: under /my we show the employee nav for everyone.
  const isEmployee = user?.role === 'READ_ONLY';
  const inPortal = location.pathname.startsWith('/my');
  const showEmployeeNav = isEmployee || inPortal;
  const navSections = showEmployeeNav ? EMPLOYEE_NAV_SECTIONS : NAV_SECTIONS;

  const [badges, setBadges] = useState({});
  useEffect(() => {
    let alive = true;
    async function loadBadges() {
      try {
        const counts = showEmployeeNav
          ? await self.getBadgeCounts()
          : await dashboardApi.getBadgeCounts();
        if (!alive) return;
        if (showEmployeeNav) {
          setBadges({ '/my/tickets': counts.tickets, '/my/requests': counts.requests });
        } else {
          setBadges({ '/tickets': counts.tickets, '/equipment-requests': counts.requests });
        }
      } catch { /* ignore */ }
    }
    loadBadges();
    const id = setInterval(loadBadges, 60000);
    return () => { alive = false; clearInterval(id); };
  }, [showEmployeeNav]);

  // For employees, visiting a tab marks its notifications as seen so the badge clears.
  const [, bumpSeen] = useState(0);
  useEffect(() => {
    if (!showEmployeeNav) return;
    let changed = false;
    Object.keys(badges).forEach(route => {
      const onRoute = location.pathname === route || location.pathname.startsWith(route + '/');
      if (onRoute && (badges[route] || 0) > getSeen(route, user?.id)) {
        setSeen(route, user?.id, badges[route] || 0);
        changed = true;
      }
    });
    if (changed) bumpSeen(t => t + 1);
  }, [location.pathname, badges, isEmployee, user?.id]);

  const segment = location.pathname.replace('/', '') || (isEmployee ? 'my' : 'dashboard');
  const meta = PANEL_META[segment]
    ?? (segment.startsWith('employees/') ? PANEL_META['employees/'] : null)
    ?? (segment.startsWith('assets/')    ? PANEL_META['assets/']    : null)
    ?? (isEmployee ? PANEL_META.my : PANEL_META.dashboard);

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
          <Link to={showEmployeeNav ? '/my' : '/dashboard'} className="brand-link" aria-label="Go to home">
            <img src={murzilliLogo} alt="Murzilli Consulting" className="brand-logo" />
          </Link>
        </div>

        {navSections.map(section => (
          <div key={section.label} className="nav-section">
            <div className="nav-label">{section.label}</div>
            {section.items.map(item => {
              const count = badges[item.to] || 0;
              // Employees: only show the badge for counts they haven't seen yet.
              const showBadge = count > 0 && (!showEmployeeNav || count > getSeen(item.to, user?.id));
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.end}
                  className={({ isActive }) => `nav-item${isActive ? ' active' : ''}`}
                >
                  <i className={`ti ${item.icon}`} />
                  {item.label}
                  {showBadge && <span className="nav-badge">{count > 99 ? '99+' : count}</span>}
                </NavLink>
              );
            })}
          </div>
        ))}

        {user?.role === 'IT_ADMIN' && !showEmployeeNav && (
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
          {/* IT staff are employees too — let them hop into their personal self-service
              workspace (request equipment, own tickets/devices) and back to the console. */}
          {!isEmployee && (
            <button
              className="view-switch-btn"
              onClick={async () => {
                const toPortal = !inPortal;
                const ok = await confirm({
                  title: toPortal ? 'Switch to My Workspace?' : 'Back to Admin Console?',
                  message: toPortal
                    ? 'You’ll leave the IT admin console and open your personal employee workspace (your devices, tools, tickets and requests).'
                    : 'You’ll leave your personal workspace and return to the IT admin console.',
                  confirmLabel: toPortal ? 'Switch to My Workspace' : 'Back to Admin Console',
                });
                if (ok) navigate(toPortal ? '/my' : '/dashboard');
              }}
              title={inPortal ? 'Return to the IT admin console' : 'Open your personal employee workspace'}
            >
              <i className={`ti ${inPortal ? 'ti-arrow-back-up' : 'ti-user'}`} />
              {inPortal ? 'Back to Admin Console' : 'Switch to My Workspace'}
            </button>
          )}
          <NavLink to="/profile" className="user-card" style={{ textDecoration: 'none', display: 'flex', cursor: 'pointer' }}>
            <div className="user-av">{initials}</div>
            <div className="user-info">
              <div className="user-name">{user?.full_name || user?.email}</div>
              <div className="user-role">{user?.role?.replace(/_/g, ' ')}</div>
            </div>
          </NavLink>
          <button className="logout-btn" onClick={handleLogout}>
            <i className="ti ti-logout" /> Sign out
          </button>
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
            {/* Notifications are personal (your devices, tickets, requests), so the bell
                only belongs in the employee/workspace view. In the admin console it's
                hidden — switch to My Workspace to see personal alerts. */}
            {showEmployeeNav && <NotificationBell />}
          </div>
        </div>
        <div className="content">
          <Outlet />
        </div>
      </div>

    </div>
  );
}
