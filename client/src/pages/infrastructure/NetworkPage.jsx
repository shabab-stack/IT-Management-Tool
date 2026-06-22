import { useState } from 'react';
import { useStoredList, Field, StatusPill, RecordModal } from './shared.jsx';

// ── Sample data ──────────────────────────────────────────────────────────────
// Network devices we manage and their credentials. Edit this array for defaults,
// or use "Add Device" in the UI (additions persist in your browser).
const SEED_DEVICES = [
  {
    id: 'net-1',
    name: 'HQ-FW-01',
    type: 'Firewall',
    vendor: 'Fortinet',
    model: 'FortiGate 60F',
    status: 'Online',
    mgmtIp: '10.0.0.1',
    mac: '90:6C:AC:11:22:33',
    firmware: 'FortiOS 7.4.3',
    location: 'Zürich HQ — server room',
    username: 'admin',
    password: 'F0rtiGate!HQ-2026',
    ssid: '',
    wifiPassword: '',
    vlan: 'VLAN1 (mgmt), VLAN10 (staff), VLAN20 (guest)',
    notes: 'Primary edge firewall + IPsec VPN to cloud (10.0.1.0/24). Daily config backup to NAS.',
  },
  {
    id: 'net-2',
    name: 'HQ-SW-01',
    type: 'Switch',
    vendor: 'Ubiquiti',
    model: 'UniFi Switch Pro 24 PoE',
    status: 'Online',
    mgmtIp: '10.0.0.2',
    mac: '74:AC:B9:44:55:66',
    firmware: '7.0.50',
    location: 'Zürich HQ — server room',
    username: 'netadmin',
    password: 'Un1Fi-SW#2026!',
    ssid: '',
    wifiPassword: '',
    vlan: 'Trunk: 1,10,20 — PoE for APs & phones',
    notes: 'Core 24-port PoE switch. Managed via UniFi Network controller on NAS.',
  },
  {
    id: 'net-3',
    name: 'HQ-AP-FLOOR2',
    type: 'Access Point',
    vendor: 'Ubiquiti',
    model: 'UniFi U6-Pro',
    status: 'Online',
    mgmtIp: '10.0.0.12',
    mac: '74:AC:B9:77:88:99',
    firmware: '6.6.55',
    location: 'Zürich HQ — 2nd floor',
    username: 'netadmin',
    password: 'Un1Fi-SW#2026!',
    ssid: 'Murzilli-Staff',
    wifiPassword: 'W0rkHard-Pl@y2026',
    vlan: 'Staff → VLAN10, Guest SSID → VLAN20',
    notes: 'Broadcasts Murzilli-Staff (WPA2-Ent) + Murzilli-Guest (captive portal, isolated).',
  },
  {
    id: 'net-4',
    name: 'HQ-PRINT-01',
    type: 'Printer',
    vendor: 'HP',
    model: 'LaserJet Enterprise M507',
    status: 'Degraded',
    mgmtIp: '10.0.10.50',
    mac: '3C:52:82:AA:BB:CC',
    firmware: '5.6.0.1',
    location: 'Zürich HQ — 2nd floor copy room',
    username: 'admin',
    password: 'HPpr1nt-2026',
    ssid: '',
    wifiPassword: '',
    vlan: 'VLAN10 (staff)',
    notes: 'Low on toner (black). Web admin at https://10.0.10.50. AirPrint enabled.',
  },
];

const FIELDS = [
  { key: 'name', label: 'Device Name', placeholder: 'HQ-SW-02' },
  { key: 'type', label: 'Type', type: 'select', options: ['Firewall', 'Router', 'Switch', 'Access Point', 'NAS', 'Printer', 'IP Phone', 'Other'] },
  { key: 'status', label: 'Status', type: 'select', options: ['Online', 'Offline', 'Maintenance', 'Degraded'] },
  { key: 'vendor', label: 'Vendor', placeholder: 'Ubiquiti' },
  { key: 'model', label: 'Model', placeholder: 'UniFi Switch Pro 24' },
  { key: 'mgmtIp', label: 'Management IP', placeholder: '10.0.0.x' },
  { key: 'mac', label: 'MAC Address', placeholder: 'AA:BB:CC:DD:EE:FF' },
  { key: 'firmware', label: 'Firmware', placeholder: '7.4.3' },
  { key: 'location', label: 'Location', placeholder: 'Site — room' },
  { key: 'username', label: 'Admin Username', placeholder: 'admin' },
  { key: 'password', label: 'Admin Password', placeholder: '••••••', secret: true },
  { key: 'ssid', label: 'Wi-Fi SSID', placeholder: '(if it broadcasts Wi-Fi)' },
  { key: 'wifiPassword', label: 'Wi-Fi Password', placeholder: '••••••', secret: true },
  { key: 'vlan', label: 'VLAN / Network', full: true, placeholder: 'VLAN10 (staff)' },
  { key: 'notes', label: 'Notes', type: 'textarea', full: true, placeholder: 'Anything worth remembering…' },
];

const TYPE_ICON = {
  Firewall: 'ti-shield-lock', Router: 'ti-router', Switch: 'ti-affiliate',
  'Access Point': 'ti-wifi', NAS: 'ti-database', Printer: 'ti-printer',
  'IP Phone': 'ti-phone', Other: 'ti-network',
};

export default function NetworkPage() {
  const { list, add, update, remove } = useStoredList('infra.network', SEED_DEVICES);
  const [modal, setModal] = useState(null);

  const onlineCount = list.filter(d => d.status === 'Online').length;

  function save(form) {
    if (modal?.id) update(modal.id, form);
    else add(form);
    setModal(null);
  }

  return (
    <div>
      <div className="stats-row" style={{ marginBottom: 16 }}>
        <div className="stat-card">
          <div className="stat-label">Network Devices</div>
          <div className="stat-value">{list.length}</div>
          <div style={{ fontSize: 11, color: 'var(--text2)', marginTop: 4 }}>Firewalls, switches, APs & more</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">Online</div>
          <div className="stat-value" style={{ color: '#16a34a' }}>{onlineCount}</div>
          <div style={{ fontSize: 11, color: 'var(--text2)', marginTop: 4 }}>{list.length - onlineCount} need attention</div>
        </div>
      </div>

      <div className="section" style={{ marginBottom: 14 }}>
        <div className="section-header">
          <i className="ti ti-network" style={{ color: 'var(--primary)', fontSize: 16 }} />
          <div className="section-title">Network devices &amp; credentials</div>
          <div className="section-sub">{list.length}</div>
          <div className="section-actions">
            <button className="btn btn-primary" onClick={() => setModal({})}>
              <i className="ti ti-plus" /> Add Device
            </button>
          </div>
        </div>
        <div style={{ fontSize: 12, color: 'var(--text2)', padding: '10px 18px 0' }}>
          <i className="ti ti-info-circle" /> These are the network devices we manage and the passwords we hold.
          Credentials are masked — reveal/copy with the icons. Sample data stored in your browser.
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(360px, 1fr))', gap: 16 }}>
        {list.map(d => (
          <div key={d.id} className="section" style={{ padding: 18 }}>
            <div style={{ display: 'flex', alignItems: 'flex-start', gap: 10, marginBottom: 12 }}>
              <div style={{ width: 38, height: 38, borderRadius: 9, background: 'var(--primary-soft)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                <i className={`ti ${TYPE_ICON[d.type] || 'ti-network'}`} style={{ color: 'var(--primary)', fontSize: 19 }} />
              </div>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontSize: 14, fontWeight: 700, color: 'var(--text1)' }}>{d.name}</div>
                <div style={{ fontSize: 11, color: 'var(--text2)' }}>{d.type} · {d.vendor} {d.model}</div>
              </div>
              <StatusPill status={d.status} />
            </div>

            <Field label="Management IP" value={d.mgmtIp} mono />
            <Field label="MAC Address" value={d.mac} mono />
            <Field label="Firmware" value={d.firmware} mono />
            <Field label="Location" value={d.location} />
            <Field label="Admin User" value={d.username} mono />
            <Field label="Admin Password" value={d.password} secret />
            {d.ssid && <Field label="Wi-Fi SSID" value={d.ssid} />}
            {d.ssid && <Field label="Wi-Fi Password" value={d.wifiPassword} secret />}
            <Field label="VLAN / Network" value={d.vlan} />
            {d.notes && (
              <div style={{ fontSize: 11, color: 'var(--text2)', marginTop: 10, lineHeight: 1.5, background: 'var(--bg3)', borderRadius: 8, padding: '8px 10px' }}>
                {d.notes}
              </div>
            )}

            <div style={{ display: 'flex', gap: 8, marginTop: 12 }}>
              <button className="btn btn-ghost" style={{ flex: 1 }} onClick={() => setModal(d)}>
                <i className="ti ti-edit" /> Edit
              </button>
              <button className="btn btn-ghost" onClick={() => { if (confirm(`Remove ${d.name}?`)) remove(d.id); }}
                      style={{ color: '#991b1b' }} title="Remove">
                <i className="ti ti-trash" />
              </button>
            </div>
          </div>
        ))}
      </div>

      {modal && (
        <RecordModal
          title={modal.id ? `Edit ${modal.name}` : 'Add Device'}
          icon={<i className="ti ti-network" />}
          fields={FIELDS}
          initial={modal.id ? modal : null}
          onSave={save}
          onClose={() => setModal(null)}
        />
      )}
    </div>
  );
}
