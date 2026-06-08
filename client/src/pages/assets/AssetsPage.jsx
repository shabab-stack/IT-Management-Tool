import { useState } from 'react';
import { useAsync } from '../../hooks/useAsync.js';
import * as api from '../../api/assets.js';
import { list as listEmployees } from '../../api/employees.js';
import Modal from '../../components/common/Modal.jsx';
import Badge from '../../components/common/Badge.jsx';

const EMPTY = { name: '', asset_type: '', serial_number: '', model: '', condition: 'Good', location: '', purchase_date: '', purchase_cost: '', warranty_expires_at: '' };
const ASSET_TYPES = ['Laptop', 'Desktop', 'Monitor', 'Phone', 'Tablet', 'Printer', 'Network', 'Other'];

export default function AssetsPage() {
  const { data: assets,    loading, error, reload } = useAsync(api.list);
  const { data: employees }                         = useAsync(listEmployees);
  const [search, setSearch]       = useState('');
  const [filterStatus, setFilter] = useState('ALL');
  const [modal, setModal]         = useState(null);
  const [selected, setSelected]   = useState(null);
  const [form, setForm]           = useState(EMPTY);
  const [assignEmpId, setAssignEmpId] = useState('');
  const [saving, setSaving]       = useState(false);
  const [formError, setFormError] = useState('');

  const filtered = (assets ?? []).filter(a => {
    const matchSearch = `${a.name} ${a.serial_number ?? ''} ${a.location ?? ''} ${a.asset_type}`.toLowerCase().includes(search.toLowerCase());
    const matchStatus = filterStatus === 'ALL' || a.status === filterStatus;
    return matchSearch && matchStatus;
  });

  function openCreate() { setForm(EMPTY); setFormError(''); setModal('create'); }

  function openEdit(a) {
    setSelected(a);
    setForm({
      name: a.name, asset_type: a.asset_type, serial_number: a.serial_number ?? '',
      model: a.model ?? '', condition: a.condition ?? 'Good', location: a.location ?? '',
      purchase_date: a.purchase_date ? a.purchase_date.slice(0, 10) : '',
      purchase_cost: a.purchase_cost ?? '',
      warranty_expires_at: a.warranty_expires_at ? a.warranty_expires_at.slice(0, 10) : '',
    });
    setFormError(''); setModal('edit');
  }

  function openAssign(a) { setSelected(a); setAssignEmpId(''); setFormError(''); setModal('assign'); }
  function openRetire(a) { setSelected(a); setFormError(''); setModal('retire'); }
  function close() { setModal(null); setSelected(null); }

  async function handleSave() {
    if (!form.name.trim() || !form.asset_type) { setFormError('Name and type are required.'); return; }
    setSaving(true); setFormError('');
    try {
      const payload = { ...form, purchase_cost: form.purchase_cost || null, purchase_date: form.purchase_date || null, warranty_expires_at: form.warranty_expires_at || null };
      if (modal === 'create') await api.create(payload);
      else                    await api.update(selected.id, payload);
      reload(); close();
    } catch (e) { setFormError(e.message); }
    finally { setSaving(false); }
  }

  async function handleAssign() {
    if (!assignEmpId) { setFormError('Select an employee.'); return; }
    setSaving(true); setFormError('');
    try { await api.assign(selected.id, assignEmpId); reload(); close(); }
    catch (e) { setFormError(e.message); }
    finally { setSaving(false); }
  }

  async function handleRetire() {
    setSaving(true);
    try { await api.retire(selected.id); reload(); close(); }
    catch (e) { setFormError(e.message); }
    finally { setSaving(false); }
  }

  const warrantyWarning = (date) => {
    if (!date) return false;
    const days = (new Date(date) - Date.now()) / 86400000;
    return days >= 0 && days <= 30;
  };

  return (
    <div style={S.page}>
      <div style={S.header}>
        <h1 style={S.title}>Assets</h1>
        <button style={S.primaryBtn} onClick={openCreate}>+ New Asset</button>
      </div>

      <div style={S.toolbar}>
        <input style={S.search} placeholder="Search name, serial, location…" value={search} onChange={e => setSearch(e.target.value)} />
        <select style={S.select} value={filterStatus} onChange={e => setFilter(e.target.value)}>
          <option value="ALL">All statuses</option>
          <option>AVAILABLE</option><option>ASSIGNED</option><option>REPAIR</option><option>RETIRED</option>
        </select>
      </div>

      {error && <p style={S.error}>{error}</p>}

      <div style={S.tableWrap}>
        <table style={S.table}>
          <thead>
            <tr style={S.thead}>
              {['Name', 'Type', 'Serial', 'Status', 'Condition', 'Location', 'Warranty', 'Actions'].map(h => <th key={h} style={S.th}>{h}</th>)}
            </tr>
          </thead>
          <tbody>
            {loading && <tr><td colSpan={8} style={S.empty}>Loading…</td></tr>}
            {!loading && filtered.length === 0 && <tr><td colSpan={8} style={S.empty}>No assets found.</td></tr>}
            {filtered.map(a => (
              <tr key={a.id} style={S.tr}>
                <td style={S.td}><strong>{a.name}</strong>{a.model ? <span style={S.sub}>{a.model}</span> : null}</td>
                <td style={S.td}>{a.asset_type}</td>
                <td style={S.td}>{a.serial_number ?? '—'}</td>
                <td style={S.td}><Badge value={a.status} /></td>
                <td style={S.td}>{a.condition ?? '—'}</td>
                <td style={S.td}>{a.location ?? '—'}</td>
                <td style={S.td}>
                  {a.warranty_expires_at
                    ? <span style={warrantyWarning(a.warranty_expires_at) ? S.warn : {}}>{a.warranty_expires_at.slice(0,10)}{warrantyWarning(a.warranty_expires_at) ? ' ⚠️' : ''}</span>
                    : '—'}
                </td>
                <td style={S.tdActions}>
                  {a.status !== 'RETIRED' && <>
                    <button style={S.actionBtn} onClick={() => openEdit(a)}>Edit</button>
                    <button style={S.actionBtn} onClick={() => openAssign(a)}>Assign</button>
                    <button style={{ ...S.actionBtn, color: '#dc2626' }} onClick={() => openRetire(a)}>Retire</button>
                  </>}
                  {a.status === 'RETIRED' && <span style={S.retiredLabel}>Retired</span>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p style={S.count}>{filtered.length} asset{filtered.length !== 1 ? 's' : ''}</p>

      {/* Create / Edit */}
      {(modal === 'create' || modal === 'edit') && (
        <Modal title={modal === 'create' ? 'New Asset' : 'Edit Asset'} onClose={close}>
          {formError && <p style={S.error}>{formError}</p>}
          <div style={S.formGrid}>
            <Field label="Name *" value={form.name} onChange={v => setForm(f => ({ ...f, name: v }))} />
            <div>
              <label style={S.label}>Type *</label>
              <select style={S.input} value={form.asset_type} onChange={e => setForm(f => ({ ...f, asset_type: e.target.value }))}>
                <option value="">Select type…</option>
                {ASSET_TYPES.map(t => <option key={t}>{t}</option>)}
              </select>
            </div>
            <Field label="Serial number" value={form.serial_number} onChange={v => setForm(f => ({ ...f, serial_number: v }))} />
            <Field label="Model" value={form.model} onChange={v => setForm(f => ({ ...f, model: v }))} />
            <Field label="Condition" value={form.condition} onChange={v => setForm(f => ({ ...f, condition: v }))} />
            <Field label="Location" value={form.location} onChange={v => setForm(f => ({ ...f, location: v }))} />
            <Field label="Purchase date" type="date" value={form.purchase_date} onChange={v => setForm(f => ({ ...f, purchase_date: v }))} />
            <Field label="Purchase cost (€)" type="number" value={form.purchase_cost} onChange={v => setForm(f => ({ ...f, purchase_cost: v }))} />
            <Field label="Warranty expires" type="date" value={form.warranty_expires_at} onChange={v => setForm(f => ({ ...f, warranty_expires_at: v }))} />
          </div>
          <div style={S.footer}>
            <button style={S.ghostBtn} onClick={close}>Cancel</button>
            <button style={S.primaryBtn} onClick={handleSave} disabled={saving}>
              {saving ? 'Saving…' : modal === 'create' ? 'Create' : 'Save changes'}
            </button>
          </div>
        </Modal>
      )}

      {/* Assign */}
      {modal === 'assign' && (
        <Modal title={`Assign — ${selected?.name}`} onClose={close}>
          <p style={{ margin: '0 0 12px', fontSize: 14 }}>Current status: <Badge value={selected?.status} /></p>
          {formError && <p style={S.error}>{formError}</p>}
          <label style={S.label}>Assign to employee</label>
          <select style={S.input} value={assignEmpId} onChange={e => setAssignEmpId(e.target.value)}>
            <option value="">Select employee…</option>
            {(employees ?? []).filter(e => e.status === 'ACTIVE').map(e => (
              <option key={e.id} value={e.id}>{e.full_name} ({e.email})</option>
            ))}
          </select>
          <div style={S.footer}>
            <button style={S.ghostBtn} onClick={close}>Cancel</button>
            <button style={S.primaryBtn} onClick={handleAssign} disabled={saving}>
              {saving ? 'Assigning…' : 'Assign'}
            </button>
          </div>
        </Modal>
      )}

      {/* Retire confirm */}
      {modal === 'retire' && (
        <Modal title="Retire Asset" onClose={close}>
          <p>Mark <strong>{selected?.name}</strong> as Retired? This cannot be undone.</p>
          {formError && <p style={S.error}>{formError}</p>}
          <div style={S.footer}>
            <button style={S.ghostBtn} onClick={close}>Cancel</button>
            <button style={{ ...S.primaryBtn, background: '#dc2626' }} onClick={handleRetire} disabled={saving}>
              {saving ? 'Retiring…' : 'Retire'}
            </button>
          </div>
        </Modal>
      )}
    </div>
  );
}

function Field({ label, type = 'text', value, onChange }) {
  return (
    <div>
      <label style={S.label}>{label}</label>
      <input style={S.input} type={type} value={value} onChange={e => onChange(e.target.value)} />
    </div>
  );
}

const S = {
  page:         { padding: 32 },
  header:       { display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 },
  title:        { margin: 0, fontSize: 24, fontWeight: 700 },
  toolbar:      { display: 'flex', gap: 10, marginBottom: 16 },
  search:       { flex: 1, maxWidth: 380, padding: '8px 12px', borderRadius: 8, border: '1px solid #d1d5db', fontSize: 14, boxSizing: 'border-box' },
  select:       { padding: '8px 12px', borderRadius: 8, border: '1px solid #d1d5db', fontSize: 14, background: '#fff' },
  tableWrap:    { overflowX: 'auto', border: '1px solid #e5e7eb', borderRadius: 10 },
  table:        { width: '100%', borderCollapse: 'collapse' },
  thead:        { background: '#f9fafb' },
  th:           { padding: '10px 14px', textAlign: 'left', fontSize: 12, fontWeight: 600, color: '#6b7280', textTransform: 'uppercase', letterSpacing: '.5px' },
  tr:           { borderTop: '1px solid #f3f4f6' },
  td:           { padding: '12px 14px', fontSize: 14, verticalAlign: 'middle' },
  tdActions:    { padding: '10px 14px', display: 'flex', gap: 6, alignItems: 'center' },
  sub:          { display: 'block', fontSize: 12, color: '#9ca3af' },
  warn:         { color: '#92400e', fontWeight: 600 },
  retiredLabel: { fontSize: 13, color: '#9ca3af' },
  empty:        { padding: 24, textAlign: 'center', color: '#9ca3af', fontSize: 14 },
  count:        { fontSize: 13, color: '#9ca3af', marginTop: 10 },
  primaryBtn:   { padding: '8px 18px', background: '#2563eb', color: '#fff', border: 'none', borderRadius: 8, cursor: 'pointer', fontWeight: 600, fontSize: 14 },
  ghostBtn:     { padding: '8px 18px', background: '#f3f4f6', color: '#374151', border: '1px solid #d1d5db', borderRadius: 8, cursor: 'pointer', fontSize: 14 },
  actionBtn:    { padding: '4px 10px', background: 'none', border: '1px solid #e5e7eb', borderRadius: 6, cursor: 'pointer', fontSize: 13 },
  formGrid:     { display: 'flex', flexDirection: 'column', gap: 12 },
  label:        { display: 'block', fontSize: 13, fontWeight: 500, marginBottom: 4 },
  input:        { padding: '8px 10px', border: '1px solid #d1d5db', borderRadius: 6, fontSize: 14, width: '100%', boxSizing: 'border-box' },
  footer:       { display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 24 },
  error:        { color: '#dc2626', fontSize: 13, margin: '0 0 12px' },
};
