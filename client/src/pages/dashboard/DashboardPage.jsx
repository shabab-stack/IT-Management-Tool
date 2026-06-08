import { useAsync } from '../../hooks/useAsync.js';
import { kpis } from '../../api/dashboard.js';

const BASE = import.meta.env.VITE_API_URL ?? 'http://localhost:3000/api';
const MODULES = ['employees', 'assets', 'tickets', 'tools'];

function KpiCard({ label, value }) {
  return (
    <div style={styles.card}>
      <div style={styles.cardValue}>{value ?? '—'}</div>
      <div style={styles.cardLabel}>{label}</div>
    </div>
  );
}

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

  return (
    <div style={styles.page}>
      <div style={styles.header}>
        <h1 style={styles.title}>Dashboard</h1>
        <button onClick={reload} style={styles.refreshBtn}>↻ Refresh</button>
      </div>

      {error && <p style={styles.error}>Failed to load KPIs: {error}</p>}

      <div style={styles.grid}>
        <KpiCard label="Active Employees"     value={loading ? '…' : data?.active_employees} />
        <KpiCard label="Active Assets"        value={loading ? '…' : data?.active_assets} />
        <KpiCard label="Open Tickets"         value={loading ? '…' : data?.open_tickets} />
        <KpiCard label="Monthly SaaS Spend"   value={loading ? '…' : data ? `€${Number(data.monthly_saas_spend).toFixed(2)}` : null} />
        <KpiCard label="Active M365 Licenses" value={loading ? '…' : data?.active_licenses} />
      </div>

      <div style={styles.section}>
        <h2 style={styles.sectionTitle}>CSV Exports</h2>
        <div style={styles.exportRow}>
          {MODULES.map(m => (
            <button key={m} style={styles.exportBtn} onClick={() => download(m)}>
              ↓ {m.charAt(0).toUpperCase() + m.slice(1)}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

const styles = {
  page:         { padding: 32 },
  header:       { display: 'flex', alignItems: 'center', gap: 16, marginBottom: 24 },
  title:        { margin: 0, fontSize: 24, fontWeight: 700 },
  refreshBtn:   { padding: '6px 14px', cursor: 'pointer', borderRadius: 6, border: '1px solid #ccc', background: '#f5f5f5' },
  grid:         { display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(180px, 1fr))', gap: 16, marginBottom: 40 },
  card:         { background: '#fff', border: '1px solid #e5e7eb', borderRadius: 10, padding: '20px 24px', boxShadow: '0 1px 3px rgba(0,0,0,.06)' },
  cardValue:    { fontSize: 36, fontWeight: 700, color: '#111827' },
  cardLabel:    { fontSize: 13, color: '#6b7280', marginTop: 4 },
  section:      {},
  sectionTitle: { fontSize: 16, fontWeight: 600, marginBottom: 12 },
  exportRow:    { display: 'flex', gap: 10, flexWrap: 'wrap' },
  exportBtn:    { padding: '8px 18px', cursor: 'pointer', borderRadius: 6, border: '1px solid #d1d5db', background: '#f9fafb', fontSize: 13 },
  error:        { color: '#dc2626', marginBottom: 16 },
};
