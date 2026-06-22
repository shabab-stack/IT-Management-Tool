import { useState } from 'react';
import { useStoredList, Field, StatusPill, RecordModal } from './shared.jsx';

// ── Sample data ──────────────────────────────────────────────────────────────
// These are the servers we manage. Edit this array to change the defaults, or
// use "Add Server" in the UI (additions persist in your browser via localStorage).
const SEED_SERVERS = [
  {
    id: 'srv-1',
    name: 'PROD-WEB-01',
    role: 'Production Web / App Server',
    status: 'Online',
    hostname: 'web01.murzilli.internal',
    ipPublic: '203.0.113.10',
    ipPrivate: '10.0.1.10',
    os: 'Ubuntu Server 24.04 LTS',
    cpu: '8 vCPU',
    ram: '32 GB',
    storage: '500 GB SSD',
    provider: 'Hetzner Cloud (fsn1)',
    location: 'Falkenstein, DE',
    sshPort: '22',
    uptime: '142 days',
    lastPatched: '2026-06-01',
    username: 'sysadmin',
    password: 'Pr0d-W3b!2026#kx',
    services: 'nginx, Node.js (PM2), Docker',
    notes: 'Hosts the IT Management Tool. Behind Cloudflare proxy. Auto-renew TLS via Caddy.',
  },
  {
    id: 'srv-2',
    name: 'PROD-DB-01',
    role: 'Primary Database Server',
    status: 'Online',
    hostname: 'db01.murzilli.internal',
    ipPublic: '—',
    ipPrivate: '10.0.1.20',
    os: 'Debian 12 (Bookworm)',
    cpu: '4 vCPU',
    ram: '16 GB',
    storage: '1 TB NVMe',
    provider: 'Hetzner Cloud (fsn1)',
    location: 'Falkenstein, DE',
    sshPort: '2202',
    uptime: '210 days',
    lastPatched: '2026-05-20',
    username: 'dbadmin',
    password: 'DB-Pr1m@ry$2026!q',
    services: 'PostgreSQL 16, pgBackRest',
    notes: 'Private network only (no public IP). Nightly backups to backup server 02:00 UTC.',
  },
  {
    id: 'srv-3',
    name: 'BKP-FILE-01',
    role: 'Backup & File Server (NAS)',
    status: 'Maintenance',
    hostname: 'backup01.murzilli.internal',
    ipPublic: '—',
    ipPrivate: '10.0.1.30',
    os: 'TrueNAS SCALE 24.04',
    cpu: '6 vCPU',
    ram: '24 GB',
    storage: '12 TB RAID-Z2',
    provider: 'On-prem (HQ server room)',
    location: 'Zürich HQ',
    sshPort: '22',
    uptime: '—',
    lastPatched: '2026-06-18',
    username: 'root',
    password: 'B@ckup-NAS#2026!',
    services: 'SMB, NFS, Restic, Syncthing',
    notes: 'Disk replacement in progress (bay 3). 3-2-1 backup target. Offsite copy to Backblaze B2.',
  },
];

const FIELDS = [
  { key: 'name', label: 'Server Name', placeholder: 'PROD-WEB-02' },
  { key: 'role', label: 'Role', placeholder: 'Production Web Server' },
  { key: 'status', label: 'Status', type: 'select', options: ['Online', 'Offline', 'Maintenance', 'Degraded'] },
  { key: 'hostname', label: 'Hostname / FQDN', placeholder: 'host.example.internal' },
  { key: 'ipPublic', label: 'Public IP', placeholder: '203.0.113.x' },
  { key: 'ipPrivate', label: 'Private IP', placeholder: '10.0.1.x' },
  { key: 'os', label: 'Operating System', placeholder: 'Ubuntu 24.04 LTS' },
  { key: 'cpu', label: 'CPU', placeholder: '8 vCPU' },
  { key: 'ram', label: 'RAM', placeholder: '32 GB' },
  { key: 'storage', label: 'Storage', placeholder: '500 GB SSD' },
  { key: 'provider', label: 'Provider / Host', placeholder: 'Hetzner / AWS / On-prem' },
  { key: 'location', label: 'Location', placeholder: 'City, Country' },
  { key: 'sshPort', label: 'SSH Port', placeholder: '22' },
  { key: 'uptime', label: 'Uptime', placeholder: '142 days' },
  { key: 'lastPatched', label: 'Last Patched', placeholder: '2026-06-01' },
  { key: 'username', label: 'Admin Username', placeholder: 'sysadmin' },
  { key: 'password', label: 'Admin Password', placeholder: '••••••', secret: true },
  { key: 'services', label: 'Services', full: true, placeholder: 'nginx, PostgreSQL, Docker' },
  { key: 'notes', label: 'Notes', type: 'textarea', full: true, placeholder: 'Anything worth remembering…' },
];

export default function ServersPage() {
  const { list, add, update, remove } = useStoredList('infra.servers', SEED_SERVERS);
  const [modal, setModal] = useState(null); // null | {} (new) | record (edit)

  const onlineCount = list.filter(s => s.status === 'Online').length;

  function save(form) {
    if (modal?.id) update(modal.id, form);
    else add(form);
    setModal(null);
  }

  return (
    <div>
      {/* Stats */}
      <div className="stats-row" style={{ marginBottom: 16 }}>
        <div className="stat-card">
          <div className="stat-label">Servers Managed</div>
          <div className="stat-value">{list.length}</div>
          <div style={{ fontSize: 11, color: 'var(--text2)', marginTop: 4 }}>Across all environments</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">Online</div>
          <div className="stat-value" style={{ color: '#16a34a' }}>{onlineCount}</div>
          <div style={{ fontSize: 11, color: 'var(--text2)', marginTop: 4 }}>{list.length - onlineCount} not online</div>
        </div>
      </div>

      <div className="section" style={{ marginBottom: 14 }}>
        <div className="section-header">
          <i className="ti ti-server" style={{ color: 'var(--primary)', fontSize: 16 }} />
          <div className="section-title">Servers we manage</div>
          <div className="section-sub">{list.length}</div>
          <div className="section-actions">
            <button className="btn btn-primary" onClick={() => setModal({})}>
              <i className="ti ti-plus" /> Add Server
            </button>
          </div>
        </div>
        <div style={{ fontSize: 12, color: 'var(--text2)', padding: '10px 18px 0' }}>
          <i className="ti ti-info-circle" /> Credentials are masked — click the eye to reveal, the copy icon to copy.
          This is sample data stored in your browser; for production move secrets into a vault.
        </div>
      </div>

      {/* Cards */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(360px, 1fr))', gap: 16 }}>
        {list.map(s => (
          <div key={s.id} className="section" style={{ padding: 18 }}>
            <div style={{ display: 'flex', alignItems: 'flex-start', gap: 10, marginBottom: 12 }}>
              <div style={{ width: 38, height: 38, borderRadius: 9, background: 'var(--primary-soft)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                <i className="ti ti-server-2" style={{ color: 'var(--primary)', fontSize: 19 }} />
              </div>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontSize: 14, fontWeight: 700, color: 'var(--text1)' }}>{s.name}</div>
                <div style={{ fontSize: 11, color: 'var(--text2)' }}>{s.role}</div>
              </div>
              <StatusPill status={s.status} />
            </div>

            <Field label="Hostname" value={s.hostname} mono />
            <Field label="Public IP" value={s.ipPublic} mono />
            <Field label="Private IP" value={s.ipPrivate} mono />
            <Field label="OS" value={s.os} />
            <Field label="Specs" value={[s.cpu, s.ram, s.storage].filter(Boolean).join(' · ')} />
            <Field label="Provider" value={s.provider} />
            <Field label="Location" value={s.location} />
            <Field label="SSH Port" value={s.sshPort} mono />
            <Field label="Uptime" value={s.uptime} />
            <Field label="Last Patched" value={s.lastPatched} mono />
            <Field label="Services" value={s.services} />
            <Field label="Admin User" value={s.username} mono />
            <Field label="Admin Password" value={s.password} secret />
            {s.notes && (
              <div style={{ fontSize: 11, color: 'var(--text2)', marginTop: 10, lineHeight: 1.5, background: 'var(--bg3)', borderRadius: 8, padding: '8px 10px' }}>
                {s.notes}
              </div>
            )}

            <div style={{ display: 'flex', gap: 8, marginTop: 12 }}>
              <button className="btn btn-ghost" style={{ flex: 1 }} onClick={() => setModal(s)}>
                <i className="ti ti-edit" /> Edit
              </button>
              <button className="btn btn-ghost" onClick={() => { if (confirm(`Remove ${s.name}?`)) remove(s.id); }}
                      style={{ color: '#991b1b' }} title="Remove">
                <i className="ti ti-trash" />
              </button>
            </div>
          </div>
        ))}
      </div>

      {modal && (
        <RecordModal
          title={modal.id ? `Edit ${modal.name}` : 'Add Server'}
          icon={<i className="ti ti-server" />}
          fields={FIELDS}
          initial={modal.id ? modal : null}
          onSave={save}
          onClose={() => setModal(null)}
        />
      )}
    </div>
  );
}
