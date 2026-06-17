import { useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAsync } from '../../hooks/useAsync.js';
import { kpis } from '../../api/dashboard.js';
import { list as listAssets } from '../../api/assets.js';
import { list as listTickets } from '../../api/tickets.js';
import { list as listTools } from '../../api/tools.js';
import { list as listEmployees } from '../../api/employees.js';
import * as auditApi from '../../api/audit.js';

const BASE = (import.meta.env.VITE_API_URL ?? 'http://localhost:3000') + '/api';
const MODULES = ['employees', 'assets', 'tickets', 'tools'];

const TICKET_STATUSES = [
  ['OPEN', 'Open', '#b45309'],
  ['IN_PROGRESS', 'In Progress', '#2563eb'],
  ['PENDING', 'Pending', '#6b7280'],
  ['RESOLVED', 'Resolved', '#15803d'],
  ['CLOSED', 'Closed', '#374151'],
];
const ASSET_STATUSES = [
  ['AVAILABLE', 'Available', '#15803d'],
  ['ASSIGNED', 'Assigned', '#581b4e'],
  ['REPAIR', 'Repair', '#b45309'],
  ['RETIRED', 'Retired', '#6b7280'],
];

function daysUntil(d) { return d ? Math.round((new Date(d) - Date.now()) / 86400000) : null; }
function timeAgo(d) {
  const s = (Date.now() - new Date(d)) / 1000;
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  return `${Math.floor(s / 86400)}d ago`;
}

async function download(module) {
  const res = await fetch(`${BASE}/dashboard/export/${module}`, {
    headers: { Authorization: `Bearer ${sessionStorage.getItem('accessToken')}` },
  });
  if (!res.ok) return;
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = `${module}-export.csv`; a.click();
  URL.revokeObjectURL(url);
}

/* Horizontal labelled bars */
function Bars({ rows }) {
  const max = Math.max(1, ...rows.map(r => r.count));
  if (rows.every(r => r.count === 0)) return <div style={{ fontSize: 12, color: 'var(--text2)' }}>No data yet.</div>;
  return rows.map(r => (
    <div key={r.label} style={{ marginBottom: 9 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, marginBottom: 3 }}>
        <span style={{ color: 'var(--text1)' }}>{r.label}</span>
        <span style={{ color: 'var(--text2)', fontFamily: "'IBM Plex Mono',monospace" }}>{r.count}</span>
      </div>
      <div style={{ height: 6, background: 'var(--bg3)', borderRadius: 9999 }}>
        {/* Uniform brand colour — the row label already identifies each status. */}
        <div style={{ height: '100%', width: `${(r.count / max) * 100}%`, background: 'var(--primary)', borderRadius: 9999 }} />
      </div>
    </div>
  ));
}

function Panel({ icon, title, sub, action, children }) {
  return (
    <div className="section">
      <div className="section-header">
        <i className={`ti ${icon}`} style={{ color: 'var(--primary)', fontSize: 16 }} />
        <div className="section-title">{title}</div>
        {sub && <div className="section-sub">{sub}</div>}
        {action && <div className="section-actions">{action}</div>}
      </div>
      <div style={{ padding: '16px 18px' }}>{children}</div>
    </div>
  );
}

export default function DashboardPage() {
  const navigate = useNavigate();
  const { data, loading, error, reload } = useAsync(kpis);
  const { data: assets }    = useAsync(listAssets);
  const { data: tickets }   = useAsync(listTickets);
  const { data: tools }     = useAsync(listTools);
  const { data: employees } = useAsync(listEmployees);
  // Audit needs the `audit` permission — swallow 403 for READ_ONLY users.
  const { data: audit }     = useAsync(() => auditApi.list({ limit: 8 }).catch(() => []));

  const v = (key) => loading ? '…' : (data?.[key] ?? '—');

  const ticketRows = useMemo(() =>
    TICKET_STATUSES.map(([code, label, color]) => ({ label, color, count: (tickets ?? []).filter(t => t.status === code).length })),
    [tickets]);

  const assetRows = useMemo(() =>
    ASSET_STATUSES.map(([code, label, color]) => ({ label, color, count: (assets ?? []).filter(a => a.status === code).length })),
    [assets]);

  const warranty = useMemo(() => {
    const list = (assets ?? []).filter(a => a.status !== 'RETIRED');
    const within = (lo, hi) => list.filter(a => { const d = daysUntil(a.warranty_expires_at); return d !== null && d >= lo && d <= hi; });
    return { d30: within(0, 30), d60: within(31, 60), d90: within(61, 90) };
  }, [assets]);

  const topTools = useMemo(() =>
    [...(tools ?? [])].filter(t => !t.is_deprecated)
      .sort((a, b) => Number(b.monthly_cost || 0) - Number(a.monthly_cost || 0))
      .slice(0, 5),
    [tools]);

  const byDept = useMemo(() => {
    const m = {};
    (employees ?? []).forEach(e => { const k = e.department || 'Unassigned'; m[k] = (m[k] || 0) + 1; });
    return Object.entries(m).sort((a, b) => b[1] - a[1]);
  }, [employees]);

  return (
    <div>
      {error && <div className="field-error" style={{ marginBottom: 16 }}>{error}</div>}

      {/* KPI row */}
      <div className="stats-row dashboard-kpis">
        <div className="stat-card"><div className="stat-label">Active Employees</div><div className="stat-val">{v('active_employees')}</div><div className="stat-sub">Headcount on record</div></div>
        <div className="stat-card"><div className="stat-label">Active Assets</div><div className="stat-val">{v('active_assets')}</div><div className="stat-sub">Tracked hardware</div></div>
        <div className="stat-card"><div className="stat-label">Open Tickets</div><div className="stat-val">{v('open_tickets')}</div><div className="stat-sub">Awaiting resolution</div></div>
        <div className="stat-card"><div className="stat-label">Monthly SaaS</div><div className="stat-val">{loading ? '…' : data ? `€${Number(data.monthly_saas_spend ?? 0).toFixed(0)}` : '—'}</div><div className="stat-sub">Tool subscriptions</div></div>
        <div className="stat-card"><div className="stat-label">M365 Licenses</div><div className="stat-val">{v('active_licenses')}</div><div className="stat-sub">Active assignments</div></div>
      </div>

      {/* Status breakdowns */}
      <div className="dash-grid">
        <Panel icon="ti-ticket" title="Tickets by Status" sub={`${(tickets ?? []).length} total`}
          action={<button className="btn btn-ghost" style={{ fontSize: 11 }} onClick={() => navigate('/tickets')}>Open <i className="ti ti-arrow-right" /></button>}>
          <Bars rows={ticketRows} />
        </Panel>
        <Panel icon="ti-package" title="Assets by Status" sub={`${(assets ?? []).length} total`}
          action={<button className="btn btn-ghost" style={{ fontSize: 11 }} onClick={() => navigate('/assets')}>Open <i className="ti ti-arrow-right" /></button>}>
          <Bars rows={assetRows} />
        </Panel>
      </div>

      {/* Warranty + spend */}
      <div className="dash-grid">
        <Panel icon="ti-shield-half" title="Warranty Expiring" sub="Next 90 days">
          <div style={{ display: 'flex', gap: 10, marginBottom: warranty.d30.length ? 14 : 0 }}>
            {[['≤ 30 days', warranty.d30], ['31–60', warranty.d60], ['61–90', warranty.d90]].map(([label, items]) => (
              <div key={label} style={{ flex: 1, background: 'var(--bg3)', borderRadius: 10, padding: '12px 14px', textAlign: 'center' }}>
                <div style={{ fontSize: 22, fontWeight: 800, color: 'var(--primary)' }}>{items.length}</div>
                <div style={{ fontSize: 10, color: 'var(--text2)', marginTop: 2 }}>{label}</div>
              </div>
            ))}
          </div>
          {warranty.d30.length > 0 && (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
              {warranty.d30.slice(0, 8).map(a => (
                <span key={a.id} className="chip">{a.name}</span>
              ))}
            </div>
          )}
        </Panel>

        <Panel icon="ti-coin-euro" title="Top SaaS Spend" sub="Monthly, active tools"
          action={<button className="btn btn-ghost" style={{ fontSize: 11 }} onClick={() => navigate('/subscriptions')}>Manage <i className="ti ti-arrow-right" /></button>}>
          {topTools.length === 0 ? <div style={{ fontSize: 12, color: 'var(--text2)' }}>No tools yet.</div> : topTools.map(t => (
            <div key={t.id} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '8px 0', borderBottom: '1px solid var(--border)' }}>
              <span style={{ fontSize: 12, color: 'var(--text1)', fontWeight: 600 }}>{t.name}</span>
              <span style={{ fontSize: 12, fontFamily: "'IBM Plex Mono',monospace", color: 'var(--text2)' }}>€{Number(t.monthly_cost || 0).toLocaleString()}/mo</span>
            </div>
          ))}
        </Panel>
      </div>

      {/* Activity + headcount */}
      <div className="dash-grid">
        <Panel icon="ti-history" title="Recent Activity" sub="Latest audit events"
          action={<button className="btn btn-ghost" style={{ fontSize: 11 }} onClick={() => navigate('/audit')}>View all <i className="ti ti-arrow-right" /></button>}>
          {(audit ?? []).length === 0 ? (
            <div style={{ fontSize: 12, color: 'var(--text2)' }}>No recent activity (or insufficient permission).</div>
          ) : (audit ?? []).map(a => (
            <div key={a.id} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '8px 0', borderBottom: '1px solid var(--border)' }}>
              <div style={{ width: 28, height: 28, borderRadius: 8, background: 'var(--primary-soft)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                <i className="ti ti-point-filled" style={{ color: 'var(--primary)', fontSize: 14 }} />
              </div>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontSize: 12, color: 'var(--text1)' }}>
                  <strong>{a.actor_name ?? 'System'}</strong> · {a.action} <span style={{ color: 'var(--text2)' }}>{a.entity}</span>
                </div>
              </div>
              <span style={{ fontSize: 11, color: 'var(--text2)', fontFamily: "'IBM Plex Mono',monospace", whiteSpace: 'nowrap' }}>{timeAgo(a.created_at)}</span>
            </div>
          ))}
        </Panel>

        <Panel icon="ti-building" title="Headcount by Department" sub={`${(employees ?? []).length} active`}>
          {byDept.length === 0 ? <div style={{ fontSize: 12, color: 'var(--text2)' }}>No employees yet.</div> :
            <Bars rows={byDept.map(([dept, count], i) => ({ label: dept, count, color: ['#581b4e', '#7c3aed', '#2563eb', '#0891b2', '#15803d', '#b45309'][i % 6] }))} />}
        </Panel>
      </div>

      {/* CSV exports */}
      <div className="section">
        <div className="section-header">
          <i className="ti ti-download" style={{ color: 'var(--primary)', fontSize: 16 }} />
          <div className="section-title">CSV Exports</div>
          <div className="section-sub">Download current data snapshots</div>
          <div className="section-actions">
            <button className="btn btn-ghost" style={{ fontSize: 11 }} onClick={reload}>
              <i className="ti ti-refresh" style={{ fontSize: 13 }} /> Refresh KPIs
            </button>
          </div>
        </div>
        <div style={{ padding: '16px 18px', display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          {MODULES.map(m => (
            <button key={m} className="btn btn-ghost" style={{ fontSize: 12 }} onClick={() => download(m)}>
              <i className="ti ti-file-download" style={{ fontSize: 14 }} />
              {m.charAt(0).toUpperCase() + m.slice(1)}
            </button>
          ))}
        </div>
      </div>

      {/* Quick start */}
      <div className="section">
        <div className="section-header">
          <i className="ti ti-info-circle" style={{ color: 'var(--primary)', fontSize: 16 }} />
          <div className="section-title">Quick Start</div>
        </div>
        <div style={{ padding: '0 0 4px' }}>
          {[
            { icon: 'ti-users',   label: 'Add an employee',   sub: 'Go to Employees → Add Employee to onboard a new hire', to: '/employees' },
            { icon: 'ti-package', label: 'Register an asset', sub: 'Go to Assets → New Asset to add hardware to your inventory', to: '/assets' },
            { icon: 'ti-ticket',  label: 'Open a ticket',     sub: 'Go to IT Tickets → New Ticket to log a support request', to: '/tickets' },
            { icon: 'ti-route',   label: 'Run onboarding',    sub: 'Go to Lifecycle → Onboard to provision a complete new joiner package', to: '/lifecycle' },
          ].map((item, i, arr) => (
            <div key={item.label} onClick={() => navigate(item.to)}
              style={{ display: 'flex', alignItems: 'center', gap: 14, padding: '12px 18px', cursor: 'pointer', borderBottom: i < arr.length - 1 ? '1px solid var(--border)' : 'none' }}>
              <div style={{ width: 34, height: 34, borderRadius: 8, background: 'var(--primary-soft)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                <i className={`ti ${item.icon}`} style={{ color: 'var(--primary)', fontSize: 16 }} />
              </div>
              <div style={{ flex: 1 }}>
                <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--black)' }}>{item.label}</div>
                <div style={{ fontSize: 11, color: 'var(--text2)', marginTop: 2 }}>{item.sub}</div>
              </div>
              <i className="ti ti-chevron-right" style={{ color: 'var(--text2)', fontSize: 16 }} />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
