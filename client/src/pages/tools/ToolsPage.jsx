import { useState } from 'react';
import { useAsync } from '../../hooks/useAsync.js';
import * as api from '../../api/tools.js';
import { list as listEmployees } from '../../api/employees.js';
import Modal from '../../components/common/Modal.jsx';
import ActionMenu from '../../components/common/ActionMenu.jsx';

const EMPTY = { name: '', category: '', vendor: '', monthly_cost: '', renewal_date: '' };

function renewalWarning(date) {
  if (!date) return null;
  const days = Math.ceil((new Date(date) - Date.now()) / 86400000);
  if (days < 0)  return { label: 'Expired',  cls: 'badge-red' };
  if (days <= 7)  return { label: `${days}d`, cls: 'badge-red' };
  if (days <= 30) return { label: `${days}d`, cls: 'badge-amber' };
  if (days <= 60) return { label: `${days}d`, cls: 'badge-blue' };
  return null;
}

export default function ToolsPage() {
  const { data: tools, loading, error, reload } = useAsync(api.list);
  const { data: employees } = useAsync(listEmployees);
  const [search, setSearch]           = useState('');
  const [modal, setModal]             = useState(null);
  const [selected, setSelected]       = useState(null);
  const [form, setForm]               = useState(EMPTY);
  const [assignEmpId, setAssignEmpId] = useState('');
  const [saving, setSaving]           = useState(false);
  const [formError, setFormError]     = useState('');

  const filtered = (tools ?? []).filter(t =>
    `${t.name} ${t.vendor ?? ''} ${t.category ?? ''}`.toLowerCase().includes(search.toLowerCase())
  );

  const totalSpend = (tools ?? []).filter(t => !t.is_deprecated).reduce((s, t) => s + Number(t.monthly_cost || 0), 0);

  function openCreate() { setForm(EMPTY); setFormError(''); setModal('create'); }
  function openEdit(t)  { setSelected(t); setForm({ name: t.name, category: t.category ?? '', vendor: t.vendor ?? '', monthly_cost: t.monthly_cost ?? '', renewal_date: t.renewal_date ? t.renewal_date.slice(0, 10) : '' }); setFormError(''); setModal('edit'); }
  function openAssign(t){ setSelected(t); setAssignEmpId(''); setFormError(''); setModal('assign'); }
  function openDeprecate(t){ setSelected(t); setModal('deprecate'); }
  function close() { setModal(null); setSelected(null); }

  async function handleSave() {
    if (!form.name.trim()) { setFormError('Name is required.'); return; }
    setSaving(true); setFormError('');
    try {
      const p = { ...form, monthly_cost: form.monthly_cost || null, renewal_date: form.renewal_date || null };
      if (modal === 'create') await api.create(p);
      else                    await api.update(selected.id, p);
      reload(); close();
    } catch (e) { setFormError(e.message); }
    finally { setSaving(false); }
  }

  async function handleAssign() {
    if (!assignEmpId) { setFormError('Select an employee.'); return; }
    setSaving(true); setFormError('');
    try { await api.assignUser(selected.id, assignEmpId); reload(); close(); }
    catch (e) { setFormError(e.message); }
    finally { setSaving(false); }
  }

  async function handleDeprecate() {
    setSaving(true);
    try { await api.deprecate(selected.id); reload(); close(); }
    catch (e) { setFormError(e.message); }
    finally { setSaving(false); }
  }

  return (
    <div>
      {/* Spend stat */}
      <div className="stats-row" style={{ gridTemplateColumns: 'repeat(3,minmax(0,1fr))' }}>
        <div className="stat-card">
          <div className="stat-label">Monthly SaaS Spend</div>
          <div className="stat-val">€{totalSpend.toFixed(0)}</div>
          <div className="stat-sub">Active tools only</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">Active Tools</div>
          <div className="stat-val">{(tools ?? []).filter(t => !t.is_deprecated).length}</div>
          <div className="stat-sub">In use</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">Deprecated</div>
          <div className="stat-val">{(tools ?? []).filter(t => t.is_deprecated).length}</div>
          <div className="stat-sub">Retired tools</div>
        </div>
      </div>

      <div className="section">
        <div className="section-header">
          <i className="ti ti-apps" style={{ color: 'var(--primary)', fontSize: 16 }} />
          <div className="section-title">Tools & Subscriptions</div>
          <div className="section-sub">{filtered.length} tools</div>
          <div className="section-actions">
            <div className="search-box">
              <i className="ti ti-search" style={{ color: 'var(--text2)', fontSize: 14 }} />
              <input placeholder="Search name, vendor, category…" value={search} onChange={e => setSearch(e.target.value)} />
            </div>
            <button className="btn btn-primary" onClick={openCreate}>
              <i className="ti ti-plus" /> New Tool
            </button>
          </div>
        </div>

        {error && <div className="field-error" style={{ margin: '12px 18px' }}>{error}</div>}

        <table>
          <thead>
            <tr>{['Name', 'Category', 'Vendor', 'Monthly Cost', 'Renewal', 'Status'].map(h => <th key={h}>{h}</th>)}<th className="th-actions"></th></tr>
          </thead>
          <tbody>
            {loading && <tr><td colSpan={7} className="empty-row">Loading…</td></tr>}
            {!loading && filtered.length === 0 && <tr><td colSpan={7} className="empty-row">No tools found.</td></tr>}
            {filtered.map(t => {
              const warn = renewalWarning(t.renewal_date);
              return (
                <tr key={t.id} style={{ opacity: t.is_deprecated ? 0.45 : 1 }}>
                  <td><span className="av-name">{t.name}</span></td>
                  <td>{t.category ? <span className="chip">{t.category}</span> : '—'}</td>
                  <td style={{ color: 'var(--text2)', fontSize: 12 }}>{t.vendor ?? '—'}</td>
                  <td style={{ fontFamily: "'IBM Plex Mono',monospace", fontSize: 12, fontWeight: 700 }}>
                    {t.monthly_cost ? `€${Number(t.monthly_cost).toFixed(2)}` : '—'}
                  </td>
                  <td>
                    {t.renewal_date
                      ? <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                          <span style={{ fontFamily: "'IBM Plex Mono',monospace", fontSize: 11, color: 'var(--text2)' }}>{t.renewal_date.slice(0, 10)}</span>
                          {warn && <span className={`badge ${warn.cls}`}>{warn.label}</span>}
                        </div>
                      : '—'}
                  </td>
                  <td>
                    <span className={`badge ${t.is_deprecated ? 'badge-gray' : 'badge-green'}`}>
                      {t.is_deprecated ? 'Deprecated' : 'Active'}
                    </span>
                  </td>
                  <td className="td-actions">
                    <ActionMenu items={[
                      { label: 'Edit',       icon: 'ti-pencil',    onClick: () => openEdit(t),       disabled: t.is_deprecated },
                      { label: 'Assign',     icon: 'ti-user-plus', onClick: () => openAssign(t),     disabled: t.is_deprecated },
                      { divider: true },
                      { label: 'Deprecate',  icon: 'ti-archive',   onClick: () => openDeprecate(t),  danger: true, disabled: t.is_deprecated },
                    ]} />
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {(modal === 'create' || modal === 'edit') && (
        <Modal title={modal === 'create' ? 'New Tool' : 'Edit Tool'} onClose={close}>
          <div className="modal-body">
            {formError && <div className="field-error" style={{ marginBottom: 14 }}>{formError}</div>}
            <div className="form-group"><label>Name *</label><input value={form.name} onChange={e => setForm(f => ({ ...f, name: e.target.value }))} placeholder="Slack" /></div>
            <div className="form-row">
              <div className="form-group"><label>Category</label><input value={form.category} onChange={e => setForm(f => ({ ...f, category: e.target.value }))} placeholder="Communication" /></div>
              <div className="form-group"><label>Vendor</label><input value={form.vendor} onChange={e => setForm(f => ({ ...f, vendor: e.target.value }))} placeholder="Salesforce" /></div>
            </div>
            <div className="form-row">
              <div className="form-group"><label>Monthly Cost (€)</label><input type="number" value={form.monthly_cost} onChange={e => setForm(f => ({ ...f, monthly_cost: e.target.value }))} /></div>
              <div className="form-group"><label>Renewal Date</label><input type="date" value={form.renewal_date} onChange={e => setForm(f => ({ ...f, renewal_date: e.target.value }))} /></div>
            </div>
          </div>
          <div className="modal-footer">
            <button className="btn btn-ghost" onClick={close}>Cancel</button>
            <button className="btn btn-primary" onClick={handleSave} disabled={saving}>{saving ? 'Saving…' : modal === 'create' ? 'Create Tool' : 'Save Changes'}</button>
          </div>
        </Modal>
      )}

      {modal === 'assign' && (
        <Modal title={`Assign User — ${selected?.name}`} onClose={close}>
          <div className="modal-body">
            {formError && <div className="field-error" style={{ marginBottom: 14 }}>{formError}</div>}
            <div className="form-group">
              <label>Employee</label>
              <select value={assignEmpId} onChange={e => setAssignEmpId(e.target.value)}>
                <option value="">Select employee…</option>
                {(employees ?? []).filter(e => e.status === 'ACTIVE').map(e => <option key={e.id} value={e.id}>{e.full_name}</option>)}
              </select>
            </div>
          </div>
          <div className="modal-footer">
            <button className="btn btn-ghost" onClick={close}>Cancel</button>
            <button className="btn btn-primary" onClick={handleAssign} disabled={saving}>{saving ? 'Assigning…' : 'Assign'}</button>
          </div>
        </Modal>
      )}

      {modal === 'deprecate' && (
        <Modal title="Deprecate Tool" onClose={close}>
          <div className="modal-body">
            <p style={{ fontSize: 13, color: 'var(--text1)', lineHeight: 1.6 }}>
              Mark <strong>{selected?.name}</strong> as deprecated? All user assignments will be revoked immediately.
            </p>
          </div>
          <div className="modal-footer">
            <button className="btn btn-ghost" onClick={close}>Cancel</button>
            <button className="btn btn-danger" onClick={handleDeprecate} disabled={saving}>{saving ? 'Deprecating…' : 'Deprecate'}</button>
          </div>
        </Modal>
      )}
    </div>
  );
}
