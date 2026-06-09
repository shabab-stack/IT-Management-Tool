import { useAsync } from '../../hooks/useAsync.js';
import { kpis } from '../../api/dashboard.js';

const BASE = (import.meta.env.VITE_API_URL ?? 'http://localhost:3000') + '/api';
const MODULES = ['employees', 'assets', 'tickets', 'tools'];

async function download(module) {
  const res = await fetch(`${BASE}/dashboard/export/${module}`, {
    headers: { Authorization: `Bearer ${sessionStorage.getItem('accessToken')}` },
  });
  if (!res.ok) return;
  const blob = await res.blob();
  const url  = URL.createObjectURL(blob);
  const a    = document.createElement('a');
  a.href = url; a.download = `${module}-export.csv`; a.click();
  URL.revokeObjectURL(url);
}

export default function DashboardPage() {
  const { data, loading, error, reload } = useAsync(kpis);

  const v = (key) => loading ? '…' : (data?.[key] ?? '—');

  return (
    <div>
      {error && <div className="field-error" style={{ marginBottom: 16 }}>{error}</div>}

      {/* KPI row */}
      <div className="stats-row">
        <div className="stat-card">
          <div className="stat-label">Active Employees</div>
          <div className="stat-val">{v('active_employees')}</div>
          <div className="stat-sub">Headcount on record</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">Active Assets</div>
          <div className="stat-val">{v('active_assets')}</div>
          <div className="stat-sub">Tracked hardware</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">Open Tickets</div>
          <div className="stat-val">{v('open_tickets')}</div>
          <div className="stat-sub">Awaiting resolution</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">Monthly SaaS</div>
          <div className="stat-val">
            {loading ? '…' : data ? `€${Number(data.monthly_saas_spend ?? 0).toFixed(0)}` : '—'}
          </div>
          <div className="stat-sub">Tool subscriptions</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">M365 Licenses</div>
          <div className="stat-val">{v('active_licenses')}</div>
          <div className="stat-sub">Active assignments</div>
        </div>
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
            <button
              key={m}
              className="btn btn-ghost"
              style={{ fontSize: 12 }}
              onClick={() => download(m)}
            >
              <i className="ti ti-file-download" style={{ fontSize: 14 }} />
              {m.charAt(0).toUpperCase() + m.slice(1)}
            </button>
          ))}
        </div>
      </div>

      {/* Quick tips */}
      <div className="section">
        <div className="section-header">
          <i className="ti ti-info-circle" style={{ color: 'var(--primary)', fontSize: 16 }} />
          <div className="section-title">Quick Start</div>
        </div>
        <div style={{ padding: '0 0 4px' }}>
          {[
            { icon: 'ti-users',        label: 'Add an employee',   sub: 'Go to Employees → Add Employee to onboard a new hire' },
            { icon: 'ti-package',      label: 'Register an asset', sub: 'Go to Assets → New Asset to add hardware to your inventory' },
            { icon: 'ti-ticket',       label: 'Open a ticket',     sub: 'Go to IT Tickets → New Ticket to log a support request' },
            { icon: 'ti-route',        label: 'Run onboarding',    sub: 'Go to Lifecycle → Onboard to provision a complete new joiner package' },
          ].map((item, i, arr) => (
            <div
              key={item.label}
              style={{
                display: 'flex', alignItems: 'center', gap: 14,
                padding: '12px 18px',
                borderBottom: i < arr.length - 1 ? '1px solid var(--border)' : 'none',
              }}
            >
              <div style={{
                width: 34, height: 34, borderRadius: 8,
                background: 'var(--primary-soft)', display: 'flex', alignItems: 'center',
                justifyContent: 'center', flexShrink: 0,
              }}>
                <i className={`ti ${item.icon}`} style={{ color: 'var(--primary)', fontSize: 16 }} />
              </div>
              <div>
                <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--black)' }}>{item.label}</div>
                <div style={{ fontSize: 11, color: 'var(--text2)', marginTop: 2 }}>{item.sub}</div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
