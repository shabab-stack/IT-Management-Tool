import { useState } from 'react';
import { useAsync } from '../../hooks/useAsync.js';
import * as api from '../../api/m365.js';
import { list as listEmployees } from '../../api/employees.js';
import Modal from '../../components/common/Modal.jsx';
import Badge from '../../components/common/Badge.jsx';

const LICENSE_TYPES = ['Microsoft 365 Business Basic', 'Microsoft 365 Business Standard', 'Microsoft 365 Business Premium', 'Microsoft 365 E3', 'Microsoft 365 E5', 'Exchange Online Plan 1', 'Other'];
const TAB_LABELS = ['Licenses', 'Groups & Mailboxes', 'Access Reviews'];

export default function M365Page() {
  const [tab, setTab] = useState(0);
  return (
    <div style={S.page}>
      <h1 style={S.title}>Microsoft 365 / Access Management</h1>
      <div style={S.tabs}>
        {TAB_LABELS.map((l, i) => (
          <button key={l} style={{ ...S.tab, ...(tab === i ? S.tabActive : {}) }} onClick={() => setTab(i)}>{l}</button>
        ))}
      </div>
      {tab === 0 && <LicensesTab />}
      {tab === 1 && <GroupsTab />}
      {tab === 2 && <ReviewsTab />}
    </div>
  );
}

/* ── Licenses ── */
function LicensesTab() {
  const { data: licenses, loading, error, reload } = useAsync(api.listLicenses);
  const { data: employees } = useAsync(listEmployees);
  const [modal, setModal]   = useState(false);
  const [form, setForm]     = useState({ employee_id: '', license_type: '' });
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');

  async function handleAssign() {
    if (!form.employee_id || !form.license_type) { setFormError('All fields required.'); return; }
    setSaving(true); setFormError('');
    try { await api.assignLicense(form); reload(); setModal(false); }
    catch (e) { setFormError(e.message); }
    finally { setSaving(false); }
  }

  async function handleRevoke(id) {
    if (!confirm('Revoke this license?')) return;
    try { await api.revokeLicense(id); reload(); }
    catch (e) { alert(e.message); }
  }

  return (
    <>
      <div style={S.subHeader}>
        <span style={S.count}>{(licenses ?? []).length} active license{licenses?.length !== 1 ? 's' : ''}</span>
        <button style={S.primaryBtn} onClick={() => { setForm({ employee_id: '', license_type: '' }); setFormError(''); setModal(true); }}>+ Assign License</button>
      </div>
      {error && <p style={S.error}>{error}</p>}
      <div style={S.tableWrap}>
        <table style={S.table}>
          <thead><tr style={S.thead}>{['Employee', 'Email', 'License type', 'Assigned', 'Actions'].map(h => <th key={h} style={S.th}>{h}</th>)}</tr></thead>
          <tbody>
            {loading && <tr><td colSpan={5} style={S.empty}>Loading…</td></tr>}
            {!loading && (licenses ?? []).length === 0 && <tr><td colSpan={5} style={S.empty}>No active licenses.</td></tr>}
            {(licenses ?? []).map(l => (
              <tr key={l.id} style={S.tr}>
                <td style={S.td}><strong>{l.full_name}</strong></td>
                <td style={S.td}>{l.email}</td>
                <td style={S.td}>{l.license_type}</td>
                <td style={S.td}>{new Date(l.assigned_at).toLocaleDateString()}</td>
                <td style={S.tdActions}>
                  <button style={{ ...S.actionBtn, color: '#dc2626' }} onClick={() => handleRevoke(l.id)}>Revoke</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {modal && (
        <Modal title="Assign License" onClose={() => setModal(false)}>
          {formError && <p style={S.error}>{formError}</p>}
          <div style={S.formGrid}>
            <div>
              <label style={S.label}>Employee</label>
              <select style={S.input} value={form.employee_id} onChange={e => setForm(f => ({ ...f, employee_id: e.target.value }))}>
                <option value="">Select employee…</option>
                {(employees ?? []).filter(e => e.status === 'ACTIVE').map(e => <option key={e.id} value={e.id}>{e.full_name}</option>)}
              </select>
            </div>
            <div>
              <label style={S.label}>License type</label>
              <select style={S.input} value={form.license_type} onChange={e => setForm(f => ({ ...f, license_type: e.target.value }))}>
                <option value="">Select…</option>
                {LICENSE_TYPES.map(l => <option key={l}>{l}</option>)}
              </select>
            </div>
          </div>
          <div style={S.footer}>
            <button style={S.ghostBtn} onClick={() => setModal(false)}>Cancel</button>
            <button style={S.primaryBtn} onClick={handleAssign} disabled={saving}>{saving ? 'Assigning…' : 'Assign'}</button>
          </div>
        </Modal>
      )}
    </>
  );
}

/* ── Groups & Mailboxes ── */
function GroupsTab() {
  const { data: groups, loading, error, reload } = useAsync(api.listGroups);
  const { data: employees } = useAsync(listEmployees);
  const [modal, setModal]   = useState(null);
  const [selected, setSelected] = useState(null);
  const [form, setForm]     = useState({ name: '', type: 'GROUP' });
  const [addEmpId, setAddEmpId] = useState('');
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');

  async function handleCreate() {
    if (!form.name.trim()) { setFormError('Name required.'); return; }
    setSaving(true); setFormError('');
    try { await api.createGroup(form); reload(); setModal(null); }
    catch (e) { setFormError(e.message); }
    finally { setSaving(false); }
  }

  async function handleAddMember() {
    if (!addEmpId) { setFormError('Select an employee.'); return; }
    setSaving(true); setFormError('');
    try { await api.addMember(selected.id, addEmpId); reload(); setModal(null); }
    catch (e) { setFormError(e.message); }
    finally { setSaving(false); }
  }

  return (
    <>
      <div style={S.subHeader}>
        <span style={S.count}>{(groups ?? []).length} group{groups?.length !== 1 ? 's' : ''}</span>
        <button style={S.primaryBtn} onClick={() => { setForm({ name: '', type: 'GROUP' }); setFormError(''); setModal('create'); }}>+ New Group</button>
      </div>
      {error && <p style={S.error}>{error}</p>}
      <div style={S.tableWrap}>
        <table style={S.table}>
          <thead><tr style={S.thead}>{['Name', 'Type', 'Created', 'Actions'].map(h => <th key={h} style={S.th}>{h}</th>)}</tr></thead>
          <tbody>
            {loading && <tr><td colSpan={4} style={S.empty}>Loading…</td></tr>}
            {!loading && (groups ?? []).length === 0 && <tr><td colSpan={4} style={S.empty}>No groups.</td></tr>}
            {(groups ?? []).map(g => (
              <tr key={g.id} style={S.tr}>
                <td style={S.td}><strong>{g.name}</strong></td>
                <td style={S.td}><Badge value={g.type === 'SHARED_MAILBOX' ? 'READ_ONLY' : 'IT_MANAGER'} /></td>
                <td style={S.td}>{new Date(g.created_at).toLocaleDateString()}</td>
                <td style={S.tdActions}>
                  <button style={S.actionBtn} onClick={() => { setSelected(g); setAddEmpId(''); setFormError(''); setModal('addMember'); }}>Add member</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {modal === 'create' && (
        <Modal title="New Group / Mailbox" onClose={() => setModal(null)}>
          {formError && <p style={S.error}>{formError}</p>}
          <div style={S.formGrid}>
            <div><label style={S.label}>Name</label><input style={S.input} value={form.name} onChange={e => setForm(f => ({ ...f, name: e.target.value }))} /></div>
            <div>
              <label style={S.label}>Type</label>
              <select style={S.input} value={form.type} onChange={e => setForm(f => ({ ...f, type: e.target.value }))}>
                <option value="GROUP">Group</option>
                <option value="SHARED_MAILBOX">Shared Mailbox</option>
              </select>
            </div>
          </div>
          <div style={S.footer}>
            <button style={S.ghostBtn} onClick={() => setModal(null)}>Cancel</button>
            <button style={S.primaryBtn} onClick={handleCreate} disabled={saving}>{saving ? 'Creating…' : 'Create'}</button>
          </div>
        </Modal>
      )}

      {modal === 'addMember' && (
        <Modal title={`Add member — ${selected?.name}`} onClose={() => setModal(null)}>
          {formError && <p style={S.error}>{formError}</p>}
          <label style={S.label}>Employee</label>
          <select style={S.input} value={addEmpId} onChange={e => setAddEmpId(e.target.value)}>
            <option value="">Select…</option>
            {(employees ?? []).filter(e => e.status === 'ACTIVE').map(e => <option key={e.id} value={e.id}>{e.full_name}</option>)}
          </select>
          <div style={S.footer}>
            <button style={S.ghostBtn} onClick={() => setModal(null)}>Cancel</button>
            <button style={S.primaryBtn} onClick={handleAddMember} disabled={saving}>{saving ? 'Adding…' : 'Add'}</button>
          </div>
        </Modal>
      )}
    </>
  );
}

/* ── Access Reviews ── */
function ReviewsTab() {
  const { data: reviews, loading, error, reload } = useAsync(api.listReviews);
  const { data: employees } = useAsync(listEmployees);
  const [modal, setModal]   = useState(null);
  const [selected, setSelected] = useState(null);
  const [form, setForm]     = useState({ employee_id: '', risk_score: '' });
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');

  async function handleCreate() {
    if (!form.employee_id) { setFormError('Select an employee.'); return; }
    setSaving(true); setFormError('');
    try { await api.createReview({ employee_id: form.employee_id, risk_score: form.risk_score || null }); reload(); setModal(null); }
    catch (e) { setFormError(e.message); }
    finally { setSaving(false); }
  }

  async function handleDecision(id, decision) {
    try { await api.submitReview(id, { decision }); reload(); }
    catch (e) { alert(e.message); }
  }

  return (
    <>
      <div style={S.subHeader}>
        <span style={S.count}>{(reviews ?? []).length} review{reviews?.length !== 1 ? 's' : ''}</span>
        <button style={S.primaryBtn} onClick={() => { setForm({ employee_id: '', risk_score: '' }); setFormError(''); setModal('create'); }}>+ New Review</button>
      </div>
      {error && <p style={S.error}>{error}</p>}
      <div style={S.tableWrap}>
        <table style={S.table}>
          <thead><tr style={S.thead}>{['Employee', 'Risk score', 'Decision', 'Reviewed', 'Actions'].map(h => <th key={h} style={S.th}>{h}</th>)}</tr></thead>
          <tbody>
            {loading && <tr><td colSpan={5} style={S.empty}>Loading…</td></tr>}
            {!loading && (reviews ?? []).length === 0 && <tr><td colSpan={5} style={S.empty}>No reviews.</td></tr>}
            {(reviews ?? []).map(r => (
              <tr key={r.id} style={S.tr}>
                <td style={S.td}>{r.employee_id}</td>
                <td style={S.td}>
                  {r.risk_score != null
                    ? <span style={{ color: r.risk_score >= 70 ? '#dc2626' : r.risk_score >= 40 ? '#d97706' : '#166534', fontWeight: 600 }}>{r.risk_score}</span>
                    : '—'}
                </td>
                <td style={S.td}>
                  {r.decision ? <Badge value={r.decision === 'APPROVED' ? 'RESOLVED' : 'CRITICAL'} /> : <span style={{ color: '#9ca3af' }}>Pending</span>}
                </td>
                <td style={S.td}>{r.reviewed_at ? new Date(r.reviewed_at).toLocaleDateString() : '—'}</td>
                <td style={S.tdActions}>
                  {!r.decision && <>
                    <button style={{ ...S.actionBtn, color: '#166534' }} onClick={() => handleDecision(r.id, 'APPROVED')}>Approve</button>
                    <button style={{ ...S.actionBtn, color: '#dc2626' }} onClick={() => handleDecision(r.id, 'FLAGGED')}>Flag</button>
                  </>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {modal === 'create' && (
        <Modal title="New Access Review" onClose={() => setModal(null)}>
          {formError && <p style={S.error}>{formError}</p>}
          <div style={S.formGrid}>
            <div>
              <label style={S.label}>Employee</label>
              <select style={S.input} value={form.employee_id} onChange={e => setForm(f => ({ ...f, employee_id: e.target.value }))}>
                <option value="">Select…</option>
                {(employees ?? []).map(e => <option key={e.id} value={e.id}>{e.full_name}</option>)}
              </select>
            </div>
            <div>
              <label style={S.label}>Risk score (0–100)</label>
              <input style={S.input} type="number" min="0" max="100" value={form.risk_score} onChange={e => setForm(f => ({ ...f, risk_score: e.target.value }))} />
            </div>
          </div>
          <div style={S.footer}>
            <button style={S.ghostBtn} onClick={() => setModal(null)}>Cancel</button>
            <button style={S.primaryBtn} onClick={handleCreate} disabled={saving}>{saving ? 'Creating…' : 'Create'}</button>
          </div>
        </Modal>
      )}
    </>
  );
}

const S = {
  page:       { padding: 32 },
  title:      { margin: '0 0 16px', fontSize: 24, fontWeight: 700 },
  tabs:       { display: 'flex', gap: 0, marginBottom: 24, borderBottom: '2px solid #e5e7eb' },
  tab:        { padding: '8px 20px', background: 'none', border: 'none', cursor: 'pointer', fontSize: 14, color: '#6b7280', borderBottom: '2px solid transparent', marginBottom: -2 },
  tabActive:  { color: '#2563eb', borderBottomColor: '#2563eb', fontWeight: 600 },
  subHeader:  { display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 },
  count:      { fontSize: 13, color: '#9ca3af' },
  tableWrap:  { overflowX: 'auto', border: '1px solid #e5e7eb', borderRadius: 10 },
  table:      { width: '100%', borderCollapse: 'collapse' },
  thead:      { background: '#f9fafb' },
  th:         { padding: '10px 14px', textAlign: 'left', fontSize: 12, fontWeight: 600, color: '#6b7280', textTransform: 'uppercase', letterSpacing: '.5px' },
  tr:         { borderTop: '1px solid #f3f4f6' },
  td:         { padding: '12px 14px', fontSize: 14, verticalAlign: 'middle' },
  tdActions:  { padding: '10px 14px', display: 'flex', gap: 6 },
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
