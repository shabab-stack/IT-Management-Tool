import { useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { Card, Button, Chip, Alert } from '@heroui/react';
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
    <Card className="mb-4 overflow-hidden">
      <div className="flex items-center gap-3 px-[18px] py-[15px] border-b border-[var(--border)]">
        <i className={`ti ${icon} text-[var(--accent)] text-base`} />
        <div className="text-[13px] font-bold text-[var(--foreground)]">{title}</div>
        {sub && <div className="text-[11px] text-[var(--muted)]">{sub}</div>}
        {action && <div className="ml-auto flex gap-2 items-center">{action}</div>}
      </div>
      <div className="px-[18px] py-4">{children}</div>
    </Card>
  );
}

/* Small outline button used for panel actions */
function PanelAction({ onPress, children }) {
  return <Button variant="outline" size="sm" onPress={onPress}>{children}</Button>;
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
      {error && <Alert variant="danger" className="mb-4">{error}</Alert>}

      {/* KPI row */}
      <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-5 gap-3.5 mb-5">
        {[
          ['Active Employees', v('active_employees'), 'Headcount on record', 'ti-users', '/employees'],
          ['Active Assets', v('active_assets'), 'Tracked hardware', 'ti-package', '/assets'],
          ['Open Tickets', v('open_tickets'), 'Awaiting resolution', 'ti-ticket', '/tickets'],
          ['Monthly SaaS', loading ? '…' : data ? `€${Number(data.monthly_saas_spend ?? 0).toFixed(0)}` : '—', 'Tool subscriptions', 'ti-coin-euro', '/subscriptions'],
          ['M365 Licenses', v('active_licenses'), 'Active assignments', 'ti-mail-cog', '/m365'],
        ].map(([label, val, sub, icon, to]) => (
          <Card
            key={label}
            role="button"
            tabIndex={0}
            onClick={() => navigate(to)}
            onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); navigate(to); } }}
            className="group relative overflow-hidden p-4 text-left cursor-pointer transition-all duration-200 hover:-translate-y-0.5 hover:shadow-lg
                       before:absolute before:inset-y-0 before:left-0 before:w-1 before:bg-[var(--accent)] before:opacity-0 before:transition-opacity group-hover:before:opacity-100"
          >
            <div className="flex items-start justify-between">
              <div className="text-[10px] uppercase tracking-wider font-bold text-[var(--muted)] mb-1.5">{label}</div>
              <span className="flex items-center justify-center w-8 h-8 rounded-lg bg-[var(--accent-soft)] text-[var(--accent)] shrink-0">
                <i className={`ti ${icon} text-base`} />
              </span>
            </div>
            <div className="text-[28px] leading-none font-bold font-mono text-[var(--foreground)]">{val}</div>
            <div className="text-[11px] text-[var(--muted)] mt-1.5">{sub}</div>
          </Card>
        ))}
      </div>

      {/* Status breakdowns */}
      <div className="dash-grid">
        <Panel icon="ti-ticket" title="Tickets by Status" sub={`${(tickets ?? []).length} total`}
          action={<PanelAction onPress={() => navigate('/tickets')}>Open <i className="ti ti-arrow-right" /></PanelAction>}>
          <Bars rows={ticketRows} />
        </Panel>
        <Panel icon="ti-package" title="Assets by Status" sub={`${(assets ?? []).length} total`}
          action={<PanelAction onPress={() => navigate('/assets')}>Open <i className="ti ti-arrow-right" /></PanelAction>}>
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
            <div className="flex flex-wrap gap-1.5">
              {warranty.d30.slice(0, 8).map(a => (
                <Chip key={a.id} variant="soft" color="default" size="sm">{a.name}</Chip>
              ))}
            </div>
          )}
        </Panel>

        <Panel icon="ti-coin-euro" title="Top SaaS Spend" sub="Monthly, active tools"
          action={<PanelAction onPress={() => navigate('/subscriptions')}>Manage <i className="ti ti-arrow-right" /></PanelAction>}>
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
          action={<PanelAction onPress={() => navigate('/audit')}>View all <i className="ti ti-arrow-right" /></PanelAction>}>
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
      <Card className="mb-4 overflow-hidden">
        <div className="flex items-center gap-3 px-[18px] py-[15px] border-b border-[var(--border)]">
          <i className="ti ti-download text-[var(--accent)] text-base" />
          <div className="text-[13px] font-bold text-[var(--foreground)]">CSV Exports</div>
          <div className="text-[11px] text-[var(--muted)]">Download current data snapshots</div>
          <div className="ml-auto">
            <Button variant="outline" size="sm" onPress={reload}>
              <i className="ti ti-refresh" /> Refresh KPIs
            </Button>
          </div>
        </div>
        <div className="px-[18px] py-4 flex gap-2.5 flex-wrap">
          {MODULES.map(m => (
            <Button key={m} variant="outline" size="sm" onPress={() => download(m)}>
              <i className="ti ti-file-download" />
              {m.charAt(0).toUpperCase() + m.slice(1)}
            </Button>
          ))}
        </div>
      </Card>

      {/* Quick start */}
      <Card className="mb-4 overflow-hidden">
        <div className="flex items-center gap-3 px-[18px] py-[15px] border-b border-[var(--border)]">
          <i className="ti ti-info-circle text-[var(--accent)] text-base" />
          <div className="text-[13px] font-bold text-[var(--foreground)]">Quick Start</div>
        </div>
        <div className="pb-1">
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
      </Card>
    </div>
  );
}
