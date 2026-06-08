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
  const [search, setSearch]           = useState('');
  const [filterStatus, setFilter]     = useState('ALL');
  const [modal, setModal]             = useState(null);
  const [selected, setSelected]       = useState(null);
  const [form, setForm]               = useState(EMPTY);
  const [assignEmpId, setAssignEmpId] = useState('');
  const [saving, setSaving]           = useState(false);
  const [formError, setFormError]     = useState('');

  const filtered = (assets ?? []).filter(a => {
    const matchSearch = `${a.name} ${a.serial_number ?? ''} ${a.location ?? ''} ${a.asset_type}`.toLowerCase().includes(search.toLowerCase());
    const matchStatus = filterStatus === 'ALL' || a.status === filterStatus;
    return matchSearch && matchStatus;
  });

  function openCreate() { setForm(EMPTY); setFormError(''); setModal('create'); }
  function openEdit(a) {
    setSelected(a);
    setForm({ name: a.name, asset_type: a.asset_type, serial_number: a.serial_number ?? '', model: a.model ?? '', condition: a.condition ?? 'Good', location: a.location ?? '', purchase_date: a.purchase_date ? a.purchase_date.slice(0, 10) : '', purchase_cost: a.purchase_cost ?? '', warranty_expires_at: a.warranty_expires_at ? a.warranty_expires_at.slice(0, 10) : '' });
    setFormError(''); setModal('edit');
  }
  function openAssign(a) { setSelected(a); setAssignEmpId(''); setFormError(''); setModal('assign'); }
  function openRetire(a) { setSelected(a); setFormError(''); setModal('retire'); }
  function close() { setModal(null); setSelected(null); }

  async function handleSave() {
    if (!form.name.trim() || !form.asset_type) { setFormError('Name and type are required.'); return; }
    setSaving(true); setFormError('');
    try {
      const p = { ...form, purchase_cost: form.purchase_cost || null, purchase_date: form.purchase_date || null, warranty_expires_at: form.warranty_expires_at || null };
      if (modal === 'create') await api.create(p);
      else                    await api.update(selected.id, p);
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

  const warrantyWarn = (d) => { if (!d) return false; const days = (new Date(d) - Date.now()) / 86400000; return days >= 0 && days <= 30; };

  return (
    <div>
      <div className="section">
        <div className="section-header">
          <i className="ti ti-package" style={{ color: 'var(--primary)', fontSize: 16 }} />
          <div className="section-title">Asset Register</div>
          <div className="section-sub">{filtered.length} assets</div>
          <div className="section-actions">
            <div className="search-box">
              <i className="ti ti-search" style={{ color: 'var(--text2)', fontSize: 14 }} />
              <input placeholder="Search name, serial, location…" value={search} onChange={e => setSearch(e.target.value)} />
            </div>
            <select
              value={filterStatus}
              onChange={e => setFilter(e.target.value)}
              style={{ width: 'auto', padding: '8px 12px', fontSize: 12, minHeight: 34 }}
            >
              <option value="ALL">All statuses</option>
              <option>AVAILABLE</option><option>ASSIGNED</option><option>REPAIR</option><option>RETIRED</option>
            </select>
            <button className="btn btn-primary" onClick={openCreate}>
              <i className="ti ti-plus" /> New Asset
            </button>
          </div>
        </div>

        {error && <div className="field-error" style={{ margin: '12px 18px' }}>{error}</div>}

        <table>
          <thead>
            <tr>{['Name', 'Type', 'Serial', 'Status', 'Condition', 'Location', 'Warranty', 'Actions'].map(h => <th key={h}>{h}</th>)}</tr>
          </thead>
          <tbody>
            {loading && <tr><td colSpan={8} className="empty-row">Loading…</td></tr>}
            {!loading && filtered.length === 0 && <tr><td colSpan={8} className="empty-row">No assets found.</td></tr>}
            {filtered.map(a => (
              <tr key={a.id} style={{ opacity: a.status === 'RETIRED' ? 0.5 : 1 }}>
                <td>
                  <div className="av-name">{a.name}</div>
                  {a.model && <div className="av-sub">{a.model}</div>}
                </td>
                <td><span className="chip">{a.asset_type}</span></td>
                <td style={{ fontFamily: "'IBM Plex Mono',monospace", fontSize: 11, color: 'var(--text2)' }}>{a.serial_number ?? '—'}</td>
                <td><Badge value={a.status} /></td>
                <td>{a.condition ?? '—'}</td>
                <td>{a.location ?? '—'}</td>
                <td>
                  {a.warranty_expires_at
                    ? <span style={warrantyWarn(a.warranty_expires_at) ? { color: '#92400e', fontWeight: 700, fontSize: 11 } : { fontSize: 11, fontFamily: "'IBM Plex Mono',monospace" }}>
                        {a.warranty_expires_at.slice(0, 10)}{warrantyWarn(a.warranty_expires_at) ? ' ⚠' : ''}
                      </span>
                    : '—'}
                </td>
                <td className="td-actions">
                  {a.status !== 'RETIRED' && <>
                    <button className="action-btn" onClick={() => openEdit(a)}>Edit</button>
                    <button className="action-btn" onClick={() => openAssign(a)}>Assign</button>
                    <button className="action-btn danger" onClick={() => openRetire(a)}>Retire</button>
                  </>}
                  {a.status === 'RETIRED' && <span style={{ fontSize: 11, color: 'var(--text2)' }}>Retired</span>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {(modal === 'create' || modal === 'edit') && (
        <Modal title={modal === 'create' ? 'New Asset' : 'Edit Asset'} onClose={close}>
          <div className="modal-body">
            {formError && <div className="field-error" style={{ marginBottom: 14 }}>{formError}</div>}
            <div className="form-row">
              <div className="form-group"><label>Name *</label><input value={form.name} onChange={e => setForm(f => ({ ...f, name: e.target.value }))} placeholder="MacBook Pro 14in" /></div>
              <div className="form-group">
                <label>Type *</label>
                <select value={form.asset_type} onChange={e => setForm(f => ({ ...f, asset_type: e.target.value }))}>
                  <option value="">Select type…</option>
                  {ASSET_TYPES.map(t => <option key={t}>{t}</option>)}
                </select>
              </div>
            </div>
            <div className="form-row">
              <div className="form-group"><label>Serial Number</label><input value={form.serial_number} onChange={e => setForm(f => ({ ...f, serial_number: e.target.value }))} placeholder="C02X…" /></div>
              <div className="form-group"><label>Model</label><input value={form.model} onChange={e => setForm(f => ({ ...f, model: e.target.value }))} placeholder="M3 Pro" /></div>
            </div>
            <div className="form-row">
              <div className="form-group"><label>Condition</label><input value={form.condition} onChange={e => setForm(f => ({ ...f, condition: e.target.value }))} /></div>
              <div className="form-group"><label>Location</label><input value={form.location} onChange={e => setForm(f => ({ ...f, location: e.target.value }))} placeholder="Office A" /></div>
            </div>
            <div className="form-row">
              <div className="form-group"><label>Purchase Date</label><input type="date" value={form.purchase_date} onChange={e => setForm(f => ({ ...f, purchase_date: e.target.value }))} /></div>
              <div className="form-group"><label>Purchase Cost (€)</label><input type="number" value={form.purchase_cost} onChange={e => setForm(f => ({ ...f, purchase_cost: e.target.value }))} /></div>
            </div>
            <div className="form-group"><label>Warranty Expires</label><input type="date" value={form.warranty_expires_at} onChange={e => setForm(f => ({ ...f, warranty_expires_at: e.target.value }))} /></div>
          </div>
          <div className="modal-footer">
            <button className="btn btn-ghost" onClick={close}>Cancel</button>
            <button className="btn btn-primary" onClick={handleSave} disabled={saving}>{saving ? 'Saving…' : modal === 'create' ? 'Create Asset' : 'Save Changes'}</button>
          </div>
        </Modal>
      )}

      {modal === 'assign' && (
        <Modal title={`Assign — ${selected?.name}`} onClose={close}>
          <div className="modal-body">
            <p style={{ fontSize: 13, color: 'var(--text1)', marginBottom: 14 }}>Current status: <Badge value={selected?.status} /></p>
            {formError && <div className="field-error" style={{ marginBottom: 14 }}>{formError}</div>}
            <div className="form-group">
              <label>Assign to Employee</label>
              <select value={assignEmpId} onChange={e => setAssignEmpId(e.target.value)}>
                <option value="">Select employee…</option>
                {(employees ?? []).filter(e => e.status === 'ACTIVE').map(e => <option key={e.id} value={e.id}>{e.full_name} ({e.email})</option>)}
              </select>
            </div>
          </div>
          <div className="modal-footer">
            <button className="btn btn-ghost" onClick={close}>Cancel</button>
            <button className="btn btn-primary" onClick={handleAssign} disabled={saving}>{saving ? 'Assigning…' : 'Assign Asset'}</button>
          </div>
        </Modal>
      )}

      {modal === 'retire' && (
        <Modal title="Retire Asset" onClose={close}>
          <div className="modal-body">
            <p style={{ fontSize: 13, color: 'var(--text1)', lineHeight: 1.6 }}>
              Retire <strong>{selected?.name}</strong>? This action marks the asset as end-of-life and cannot be undone.
            </p>
            {formError && <div className="field-error" style={{ marginTop: 12 }}>{formError}</div>}
          </div>
          <div className="modal-footer">
            <button className="btn btn-ghost" onClick={close}>Cancel</button>
            <button className="btn btn-danger" onClick={handleRetire} disabled={saving}>{saving ? 'Retiring…' : 'Retire Asset'}</button>
          </div>
        </Modal>
      )}
    </div>
  );
}
