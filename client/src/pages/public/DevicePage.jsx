import { useEffect, useLayoutEffect, useState } from 'react';
import { useParams } from 'react-router-dom';

const API = import.meta.env.VITE_API_URL ?? 'http://localhost:3000';

const STATUS_COLOR = {
  AVAILABLE: '#16a34a',
  ASSIGNED:  '#2563eb',
  REPAIR:    '#d97706',
  RETIRED:   '#6b7280',
};

const COND_COLOR = {
  New:     '#16a34a',
  Good:    '#16a34a',
  Fair:    '#d97706',
  Poor:    '#dc2626',
  Damaged: '#dc2626',
};

export default function DevicePage() {
  const { id } = useParams();
  const [device, setDevice] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError]   = useState('');

  // This is a standalone public page, but the app shell sets body/#root to a flexbox
  // (for the sidebar layout) with overflow hidden — which would squeeze this page into
  // a narrow left column. Neutralise that here so the page fills the viewport and scrolls.
  useLayoutEffect(() => {
    const root = document.getElementById('root');
    const prev = {
      bodyDisplay: document.body.style.display,
      bodyOverflow: document.body.style.overflow,
      rootDisplay: root?.style.display,
    };
    document.body.style.display = 'block';
    document.body.style.overflow = 'auto';
    if (root) root.style.display = 'block';
    return () => {
      document.body.style.display = prev.bodyDisplay;
      document.body.style.overflow = prev.bodyOverflow;
      if (root) root.style.display = prev.rootDisplay ?? '';
    };
  }, []);

  useEffect(() => {
    fetch(`${API}/api/public/asset/${id}`)
      .then(r => r.ok ? r.json() : r.json().then(e => Promise.reject(e.error)))
      .then(setDevice)
      .catch(e => setError(e ?? 'Device not found'))
      .finally(() => setLoading(false));
  }, [id]);

  if (loading) return (
    <div style={page}>
      <div style={card}>
        <div style={{ textAlign: 'center', padding: '48px 0', color: '#888', fontSize: 14 }}>Loading…</div>
      </div>
    </div>
  );

  if (error) return (
    <div style={page}>
      <div style={card}>
        <div style={{ textAlign: 'center', padding: '48px 0' }}>
          <div style={{ fontSize: 40, marginBottom: 12 }}>⚠️</div>
          <div style={{ fontWeight: 700, fontSize: 16, color: '#1a1a2e', marginBottom: 8 }}>Device Not Found</div>
          <div style={{ color: '#888', fontSize: 13 }}>{error}</div>
        </div>
      </div>
    </div>
  );

  const qrSrc = `${API}/api/public/asset/${id}/qr.png`;

  return (
    <div style={page}>
      <div style={card}>
        {/* Header */}
        <div style={{ background: '#581b4e', borderRadius: '12px 12px 0 0', padding: '28px 28px 24px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 6 }}>
            <div style={{ background: 'rgba(255,255,255,.15)', borderRadius: 10, padding: 10, fontSize: 22, lineHeight: 1 }}>💻</div>
            <div>
              <div style={{ color: '#fff', fontWeight: 800, fontSize: 20, lineHeight: 1.2 }}>{device.name}</div>
              {device.model && <div style={{ color: 'rgba(255,255,255,.65)', fontSize: 13, marginTop: 3 }}>{device.model}</div>}
            </div>
          </div>
          <div style={{ display: 'flex', gap: 8, marginTop: 14 }}>
            <Pill color={STATUS_COLOR[device.status] ?? '#6b7280'}>{device.status}</Pill>
            {device.condition && <Pill color={COND_COLOR[device.condition] ?? '#6b7280'}>{device.condition}</Pill>}
            <Pill color="#7c3aed">{device.asset_type}</Pill>
          </div>
        </div>

        <div style={{ padding: '24px 28px' }}>
          {/* QR code */}
          <div style={{ display: 'flex', justifyContent: 'center', marginBottom: 24 }}>
            <div style={{ textAlign: 'center' }}>
              <img src={qrSrc} alt="Device QR" style={{ width: 160, height: 160, borderRadius: 8, border: '1px solid #e5e7eb' }} />
              <div style={{ fontSize: 10, color: '#aaa', marginTop: 6, letterSpacing: '.05em', textTransform: 'uppercase', fontWeight: 600 }}>Scan to open this page</div>
            </div>
          </div>

          {/* Device info */}
          <Section title="Device Details">
            <Row label="Serial No."  value={device.serial_number ?? '—'} mono />
            <Row label="Type"        value={device.asset_type} />
            <Row label="Location"    value={device.location ?? '—'} />
            <Row label="Purchase Date" value={device.purchase_date ? device.purchase_date.slice(0, 10) : '—'} mono />
            {device.warranty_expires_at && (
              <Row label="Warranty Expires" value={device.warranty_expires_at.slice(0, 10)} mono warn={daysUntil(device.warranty_expires_at) <= 30} />
            )}
          </Section>

          {/* Assignment */}
          {device.employee_name ? (
            <Section title="Currently Assigned To">
              <Row label="Employee"   value={device.employee_name} />
              <Row label="Email"      value={device.employee_email ?? '—'} mono />
              <Row label="Department" value={device.employee_department ?? '—'} />
              <Row label="Job Title"  value={device.employee_job_title ?? '—'} />
              {device.assigned_at && <Row label="Assigned On" value={new Date(device.assigned_at).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })} />}
            </Section>
          ) : (
            <Section title="Assignment">
              <div style={{ fontSize: 13, color: '#888', padding: '8px 0' }}>This device is currently unassigned.</div>
            </Section>
          )}

          <div style={{ marginTop: 20, padding: '14px 16px', background: '#f8f4f8', borderRadius: 8, border: '1px solid #e8d8e8', fontSize: 12, color: '#7c3aed', fontWeight: 600, textAlign: 'center' }}>
            🔒 Managed by IT Manager
          </div>
        </div>
      </div>
    </div>
  );
}

function daysUntil(d) {
  return Math.round((new Date(d) - Date.now()) / 86400000);
}

function Pill({ children, color }) {
  return (
    <span style={{ background: `${color}22`, color, border: `1px solid ${color}44`, borderRadius: 9999, padding: '3px 10px', fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '.05em' }}>
      {children}
    </span>
  );
}

function Section({ title, children }) {
  return (
    <div style={{ marginBottom: 20 }}>
      <div style={{ fontSize: 10, fontWeight: 800, color: '#aaa', textTransform: 'uppercase', letterSpacing: '.08em', marginBottom: 8 }}>{title}</div>
      <div style={{ background: '#fafafa', borderRadius: 8, border: '1px solid #e5e7eb', overflow: 'hidden' }}>{children}</div>
    </div>
  );
}

function Row({ label, value, mono, warn }) {
  return (
    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '10px 14px', borderBottom: '1px solid #f0f0f0' }}>
      <span style={{ fontSize: 11, fontWeight: 700, color: '#888', textTransform: 'uppercase', letterSpacing: '.05em' }}>{label}</span>
      <span style={{ fontSize: 13, fontWeight: 600, color: warn ? '#b45309' : '#1a1a2e', fontFamily: mono ? "'IBM Plex Mono',monospace" : 'inherit' }}>{value}</span>
    </div>
  );
}

/* ── Styles ─────────────────────────────────────────────── */
const page = {
  width: '100%',
  minHeight: '100vh',
  background: 'linear-gradient(160deg, #efe2ec 0%, #f5f5f8 55%)',
  display: 'flex',
  alignItems: 'flex-start',
  justifyContent: 'center',
  padding: '40px 16px 64px',
  fontFamily: "'DM Sans', 'Segoe UI', sans-serif",
  boxSizing: 'border-box',
};

const card = {
  width: '100%',
  maxWidth: 460,
  background: '#fff',
  borderRadius: 14,
  boxShadow: '0 8px 40px rgba(0,0,0,.12)',
  overflow: 'hidden',
};
