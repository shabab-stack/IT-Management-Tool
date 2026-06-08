import { useState } from 'react';
import { useAsync } from '../../hooks/useAsync.js';
import * as api from '../../api/tools.js';
import { list as listEmployees } from '../../api/employees.js';
import Modal from '../../components/common/Modal.jsx';

const EMPTY = { name: '', category: '', vendor: '', monthly_cost: '', renewal_date: '' };

function renewalWarning(date) {
  if (!date) return null;
  const days = Math.ceil((new Date(date) - Date.now()) / 86400000);
  if (days < 0)  return { label: 'Expired', color: '#dc2626' };
  if (days <= 7)  return { label: `${days}d`, color: '#dc2626' };
  if (days <= 30) return { label: `${days}d`, color: '#d97706' };
  if (days <= 60) return { label: `${days}d`, color: '#2563eb' };
  return null;
}

export default function ToolsPage() {
  const { data: tools, loading, error, reload } = useAsync(api.list);
  const { data: employees } = useAsync(listEmployees);
  const [search, setSearch]       = useState('');
  const [modal, setModal]         = useState(null);
  const [selected, setSelected]   = useState(null);
  const [form, setForm]           = useState(EMPTY);
  const [assignEmpId, setAssignEmpId] = useState('');
  const [saving, setSaving]       = useState(false);
  const [formError, setFormError] = useState('');

  const filtered = (tools ?? []).filter(t =>
    `${t.name} ${t.vendor ?? ''} ${t.category ?? ''}`.toLowerCase().includes(search.toLowerCase())
  );

  function openCreate() { setForm(EMPTY); setFormError(''); setModal('create'); }
  function openEdit(t) { setSelected(t); setForm({ name: t.name, category: t.category ?? '', vendor: t.vendor ?? '', monthly_cost: t.monthly_cost ?? '', renewal_date: t.renewal_date ? t.renewal_date.slice(0,10) : '' }); setFormError(''); setModal('edit'); }
  function openAssign(t) { setSelected(t); setAssignEmpId(''); setFormError(''); setModal('assign'); }
  function openDeprecate(t) { setSelected(t); setModal('deprecate'); }
  function close() { setModal(null); setSelected(null); }

  async function handleSave() {
    if (!form.name.trim()) { setFormError('Name is required.'); return; }
    setSaving(true); setFormError('');
    try {
      const payload = { ...form, monthly_cost: form.monthly_cost || null, renewal_date: form.renewal_date || null };
      if (modal === 'create') await api.create(payload);
      else                    await api.update(selected.id, payload);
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

  const totalSpend = (tools ?? []).filter(t => !t.is_deprecated).reduce((s, t) => s + Number(t.monthly_cost || 0), 0);

  return (
    <div style={S.page}>
      <div style={S.header}>
        <div>
          <h1 style={S.title}>Tools & Subscriptions</h1>
          <p style={S.sub}>Monthly SaaS spend: <strong>€{totalSpend.toFixed(2)}</strong></p>
        </div>
        <button style={S.primaryBtn} onClick={openCreate}>+ New Tool</button>
      </div>

      <input style={S.search} placeholder="Search name, vendor, category…" value={search} onChange={e => setSearch(e.target.value)} />

      {error && <p style={S.error}>{error}</p>}

      <div style={S.tableWrap}>
        <table style={S.table}>
          <thead>
            <tr style={S.thead}>
              {['Name', 'Category', 'Vendor', 'Monthly cost', 'Renewal in', 'Status', 'Actions'].map(h => <th key={h} style={S.th}>{h}</th>)}
            </tr>
          </thead>
          <tbody>
            {loading && <tr><td colSpan={7} style={S.empty}>Loading…</td></tr>}
            {!loading && filtered.length === 0 && <tr><td colSpan={7} style={S.empty}>No tools found.</td></tr>}
            {filtered.map(t => {
              const warn = renewalWarning(t.renewal_date);
              return (
                <tr key={t.id} style={{ ...S.tr, opacity: t.is_deprecated ? 0.5 : 1 }}>
                  <td style={S.td}><strong>{t.name}</strong></td>
                  <td style={S.td}>{t.category ?? '—'}</td>
                  <td style={S.td}>{t.vendor ?? '—'}</td>
                  <td style={S.td}>{t.monthly_cost ? `€${Number(t.monthly_cost).toFixed(2)}` : '—'}</td>
                  <td style={S.td}>
                    {t.renewal_date
                      ? <span style={{ color: warn?.color ?? '#374151', fontWeight: warn ? 600 : 400 }}>
                          {t.renewal_date.slice(0,10)}{warn ? ` (${warn.label})` : ''}
                        </span>
                      : '—'}
                  </td>
                  <td style={S.td}>
                    <span style={t.is_deprecated ? S.deprecated : S.active}>
                      {t.is_deprecated ? 'Deprecated' : 'Active'}
                    </span>
                  </td>
                  <td style={S.tdActions}>
                    {!t.is_deprecated && <>
                      <button style={S.actionBtn} onClick={() => openEdit(t)}>Edit</button>
                      <button style={S.actionBtn} onClick={() => openAssign(t)}>Assign user</button>
                      <button style={{ ...S.actionBtn, color: '#dc2626' }} onClick={() => openDeprecate(t)}>Deprecate</button>
                    </>}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Create / Edit */}
      {(modal === 'create' || modal === 'edit') && (
        <Modal title={modal === 'create' ? 'New Tool' : 'Edit Tool'} onClose={close}>
          {formError && <p style={S.error}>{formError}</p>}
          <div style={S.formGrid}>
            <Field label="Name *" value={form.name} onChange={v => setForm(f => ({ ...f, name: v }))} />
            <Field label="Category" value={form.category} onChange={v => setForm(f => ({ ...f, category: v }))} />
            <Field label="Vendor" value={form.vendor} onChange={v => setForm(f => ({ ...f, vendor: v }))} />
            <Field label="Monthly cost (€)" type="number" value={form.monthly_cost} onChange={v => setForm(f => ({ ...f, monthly_cost: v }))} />
            <Field label="Renewal date" type="date" value={form.renewal_date} onChange={v => setForm(f => ({ ...f, renewal_date: v }))} />
          </div>
          <div style={S.footer}>
            <button style={S.ghostBtn} onClick={close}>Cancel</button>
            <button style={S.primaryBtn} onClick={handleSave} disabled={saving}>
              {saving ? 'Saving…' : modal === 'create' ? 'Create' : 'Save changes'}
            </button>
          </div>
        </Modal>
      )}

      {/* Assign user */}
      {modal === 'assign' && (
        <Modal title={`Assign user — ${selected?.name}`} onClose={close}>
          {formError && <p style={S.error}>{formError}</p>}
          <label style={S.label}>Employee</label>
          <select style={S.input} value={assignEmpId} onChange={e => setAssignEmpId(e.target.value)}>
            <option value="">Select employee…</option>
            {(employees ?? []).filter(e => e.status === 'ACTIVE').map(e => <option key={e.id} value={e.id}>{e.full_name}</option>)}
          </select>
          <div style={S.footer}>
            <button style={S.ghostBtn} onClick={close}>Cancel</button>
            <button style={S.primaryBtn} onClick={handleAssign} disabled={saving}>{saving ? 'Assigning…' : 'Assign'}</button>
          </div>
        </Modal>
      )}

      {/* Deprecate confirm */}
      {modal === 'deprecate' && (
        <Modal title="Deprecate Tool" onClose={close}>
          <p>Mark <strong>{selected?.name}</strong> as deprecated? All user assignments will be revoked immediately.</p>
          <div style={S.footer}>
            <button style={S.ghostBtn} onClick={close}>Cancel</button>
            <button style={{ ...S.primaryBtn, background: '#dc2626' }} onClick={handleDeprecate} disabled={saving}>{saving ? 'Deprecating…' : 'Deprecate'}</button>
          </div>
        </Modal>
      )}
    </div>
  );
}

function Field({ label, type = 'text', value, onChange }) {
  return <div><label style={S.label}>{label}</label><input style={S.input} type={type} value={value} onChange={e => onChange(e.target.value)} /></div>;
}

const S = {
  page:       { padding: 32 },
  header:     { display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 20 },
  title:      { margin: 0, fontSize: 24, fontWeight: 700 },
  sub:        { margin: '4px 0 0', fontSize: 14, color: '#6b7280' },
  search:     { width: '100%', maxWidth: 380, padding: '8px 12px', borderRadius: 8, border: '1px solid #d1d5db', fontSize: 14, marginBottom: 16, boxSizing: 'border-box' },
  tableWrap:  { overflowX: 'auto', border: '1px solid #e5e7eb', borderRadius: 10 },
  table:      { width: '100%', borderCollapse: 'collapse' },
  thead:      { background: '#f9fafb' },
  th:         { padding: '10px 14px', textAlign: 'left', fontSize: 12, fontWeight: 600, color: '#6b7280', textTransform: 'uppercase', letterSpacing: '.5px' },
  tr:         { borderTop: '1px solid #f3f4f6' },
  td:         { padding: '12px 14px', fontSize: 14, verticalAlign: 'middle' },
  tdActions:  { padding: '10px 14px', display: 'flex', gap: 6 },
  active:     { color: '#166534', background: '#dcfce7', borderRadius: 9999, padding: '2px 10px', fontSize: 12, fontWeight: 600 },
  deprecated: { color: '#6b7280', background: '#f3f4f6', borderRadius: 9999, padding: '2px 10px', fontSize: 12, fontWeight: 600 },
  empty:      { padding: 24, textAlign: 'center', color: '#9ca3af', fontSize: 14 },
  primaryBtn: { padding: '8px 18px', background: '#2563eb', color: '#fff', border: 'none', borderRadius: 8, cursor: 'pointer', fontWeight: 600, fontSize: 14 },
  ghostBtn:   { padding: '8px 18px', background: '#f3f4f6', color: '#374151', border: '1px solid #d1d5db', borderRadius: 8, cursor: 'pointer', fontSize: 14 },
  actionBtn:  { padding: '4px 10px', background: 'none', border: '1px solid #e5e7eb', borderRadius: 6, cursor: 'pointer', fontSize: 13 },
  formGrid:   { display: 'flex', flexDirection: 'column', gap: 12 },
  label:      { display: 'block', fontSize: 13, fontWeight: 500, marginBottom: 4 },
  input:      { padding: '8px 10px', border: '1px solid #d1d5db', borderRadius: 6, fontSize: 14, width: '100%', boxSizing: 'border-box' },
  footer:     { display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 24 },
  error:      { color: '#dc2626', fontSize: 13, margin: '0 0 12px' },
};
