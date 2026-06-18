import { useState, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAsync } from '../../hooks/useAsync.js';
import * as api from '../../api/assets.js';
import { list as listEmployees } from '../../api/employees.js';
import Modal from '../../components/common/Modal.jsx';
import Badge from '../../components/common/Badge.jsx';
import ActionMenu from '../../components/common/ActionMenu.jsx';
import { useConfirm } from '../../components/common/ConfirmProvider.jsx';
import './AssetsPage.css'

const EMPTY = { name: '', asset_type: '', subcategory: '', serial_number: '', model: '', condition: 'Good', location: '', purchase_date: '', purchase_cost: '', purchased_by: '', warranty_expires_at: '' };
const ASSET_TYPES = ['Laptop', 'Desktop', 'Monitor', 'Phone', 'Tablet', 'Printer', 'Network', 'Accessory', 'Other'];
const ACCESSORY_SUBTYPES = ['Headphones', 'Mouse', 'Keyboard', 'Charger', 'Hub / Dock', 'Webcam', 'Adapter', 'Cable', 'Stand', 'Other'];
const CONDITIONS  = ['New', 'Good', 'Fair', 'Poor', 'Damaged'];
const OFFICES = ['Budapest Office', 'Madrid Office', 'London Office', 'Berlin Office'];
// Display office locations as just the city — "Budapest Office" → "Budapest".
const cityOf = (loc) => (loc ? loc.replace(/\s*office$/i, '') : loc);
const RETIRE_REASONS = ['End of Life', 'Damaged Beyond Repair', 'Lost / Stolen', 'Sold', 'Donated', 'Other'];

const API_BASE = import.meta.env.VITE_API_URL ?? 'http://localhost:3000';

/* ── Bulk import: columns must match the server's asset fields ── */
const IMPORT_COLUMNS = ['name', 'asset_type', 'subcategory', 'serial_number', 'model', 'condition', 'location', 'purchase_date', 'purchase_cost', 'warranty_expires_at', 'purchased_by'];

const TEMPLATE_CSV =
  IMPORT_COLUMNS.join(',') + '\n' +
  'MacBook Pro 14,Laptop,,C02ABC123XY,M3 Pro,New,Budapest Office,2025-01-15,2400,2028-01-15,IT Procurement\n' +
  'Dell U2723QE,Monitor,,CN0ABC456,U2723QE,Good,London Office,2024-06-01,650,2027-06-01,IT Procurement\n';

// Minimal RFC-4180-ish CSV parser (handles quoted fields, escaped quotes, CRLF).
function parseCsv(text) {
  const rows = [];
  let row = [], field = '', inQuotes = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (inQuotes) {
      if (c === '"') { if (text[i + 1] === '"') { field += '"'; i++; } else inQuotes = false; }
      else field += c;
    } else if (c === '"') inQuotes = true;
    else if (c === ',') { row.push(field); field = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(field); rows.push(row); row = []; field = '';
    } else field += c;
  }
  if (field !== '' || row.length) { row.push(field); rows.push(row); }
  return rows.filter(r => r.some(c => c.trim() !== ''));
}

// Map a CSV file to row objects keyed by the recognised import columns.
function csvToObjects(text) {
  const rows = parseCsv(text);
  if (rows.length < 2) return [];
  const headers = rows[0].map(h => h.trim().toLowerCase());
  return rows.slice(1).map(cells => {
    const obj = {};
    headers.forEach((h, i) => {
      if (IMPORT_COLUMNS.includes(h)) {
        const v = (cells[i] ?? '').trim();
        obj[h] = v === '' ? null : v;
      }
    });
    return obj;
  });
}

function downloadTemplate() {
  const blob = new Blob([TEMPLATE_CSV], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = 'asset-import-template.csv';
  document.body.appendChild(a); a.click(); a.remove();
  URL.revokeObjectURL(url);
}

/* ── Real QR thumbnail (server-generated PNG) ──────────── */
function QrBox({ assetId, onClick }) {
  return (
    <img
      src={`${API_BASE}/api/public/asset/${assetId}/qr.png`}
      alt="QR"
      title="Click to view full QR"
      onClick={onClick}
      style={{ width: 40, height: 40, borderRadius: 4, cursor: 'pointer', border: '1px solid var(--border)', display: 'block' }}
    />
  );
}

// Type chips for an asset. For accessories the sub-type IS the item (Mouse, Keyboard…),
// so show just that instead of a redundant "Accessory" + "Mouse" pair that wastes space.
function AssetTypeChips({ asset }) {
  if (asset.asset_type === 'Accessory' && asset.subcategory) {
    return <span className="chip">{asset.subcategory}</span>;
  }
  return (
    <>
      <span className="chip">{asset.asset_type}</span>
      {asset.subcategory && <span className="chip" style={{ marginLeft: 4, background: 'var(--primary-soft)', color: 'var(--primary)' }}>{asset.subcategory}</span>}
    </>
  );
}

/* ── helpers ────────────────────────────────────────────── */
function daysUntil(dateStr) {
  if (!dateStr) return null;
  return Math.round((new Date(dateStr) - Date.now()) / 86400000);
}

function warrantyColor(d) {
  if (!d) return 'var(--text2)';
  const days = daysUntil(d);
  if (days < 0)  return '#991b1b';
  if (days <= 30) return '#92400e';
  if (days <= 90) return '#854d0e';
  return 'var(--text2)';
}

function ageFromWarranty(warrantyStr) {
  if (!warrantyStr) return null;
  const expiry = new Date(warrantyStr);
  const purchase = new Date(expiry.getFullYear() - 3, expiry.getMonth(), expiry.getDate());
  return ((Date.now() - purchase) / (365.25 * 86400000));
}

const AGE_COLORS = ['#bbf7d0','#86efac','#4ade80','#22c55e','#16a34a','#15803d','#166534','#14532d'];
function ageColor(yrs) {
  if (yrs === null) return '#e5e7eb';
  const idx = Math.min(Math.floor(yrs), AGE_COLORS.length - 1);
  return AGE_COLORS[idx];
}

/* ── Finance Overview ───────────────────────────────────── */
function FinanceOverview({ assets }) {
  const active = assets.filter(a => a.status !== 'RETIRED');
  const totalValue = active.reduce((s, a) => s + Number(a.purchase_cost || 0), 0);
  const avg = active.length ? totalValue / active.length : 0;

  const byLocation = useMemo(() => {
    const m = {};
    active.forEach(a => {
      const k = a.location || 'Unknown';
      m[k] = (m[k] || 0) + Number(a.purchase_cost || 0);
    });
    return Object.entries(m).sort((a, b) => b[1] - a[1]);
  }, [active]);

  const byType = useMemo(() => {
    const m = {};
    active.forEach(a => {
      m[a.asset_type] = (m[a.asset_type] || 0) + Number(a.purchase_cost || 0);
    });
    return Object.entries(m).sort((a, b) => b[1] - a[1]);
  }, [active]);

  const maxLoc  = byLocation[0]?.[1] || 1;
  const maxType = byType[0]?.[1] || 1;

  return (
    <div style={{ padding: '16px 18px', borderTop: '1px solid var(--border)' }}>
      <div className="stats-row" style={{ marginBottom: 16 }}>
        {[
          { label: 'Total Asset Value', value: `€${totalValue.toLocaleString(undefined, { minimumFractionDigits: 0 })}` },
          { label: 'Avg per Device',    value: `€${avg.toLocaleString(undefined, { minimumFractionDigits: 0, maximumFractionDigits: 0 })}` },
          { label: 'Active Assets',     value: active.length },
          { label: 'Locations',         value: byLocation.length },
        ].map(s => (
          <div key={s.label} className="stat-card" style={{ flex: 1, minWidth: 0 }}>
            <div className="stat-label">{s.label}</div>
            <div className="stat-value">{s.value}</div>
          </div>
        ))}
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}>
        <div>
          <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--text2)', marginBottom: 8, textTransform: 'uppercase', letterSpacing: '.06em' }}>Value by Location</div>
          {byLocation.map(([loc, val]) => (
            <div key={loc} style={{ marginBottom: 7 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, marginBottom: 3 }}>
                <span style={{ color: 'var(--text1)' }}>{loc}</span>
                <span style={{ color: 'var(--text2)', fontFamily: "'IBM Plex Mono',monospace" }}>€{val.toLocaleString()}</span>
              </div>
              <div style={{ height: 5, background: 'var(--bg3)', borderRadius: 9999 }}>
                <div style={{ height: '100%', width: `${(val / maxLoc) * 100}%`, background: 'var(--primary)', borderRadius: 9999 }} />
              </div>
            </div>
          ))}
        </div>
        <div>
          <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--text2)', marginBottom: 8, textTransform: 'uppercase', letterSpacing: '.06em' }}>Value by Category</div>
          {byType.map(([type, val]) => (
            <div key={type} style={{ marginBottom: 7 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, marginBottom: 3 }}>
                <span style={{ color: 'var(--text1)' }}>{type}</span>
                <span style={{ color: 'var(--text2)', fontFamily: "'IBM Plex Mono',monospace" }}>€{val.toLocaleString()}</span>
              </div>
              <div style={{ height: 5, background: 'var(--bg3)', borderRadius: 9999 }}>
                <div style={{ height: '100%', width: `${(val / maxType) * 100}%`, background: '#7c3aed', borderRadius: 9999 }} />
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

/* ── Asset Insights ─────────────────────────────────────── */
function AssetInsights({ assets }) {
  const active = assets.filter(a => a.status !== 'RETIRED');

  const warrantyWindows = useMemo(() => {
    const w30 = [], w60 = [], w90 = [];
    active.forEach(a => {
      if (!a.warranty_expires_at) return;
      const d = daysUntil(a.warranty_expires_at);
      if (d >= 0 && d <= 30) w30.push(a);
      else if (d > 30 && d <= 60) w60.push(a);
      else if (d > 60 && d <= 90) w90.push(a);
    });
    return { w30, w60, w90 };
  }, [active]);

  const statusBreakdown = useMemo(() => {
    const m = {};
    assets.forEach(a => { m[a.status] = (m[a.status] || 0) + 1; });
    return Object.entries(m);
  }, [assets]);

  return (
    <div style={{ padding: '16px 18px', borderTop: '1px solid var(--border)' }}>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}>
        {/* Warranty calendar */}
        <div>
          <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--text2)', marginBottom: 10, textTransform: 'uppercase', letterSpacing: '.06em' }}>Warranty Expiry Windows</div>
          {[
            { label: '≤ 30 days', items: warrantyWindows.w30, color: '#991b1b' },
            { label: '31–60 days', items: warrantyWindows.w60, color: '#92400e' },
            { label: '61–90 days', items: warrantyWindows.w90, color: '#854d0e' },
          ].map(({ label, items, color }) => (
            <div key={label} style={{ marginBottom: 10 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, marginBottom: 4 }}>
                <span style={{ color, fontWeight: 700 }}>{label}</span>
                <span style={{ color: 'var(--text2)' }}>{items.length} assets</span>
              </div>
              {items.length > 0 && (
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
                  {items.map(a => (
                    <span key={a.id} style={{ fontSize: 10, background: `${color}18`, color, padding: '2px 7px', borderRadius: 9999, fontFamily: "'IBM Plex Mono',monospace" }}>
                      {a.name}
                    </span>
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>

        {/* Status breakdown + age heatmap */}
        <div>
          <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--text2)', marginBottom: 10, textTransform: 'uppercase', letterSpacing: '.06em' }}>Status Breakdown</div>
          {statusBreakdown.map(([status, count]) => (
            <div key={status} style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 7 }}>
              <Badge value={status} />
              <span style={{ fontSize: 12, color: 'var(--text2)', fontFamily: "'IBM Plex Mono',monospace" }}>{count}</span>
            </div>
          ))}
          <div style={{ marginTop: 16 }}>
            <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--text2)', marginBottom: 8, textTransform: 'uppercase', letterSpacing: '.06em' }}>Age Heatmap (est. from warranty)</div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
              {active.map(a => {
                const yrs = ageFromWarranty(a.warranty_expires_at);
                return (
                  <div key={a.id} title={`${a.name} — ${yrs ? `~${yrs.toFixed(1)}y old` : 'unknown age'}`}
                    style={{ width: 18, height: 18, borderRadius: 3, background: ageColor(yrs), cursor: 'default' }} />
                );
              })}
            </div>
            <div style={{ fontSize: 10, color: 'var(--text2)', marginTop: 6 }}>Each square = 1 asset · darker = older</div>
          </div>
        </div>
      </div>
    </div>
  );
}

/* ── Main Page ──────────────────────────────────────────── */
export default function AssetsPage() {
  const { data: assets, loading, error, reload } = useAsync(api.list);
  const { data: employees }                       = useAsync(listEmployees);
  const confirm = useConfirm();

  const [search, setSearch]             = useState('');
  // One combined filter. Value is 'ALL' or '<dim>:<value>' where dim is type|loc|status.
  const [filter, setFilter] = useState('ALL');
  const [showRetired, setShowRetired]   = useState(false);
  const [showFinance, setShowFinance]   = useState(false);
  const [showInsights, setShowInsights] = useState(false);

  const navigate = useNavigate();
  const [selected, setSelected]   = useState(new Set());
  const [modal, setModal]         = useState(null);
  const [activeAsset, setActive]  = useState(null);
  const [qrAsset, setQrAsset]     = useState(null);

  const [form, setForm]           = useState(EMPTY);
  const [assignEmpId, setAssignEmpId] = useState('');
  const [retireReason, setRetireReason] = useState('');
  const [retireNotes, setRetireNotes]   = useState('');
  const [saving, setSaving]       = useState(false);
  const [formError, setFormError] = useState('');

  // Bulk import
  const [importRows, setImportRows]       = useState([]);
  const [importResults, setImportResults] = useState(null);
  const [importing, setImporting]         = useState(false);
  const [importError, setImportError]     = useState('');
  const [importFileName, setImportFileName] = useState('');

  const allAssets   = assets ?? [];
  const empMap      = useMemo(() => Object.fromEntries((employees ?? []).map(e => [e.id, e])), [employees]);
  const locations   = useMemo(() => [...new Set([...OFFICES, ...allAssets.map(a => a.location).filter(Boolean)])].sort(), [allAssets]);

  const activeAssets  = allAssets.filter(a => a.status !== 'RETIRED');
  const retiredAssets = allAssets.filter(a => a.status === 'RETIRED');

  // Employees who already hold an (active) device — excluded from assign dropdowns.
  const employeesWithDevice = useMemo(
    () => new Set(activeAssets.filter(a => a.assigned_to).map(a => a.assigned_to)),
    [assets]
  );
  const assignableEmployees = (employees ?? []).filter(e => e.status === 'ACTIVE' && !employeesWithDevice.has(e.id));

  const filtered = activeAssets.filter(a => {
    const emp = a.assigned_to ? empMap[a.assigned_to] : null;
    const empName = emp ? `${emp.full_name} ${emp.email}` : '';
    const q = search.toLowerCase();
    const matchQ = !q || `${a.name} ${a.serial_number ?? ''} ${a.location ?? ''} ${a.asset_type} ${empName}`.toLowerCase().includes(q);
    let matchF = true;
    if (filter !== 'ALL') {
      const sep = filter.indexOf(':');
      const dim = filter.slice(0, sep), val = filter.slice(sep + 1);
      matchF = dim === 'type' ? a.asset_type === val
             : dim === 'loc'  ? a.location === val
             : dim === 'status' ? a.status === val
             : true;
    }
    return matchQ && matchF;
  });

  /* stats */
  const totalActive   = activeAssets.length;
  const totalAssigned = activeAssets.filter(a => a.status === 'ASSIGNED').length;
  const totalDepot    = activeAssets.filter(a => a.status === 'AVAILABLE').length;
  const warningCount  = activeAssets.filter(a => { const d = daysUntil(a.warranty_expires_at); return d !== null && d >= 0 && d <= 30; }).length;

  /* selection */
  const allChecked = filtered.length > 0 && filtered.every(a => selected.has(a.id));
  function toggleAll() {
    if (allChecked) setSelected(new Set());
    else setSelected(new Set(filtered.map(a => a.id)));
  }
  function toggleOne(id) {
    setSelected(prev => { const s = new Set(prev); s.has(id) ? s.delete(id) : s.add(id); return s; });
  }
  const selectedList = filtered.filter(a => selected.has(a.id));

  /* modals */
  function openCreate() { setForm(EMPTY); setFormError(''); setModal('create'); }
  function openEdit(a) {
    setActive(a);
    setForm({ name: a.name, asset_type: a.asset_type, subcategory: a.subcategory ?? '', serial_number: a.serial_number ?? '', model: a.model ?? '', condition: a.condition ?? 'Good', location: a.location ?? '', purchase_date: a.purchase_date ? a.purchase_date.slice(0, 10) : '', purchase_cost: a.purchase_cost ?? '', purchased_by: a.purchased_by ?? '', warranty_expires_at: a.warranty_expires_at ? a.warranty_expires_at.slice(0, 10) : '' });
    setFormError(''); setModal('edit');
  }
  function openAssign(a) { setActive(a); setAssignEmpId(''); setFormError(''); setModal('assign'); }
  function openRetire(a) { setActive(a); setRetireReason(''); setRetireNotes(''); setFormError(''); setModal('retire'); }
  function close() { setModal(null); setActive(null); setSelected(new Set()); }

  async function handleSave() {
    if (!form.name.trim() || !form.asset_type) { setFormError('Name and type are required.'); return; }
    setSaving(true); setFormError('');
    try {
      const p = { ...form, purchase_cost: form.purchase_cost || null, purchase_date: form.purchase_date || null, purchased_by: form.purchased_by?.trim() || null, subcategory: form.subcategory || null, warranty_expires_at: form.warranty_expires_at || null };
      if (modal === 'create') await api.create(p);
      else await api.update(activeAsset.id, p);
      reload(); close();
    } catch (e) { setFormError(e.message); }
    finally { setSaving(false); }
  }

  async function handleAssign() {
    if (!assignEmpId) { setFormError('Select an option.'); return; }
    setSaving(true); setFormError('');
    try {
      if (assignEmpId === '__UNASSIGN__') await api.unassign(activeAsset.id);
      else                                await api.assign(activeAsset.id, assignEmpId);
      reload(); close();
    }
    catch (e) { setFormError(e.message); }
    finally { setSaving(false); }
  }

  async function handleRetire() {
    if (!retireReason) { setFormError('Select a reason.'); return; }
    setSaving(true); setFormError('');
    try { await api.retire(activeAsset.id); reload(); close(); }
    catch (e) { setFormError(e.message); }
    finally { setSaving(false); }
  }

  async function handleBulkRetire() {
    const n = selectedList.length;
    const ok = await confirm({
      title: `Retire ${n} asset${n > 1 ? 's' : ''}`,
      message: `Retire ${n} asset${n > 1 ? 's' : ''}? This marks them end-of-life and cannot be undone.`,
      confirmLabel: 'Retire',
      danger: true,
    });
    if (!ok) return;
    setSaving(true);
    try {
      await Promise.all(selectedList.map(a => api.retire(a.id)));
      reload(); close();
    } catch (e) { setFormError(e.message); }
    finally { setSaving(false); }
  }

  async function handleRestore(a) {
    const ok = await confirm({ title: 'Restore asset', message: `Bring "${a.name}" back into the available pool?`, confirmLabel: 'Restore' });
    if (!ok) return;
    try { await api.restore(a.id); reload(); }
    catch (e) { alert(e.message); }
  }

  async function handleBulkCondition(condition) {
    setSaving(true);
    try {
      await Promise.all(selectedList.map(a => api.update(a.id, { condition })));
      reload(); close();
    } catch (e) { setFormError(e.message); }
    finally { setSaving(false); }
  }

  /* bulk import */
  function openImport() {
    setImportRows([]); setImportResults(null); setImportError(''); setImportFileName('');
    setModal('import');
  }

  function handleImportFile(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    setImportFileName(file.name); setImportResults(null); setImportError('');
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const rows = csvToObjects(String(reader.result));
        if (!rows.length) { setImportRows([]); setImportError('No data rows found. The file needs a header row plus at least one device.'); return; }
        setImportRows(rows);
      } catch (err) { setImportRows([]); setImportError('Could not read the CSV: ' + err.message); }
    };
    reader.readAsText(file);
  }

  async function handleImport() {
    if (!importRows.length) { setImportError('Choose a CSV file first.'); return; }
    setImporting(true); setImportError('');
    try {
      const results = await api.bulkImport(importRows);
      setImportResults(results);
      reload();
    } catch (e) { setImportError(e.message); }
    finally { setImporting(false); }
  }

  return (
    <div>
      {/* Stats Row */}
      <div className="stats-row">
        <div className="stat-card">
          <div className="stat-label">Total Assets</div>
          <div className="stat-value">{totalActive}</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">Assigned</div>
          <div className="stat-value">{totalAssigned}</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">Available</div>
          <div className="stat-value">{totalDepot}</div>
        </div>
        <div className="stat-card">
          <div className="stat-label" style={warningCount > 0 ? { color: '#92400e' } : {}}>Warranty Expiring</div>
          <div className="stat-value" style={warningCount > 0 ? { color: '#92400e' } : {}}>{warningCount}</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">Locations</div>
          <div className="stat-value">{locations.length}</div>
        </div>
      </div>

      {/* Main section */}
      <div className="section">
        <div className="section-header">
          <i className="ti ti-package" style={{ color: 'var(--primary)', fontSize: 16 }} />
          <div className="section-title">Asset Register</div>
          <div className="section-sub">{filtered.length} assets</div>
          <div className="section-actions">
            <button className={`btn ${showInsights ? 'btn-primary' : 'btn-ghost'}`} onClick={() => { setShowInsights(v => !v); setShowFinance(false); setShowRetired(false); }} style={{ fontSize: 11 }}>
              <i className="ti ti-chart-bar" /> Insights
            </button>
            <button className={`btn ${showFinance ? 'btn-primary' : 'btn-ghost'}`} onClick={() => { setShowFinance(v => !v); setShowInsights(false); setShowRetired(false); }} style={{ fontSize: 11 }}>
              <i className="ti ti-coin-euro" /> Finance
            </button>
            <button className={`btn ${showRetired ? 'btn-primary' : 'btn-ghost'}`} onClick={() => { setShowRetired(v => !v); setShowFinance(false); setShowInsights(false); }} style={{ fontSize: 11 }}>
              <i className="ti ti-archive" /> Retired ({retiredAssets.length})
            </button>
            <div className="search-box">
              <i className="ti ti-search" style={{ color: 'var(--text2)', fontSize: 14 }} />
              <input placeholder="Search name, serial, location…" value={search} onChange={e => setSearch(e.target.value)} />
            </div>
            <select value={filter} onChange={e => setFilter(e.target.value)} style={{ width: 'auto', padding: '8px 12px', fontSize: 12, minHeight: 34 }}>
              <option value="ALL">All assets</option>
              <optgroup label="Type">
                {ASSET_TYPES.map(t => <option key={`type:${t}`} value={`type:${t}`}>{t}</option>)}
              </optgroup>
              <optgroup label="Location">
                {locations.map(l => <option key={`loc:${l}`} value={`loc:${l}`}>{cityOf(l)}</option>)}
              </optgroup>
              <optgroup label="Status">
                <option value="status:AVAILABLE">Available</option>
                <option value="status:ASSIGNED">Assigned</option>
                <option value="status:REPAIR">Repair</option>
              </optgroup>
            </select>
            <button className="btn btn-ghost" onClick={openImport}>
              <i className="ti ti-upload" /> Import
            </button>
            <button className="btn btn-primary" onClick={openCreate}>
              <i className="ti ti-plus" /> New Asset
            </button>
          </div>
        </div>

        {showFinance  && <FinanceOverview  assets={allAssets} />}
        {showInsights && <AssetInsights    assets={allAssets} />}

        {error && <div className="field-error" style={{ margin: '12px 18px' }}>{error}</div>}

        {showRetired ? (
          retiredAssets.length === 0 ? (
            <div style={{ padding: '40px 18px', textAlign: 'center', color: 'var(--text2)', fontSize: 13 }}>
              <i className="ti ti-archive-off" style={{ fontSize: 28, display: 'block', marginBottom: 8, opacity: 0.5 }} />
              No retired assets yet. Retired devices will appear here.
            </div>
          ) : (
            <table>
              <thead>
                <tr>
                  <th>Asset</th><th>Type</th><th>Serial</th><th>Location</th><th>Cost</th><th>Retired</th><th></th>
                </tr>
              </thead>
              <tbody>
                {retiredAssets.map(a => (
                  <tr  key={a.id} style={{ opacity: 0.65 }}>
                    <td >
                      <div className="av-name">{a.name}</div>
                      {a.model && <div className="av-sub">{a.model}</div>}
                    </td>
                    <td>
                      <AssetTypeChips asset={a} />
                    </td>
                    <td style={{ fontFamily: "'IBM Plex Mono',monospace", fontSize: 11, color: 'var(--text2)' }}>{a.serial_number ?? '—'}</td>
                    <td>{a.location ? <span className="chip">{cityOf(a.location)}</span> : '—'}</td>
                    <td style={{ fontFamily: "'IBM Plex Mono',monospace", fontSize: 11, color: 'var(--text2)' }}>{a.purchase_cost ? `€${Number(a.purchase_cost).toLocaleString()}` : '—'}</td>
                    <td style={{ fontFamily: "'IBM Plex Mono',monospace", fontSize: 11, color: 'var(--text2)' }}>{a.retired_at ? new Date(a.retired_at).toLocaleDateString() : '—'}</td>
                    <td style={{ textAlign: 'right' }}>
                      <button className="btn btn-ghost" style={{ fontSize: 11 }} onClick={() => handleRestore(a)}>
                        <i className="ti ti-arrow-back-up" /> Restore
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )
        ) : (
        <div style={{ overflowX: 'auto' }}>
        <table className="assets-table">
          <colgroup>
            <col className="col-check" />
            <col className="col-asset" />
            <col className="col-qr" />
            <col className="col-status" />
            <col className="col-assigned" />
            <col className="col-office" />
            <col className="col-category" />
            <col className="col-cost" />
            <col className="col-condition" />
            <col className="col-warranty" />
            <col style={{ width: '52px' }} />
          </colgroup>
          <thead>
            <tr>
              <th><input type="checkbox" checked={allChecked} onChange={toggleAll} style={{ width: 'auto' }} /></th>
              <th>Asset</th>
              <th>QR</th>
              <th>Status</th>
              <th>Assigned To</th>
              <th>Office</th>
              <th>Category</th>
              <th>Cost</th>
              <th>Condition</th>
              <th>Warranty</th>
              <th className="th-actions"></th>
            </tr>
          </thead>
          <tbody>
            {loading && <tr><td colSpan={12} className="empty-row">Loading…</td></tr>}
            {!loading && filtered.length === 0 && <tr><td colSpan={12} className="empty-row">No assets found.</td></tr>}
            {filtered.map(a => {
              const emp = a.assigned_to ? empMap[a.assigned_to] : null;
              const wDays = daysUntil(a.warranty_expires_at);
              const warnW = wDays !== null && wDays >= 0 && wDays <= 30;
              return (
                <tr key={a.id} onClick={() => navigate(`/assets/${a.id}`)} style={{ cursor: 'pointer' }} className={selected.has(a.id) ? 'row-selected' : ''}>
                  <td onClick={e => e.stopPropagation()}><input type="checkbox" checked={selected.has(a.id)} onChange={() => toggleOne(a.id)} style={{ width: 'auto' }} /></td>
                  <td>
                    <div className="av-name">{a.name}</div>
                    <div className="av-sub">{[a.serial_number, a.model].filter(Boolean).join(' · ') || '—'}</div>
                  </td>
                  <td onClick={e => e.stopPropagation()}><QrBox assetId={a.id} onClick={() => setQrAsset(a)} /></td>
                  <td><Badge value={a.status} /></td>
                  <td>
                    {emp
                      ? <div className="person-cell" style={{ gap: 7 }}>
                          <div className="av" style={{ width: 26, height: 26, fontSize: 10 }}>{emp.full_name[0].toUpperCase()}</div>
                          <div>
                            <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--text1)' }}>{emp.full_name}</div>
                            <div style={{ fontSize: 11, color: 'var(--text2)' }}>{emp.department ?? emp.email}</div>
                          </div>
                        </div>
                      : <span style={{ fontSize: 12, color: 'var(--text2)' }}>—</span>}
                  </td>
                  <td>{a.location ? <span className="chip">{cityOf(a.location)}</span> : <span style={{ color: 'var(--text2)' }}>—</span>}</td>
                  <td>
                    <AssetTypeChips asset={a} />
                  </td>
                  <td style={{ fontFamily: "'IBM Plex Mono',monospace", fontSize: 11, color: 'var(--text2)' }}>
                    {a.purchase_cost ? `€${Number(a.purchase_cost).toLocaleString()}` : '—'}
                  </td>
                  <td>
                    <span className={`badge ${a.condition === 'Good' || a.condition === 'New' ? 'badge-green' : a.condition === 'Fair' ? 'badge-amber' : a.condition === 'Poor' || a.condition === 'Damaged' ? 'badge-red' : 'badge-gray'}`}>
                      {a.condition ?? '—'}
                    </span>
                  </td>
                  <td>
                    {a.warranty_expires_at
                      ? <span style={{ fontSize: 11, fontFamily: "'IBM Plex Mono',monospace", color: warrantyColor(a.warranty_expires_at), fontWeight: warnW ? 700 : 400 }}>
                          {a.warranty_expires_at.slice(0, 10)}{warnW ? ' ⚠' : ''}
                        </span>
                      : <span style={{ color: 'var(--text2)' }}>—</span>}
                  </td>
                  <td className="td-actions" onClick={e => e.stopPropagation()}>
                    <ActionMenu items={[
                      { label: 'View',  icon: 'ti-eye',    onClick: () => navigate(`/assets/${a.id}`) },
                      { divider: true },
                      {
                        label: a.assigned_to ? 'Reassign' : 'Assign',
                        icon: a.assigned_to ? 'ti-arrows-exchange' : 'ti-user-plus',
                        onClick: () => openAssign(a),
                        disabled: a.status === 'RETIRED',
                      },
                      { divider: true },
                      { label: 'Edit', icon: 'ti-pencil', onClick: () => openEdit(a) },
                      { label: 'QR Code', icon: 'ti-qrcode', onClick: () => setQrAsset(a) },
                    ]} />
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        </div>
        )}

      </div>

      {/* Floating bulk bar */}
      {selected.size > 0 && (
        <div style={{ position: 'fixed', bottom: 24, left: '50%', transform: 'translateX(-50%)', background: 'var(--text1)', color: '#fff', borderRadius: 12, padding: '10px 18px', display: 'flex', alignItems: 'center', gap: 14, boxShadow: '0 8px 32px rgba(0,0,0,.35)', zIndex: 99 }}>
          <span style={{ fontSize: 12, fontWeight: 700 }}>{selected.size} selected</span>
          <div style={{ width: 1, height: 20, background: 'rgba(255,255,255,.2)' }} />
          {selected.size === 1 && (
            <>
              <button onClick={() => openEdit(selectedList[0])} style={{ background: 'none', border: 'none', color: '#fff', fontSize: 12, cursor: 'pointer', fontWeight: 600 }}>
                <i className="ti ti-pencil" /> Edit
              </button>
              <button onClick={() => setQrAsset(selectedList[0])} style={{ background: 'none', border: 'none', color: '#fff', fontSize: 12, cursor: 'pointer', fontWeight: 600 }}>
                <i className="ti ti-qrcode" /> QR Code
              </button>
            </>
          )}
          <button onClick={() => setModal('bulk-assign')} style={{ background: 'none', border: 'none', color: '#fff', fontSize: 12, cursor: 'pointer', fontWeight: 600 }}>
            <i className="ti ti-user-plus" /> {selectedList.some(a => a.assigned_to) ? 'Reassign' : 'Assign'}
          </button>
          <button onClick={() => setModal('bulk-condition')} style={{ background: 'none', border: 'none', color: '#fff', fontSize: 12, cursor: 'pointer', fontWeight: 600 }}>
            <i className="ti ti-tag" /> Condition
          </button>
          <button onClick={handleBulkRetire} style={{ background: 'none', border: 'none', color: '#fca5a5', fontSize: 12, cursor: 'pointer', fontWeight: 600 }}>
            <i className="ti ti-trash" /> {selected.size === 1 ? 'Retire' : 'Retire All'}
          </button>
          <button onClick={() => setSelected(new Set())} style={{ background: 'none', border: 'none', color: 'rgba(255,255,255,.5)', fontSize: 14, cursor: 'pointer', lineHeight: 1 }}>×</button>
        </div>
      )}

      {/* Create / Edit modal */}
      {(modal === 'create' || modal === 'edit') && (
        <Modal title={modal === 'create' ? 'New Asset' : 'Edit Asset'} onClose={close}>
          <div className="modal-body">
            {formError && <div className="field-error" style={{ marginBottom: 14 }}>{formError}</div>}
            <div className="form-row">
              <div className="form-group"><label>Name *</label><input value={form.name} onChange={e => setForm(f => ({ ...f, name: e.target.value }))} placeholder="MacBook Pro 14in" /></div>
              <div className="form-group">
                <label>Type *</label>
                <select value={form.asset_type} onChange={e => setForm(f => ({ ...f, asset_type: e.target.value, subcategory: '' }))}>
                  <option value="">Select type…</option>
                  {ASSET_TYPES.map(t => <option key={t}>{t}</option>)}
                </select>
              </div>
            </div>
            {form.asset_type === 'Accessory' && (
              <div className="form-group">
                <label>Accessory Type</label>
                <select value={form.subcategory} onChange={e => setForm(f => ({ ...f, subcategory: e.target.value }))}>
                  <option value="">Select accessory…</option>
                  {ACCESSORY_SUBTYPES.map(s => <option key={s}>{s}</option>)}
                </select>
              </div>
            )}
            <div className="form-row">
              <div className="form-group"><label>Serial Number</label><input value={form.serial_number} onChange={e => setForm(f => ({ ...f, serial_number: e.target.value }))} placeholder="C02X…" /></div>
              <div className="form-group"><label>Model</label><input value={form.model} onChange={e => setForm(f => ({ ...f, model: e.target.value }))} placeholder="M3 Pro" /></div>
            </div>
            <div className="form-row">
              <div className="form-group">
                <label>Condition</label>
                <select value={form.condition} onChange={e => setForm(f => ({ ...f, condition: e.target.value }))}>
                  {CONDITIONS.map(c => <option key={c}>{c}</option>)}
                </select>
              </div>
              <div className="form-group">
                <label>Office</label>
                <select value={form.location} onChange={e => setForm(f => ({ ...f, location: e.target.value }))}>
                  <option value="">Select office…</option>
                  {OFFICES.map(o => <option key={o}>{o}</option>)}
                  {form.location && !OFFICES.includes(form.location) && <option value={form.location}>{form.location}</option>}
                </select>
              </div>
            </div>
            <div className="form-row">
              <div className="form-group"><label>Purchase Date</label><input type="date" value={form.purchase_date} onChange={e => setForm(f => ({ ...f, purchase_date: e.target.value }))} /></div>
              <div className="form-group"><label>Purchase Cost (€)</label><input type="number" value={form.purchase_cost} onChange={e => setForm(f => ({ ...f, purchase_cost: e.target.value }))} /></div>
            </div>
            <div className="form-row">
              <div className="form-group"><label>Purchased By</label><input value={form.purchased_by} onChange={e => setForm(f => ({ ...f, purchased_by: e.target.value }))} placeholder="Name, dept, or procurement contact" /></div>
              <div className="form-group"><label>Warranty Expires</label><input type="date" value={form.warranty_expires_at} onChange={e => setForm(f => ({ ...f, warranty_expires_at: e.target.value }))} /></div>
            </div>
          </div>
          <div className="modal-footer">
            <button className="btn btn-ghost" onClick={close}>Cancel</button>
            <button className="btn btn-primary" onClick={handleSave} disabled={saving}>{saving ? 'Saving…' : modal === 'create' ? 'Create Asset' : 'Save Changes'}</button>
          </div>
        </Modal>
      )}

      {/* Assign modal */}
      {modal === 'assign' && (
        <Modal title={`${activeAsset?.assigned_to ? 'Reassign' : 'Assign'} — ${activeAsset?.name}`} onClose={close}>
          <div className="modal-body">
            <p style={{ fontSize: 13, color: 'var(--text1)', marginBottom: 14 }}>Current status: <Badge value={activeAsset?.status} /></p>
            {formError && <div className="field-error" style={{ marginBottom: 14 }}>{formError}</div>}
            <div className="form-group">
              <label>Assign to Employee</label>
              <select value={assignEmpId} onChange={e => setAssignEmpId(e.target.value)}>
                <option value="">Select employee…</option>
                {activeAsset?.assigned_to && <option value="__UNASSIGN__">— Unassign · keep Available —</option>}
                {!activeAsset?.assigned_to && <option value="__UNASSIGN__">— Don't assign · keep Available —</option>}
                {assignableEmployees.map(e => <option key={e.id} value={e.id}>{e.full_name} ({e.email})</option>)}
              </select>
              {assignEmpId === '__UNASSIGN__' && (
                <p style={{ fontSize: 11, color: 'var(--text2)', marginTop: 6, textTransform: 'none', letterSpacing: 0 }}>
                  Releases this device from its current holder and returns it to the available pool.
                </p>
              )}
            </div>
          </div>
          <div className="modal-footer">
            <button className="btn btn-ghost" onClick={close}>Cancel</button>
            <button className="btn btn-primary" onClick={handleAssign} disabled={saving}>
              {saving ? 'Saving…' : assignEmpId === '__UNASSIGN__' ? 'Make Available' : 'Assign Asset'}
            </button>
          </div>
        </Modal>
      )}

      {/* Retire modal */}
      {modal === 'retire' && (
        <Modal title="Retire Asset" onClose={close}>
          <div className="modal-body">
            <p style={{ fontSize: 13, color: 'var(--text1)', marginBottom: 14, lineHeight: 1.6 }}>
              Retire <strong>{activeAsset?.name}</strong>? This marks the asset as end-of-life and cannot be undone.
            </p>
            {formError && <div className="field-error" style={{ marginBottom: 14 }}>{formError}</div>}
            <div className="form-group">
              <label>Reason *</label>
              <select value={retireReason} onChange={e => setRetireReason(e.target.value)}>
                <option value="">Select reason…</option>
                {RETIRE_REASONS.map(r => <option key={r}>{r}</option>)}
              </select>
            </div>
            <div className="form-group">
              <label>Notes</label>
              <textarea value={retireNotes} onChange={e => setRetireNotes(e.target.value)} rows={3} placeholder="Optional notes…" style={{ resize: 'vertical' }} />
            </div>
          </div>
          <div className="modal-footer">
            <button className="btn btn-ghost" onClick={close}>Cancel</button>
            <button className="btn btn-danger" onClick={handleRetire} disabled={saving}>{saving ? 'Retiring…' : 'Retire Asset'}</button>
          </div>
        </Modal>
      )}

      {/* Bulk assign */}
      {modal === 'bulk-assign' && (
        <Modal title={`Reassign ${selectedList.length} Assets`} onClose={close}>
          <div className="modal-body">
            {formError && <div className="field-error" style={{ marginBottom: 14 }}>{formError}</div>}
            <div className="form-group">
              <label>Assign to Employee</label>
              <select value={assignEmpId} onChange={e => setAssignEmpId(e.target.value)}>
                <option value="">Select employee…</option>
                <option value="__UNASSIGN__">— Don't assign · keep Available —</option>
                {assignableEmployees.map(e => <option key={e.id} value={e.id}>{e.full_name} ({e.email})</option>)}
              </select>
              {assignEmpId === '__UNASSIGN__' && (
                <p style={{ fontSize: 11, color: 'var(--text2)', marginTop: 6, textTransform: 'none', letterSpacing: 0 }}>
                  Releases {selectedList.length > 1 ? 'these devices' : 'this device'} from any current holder and returns {selectedList.length > 1 ? 'them' : 'it'} to the available pool.
                </p>
              )}
            </div>
          </div>
          <div className="modal-footer">
            <button className="btn btn-ghost" onClick={close}>Cancel</button>
            <button className="btn btn-primary" disabled={saving} onClick={async () => {
              if (!assignEmpId) { setFormError('Select an option.'); return; }
              setSaving(true);
              try {
                if (assignEmpId === '__UNASSIGN__') await Promise.all(selectedList.map(a => api.unassign(a.id)));
                else                                await Promise.all(selectedList.map(a => api.assign(a.id, assignEmpId)));
                reload(); close();
              }
              catch (e) { setFormError(e.message); }
              finally { setSaving(false); }
            }}>{saving ? 'Saving…' : assignEmpId === '__UNASSIGN__' ? 'Make Available' : 'Assign All'}</button>
          </div>
        </Modal>
      )}

      {/* Bulk condition */}
      {modal === 'bulk-condition' && (
        <Modal title={`Set Condition — ${selectedList.length} Assets`} onClose={close}>
          <div className="modal-body">
            {formError && <div className="field-error" style={{ marginBottom: 14 }}>{formError}</div>}
            <div className="form-group">
              <label>Condition</label>
              <select defaultValue="" onChange={e => e.target.value && handleBulkCondition(e.target.value)}>
                <option value="">Select condition…</option>
                {CONDITIONS.map(c => <option key={c}>{c}</option>)}
              </select>
            </div>
          </div>
          <div className="modal-footer">
            <button className="btn btn-ghost" onClick={close}>Cancel</button>
          </div>
        </Modal>
      )}

      {/* Bulk import */}
      {modal === 'import' && (
        <Modal title="Bulk Import Devices" onClose={close}>
          <div className="modal-body">
            <p style={{ fontSize: 13, color: 'var(--text1)', lineHeight: 1.6, marginBottom: 12 }}>
              Upload a CSV whose first row is the column headers. The headers must match the template
              exactly so each value lands in the right field.
            </p>
            <button className="btn btn-ghost" onClick={downloadTemplate} style={{ marginBottom: 16 }}>
              <i className="ti ti-download" /> Download CSV template
            </button>

            <div className="form-group">
              <label>CSV File</label>
              <input type="file" accept=".csv,text/csv" onChange={handleImportFile} />
            </div>

            <div style={{ fontSize: 11, color: 'var(--text2)', background: 'var(--bg3)', borderRadius: 8, padding: '10px 12px', marginTop: 4, lineHeight: 1.8, textTransform: 'none', letterSpacing: 0 }}>
              <strong style={{ color: 'var(--text1)' }}>Columns (in order):</strong><br />
              <span style={{ fontFamily: "'IBM Plex Mono',monospace" }}>{IMPORT_COLUMNS.join(', ')}</span><br />
              Required: <code>name</code> and <code>asset_type</code>. Dates as <code>YYYY-MM-DD</code>,
              cost as a plain number; leave any unknown field blank.
            </div>

            {importError && <div className="field-error" style={{ marginTop: 14 }}>{importError}</div>}

            {importRows.length > 0 && !importResults && (
              <div style={{ marginTop: 14, fontSize: 13, color: 'var(--text1)' }}>
                <i className="ti ti-file-check" style={{ color: 'var(--primary)' }} /> {importFileName}:{' '}
                <strong>{importRows.length}</strong> device{importRows.length === 1 ? '' : 's'} ready to import.
              </div>
            )}

            {importResults && (() => {
              const ok = importResults.filter(r => r.ok);
              const failed = importResults.filter(r => !r.ok);
              return (
                <div style={{ marginTop: 14 }}>
                  <div style={{ fontSize: 13, fontWeight: 700, marginBottom: 8 }}>
                    <span style={{ color: '#15803d' }}><i className="ti ti-check" /> {ok.length} imported</span>
                    {failed.length > 0 && <span style={{ color: '#991b1b', marginLeft: 12 }}><i className="ti ti-x" /> {failed.length} failed</span>}
                  </div>
                  {failed.length > 0 && (
                    <div style={{ maxHeight: 170, overflowY: 'auto', fontSize: 11, fontFamily: "'IBM Plex Mono',monospace", background: 'var(--bg3)', borderRadius: 8, padding: 10 }}>
                      {failed.map((r, i) => (
                        <div key={i} style={{ color: '#991b1b', marginBottom: 4 }}>
                          {r.serial || `row ${i + 1}`}: {r.error}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            })()}
          </div>
          <div className="modal-footer">
            <button className="btn btn-ghost" onClick={close}>{importResults ? 'Close' : 'Cancel'}</button>
            {!importResults && (
              <button className="btn btn-primary" onClick={handleImport} disabled={importing || importRows.length === 0}>
                {importing ? 'Importing…' : `Import ${importRows.length || ''} ${importRows.length === 1 ? 'Device' : 'Devices'}`}
              </button>
            )}
          </div>
        </Modal>
      )}

      {/* QR Code modal */}
      {qrAsset && (
        <Modal title={`QR Code — ${qrAsset.name}`} onClose={() => setQrAsset(null)}>
          <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 20 }}>
            <img
              src={`${API_BASE}/api/public/asset/${qrAsset.id}/qr.png`}
              alt="Device QR Code"
              style={{ width: 220, height: 220, borderRadius: 8, border: '1px solid var(--border)' }}
            />
            <div style={{ textAlign: 'center' }}>
              <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--text1)', marginBottom: 4 }}>{qrAsset.name}</div>
              {qrAsset.serial_number && <div style={{ fontSize: 11, color: 'var(--text2)', fontFamily: "'IBM Plex Mono',monospace" }}>{qrAsset.serial_number}</div>}
            </div>
            <div style={{ fontSize: 11, color: 'var(--text2)', textAlign: 'center', lineHeight: 1.6 }}>
              Scan this QR with any phone camera to view the device profile.<br />
              The page is publicly accessible — no login needed.
            </div>
            <div style={{ display: 'flex', gap: 10 }}>
              <a
                href={`${API_BASE}/api/public/asset/${qrAsset.id}/qr.png`}
                download={`${qrAsset.name.replace(/\s+/g, '-')}-qr.png`}
                className="btn btn-ghost"
                style={{ fontSize: 12, textDecoration: 'none' }}
              >
                <i className="ti ti-download" /> Download PNG
              </a>
              <a
                href={`/device/${qrAsset.id}`}
                target="_blank"
                rel="noopener noreferrer"
                className="btn btn-primary"
                style={{ fontSize: 12, textDecoration: 'none' }}
              >
                <i className="ti ti-external-link" /> Open Device Page
              </a>
            </div>
          </div>
          <div className="modal-footer">
            <button className="btn btn-ghost" onClick={() => setQrAsset(null)}>Close</button>
          </div>
        </Modal>
      )}
    </div>
  );
}
