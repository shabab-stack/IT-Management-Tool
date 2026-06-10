import { useState } from 'react';
import { useAsync } from '../../hooks/useAsync.js';
import * as api from '../../api/m365.js';
import { list as listEmployees } from '../../api/employees.js';
import Modal from '../../components/common/Modal.jsx';
import Badge from '../../components/common/Badge.jsx';
import ActionMenu from '../../components/common/ActionMenu.jsx';

const LICENSE_TYPES = [
  'Microsoft 365 Business Basic',
  'Microsoft 365 Business Standard',
  'Microsoft 365 Business Premium',
  'Microsoft 365 E3',
  'Microsoft 365 E5',
  'Exchange Online Plan 1',
  'Other',
];

export default function M365Page() {
  const [tab, setTab] = useState(0);
  return (
    <div>
      <div className="tabs">
        {['Licenses', 'Groups & Mailboxes', 'Access Reviews'].map((l, i) => (
          <button key={l} className={`tab${tab === i ? ' active' : ''}`} onClick={() => setTab(i)}>{l}</button>
        ))}
      </div>
      {tab === 0 && <LicensesTab />}
      {tab === 1 && <GroupsTab />}
      {tab === 2 && <ReviewsTab />}
    </div>
  );
}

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
    <div className="section">
      <div className="section-header">
        <i className="ti ti-mail-cog" style={{ color: 'var(--primary)', fontSize: 16 }} />
        <div className="section-title">Active Licenses</div>
        <div className="section-sub">{(licenses ?? []).length} assignments</div>
        <div className="section-actions">
          <button className="btn btn-primary" onClick={() => { setForm({ employee_id: '', license_type: '' }); setFormError(''); setModal(true); }}>
            <i className="ti ti-plus" /> Assign License
          </button>
        </div>
      </div>
      {error && <div className="field-error" style={{ margin: '12px 18px' }}>{error}</div>}
      <table>
        <thead><tr>{['Employee', 'Email', 'License Type', 'Assigned'].map(h => <th key={h}>{h}</th>)}<th className="th-actions"></th></tr></thead>
        <tbody>
          {loading && <tr><td colSpan={5} className="empty-row">Loading…</td></tr>}
          {!loading && (licenses ?? []).length === 0 && <tr><td colSpan={5} className="empty-row">No active licenses.</td></tr>}
          {(licenses ?? []).map(l => (
            <tr key={l.id}>
              <td><span className="av-name">{l.full_name}</span></td>
              <td style={{ fontFamily: "'IBM Plex Mono',monospace", fontSize: 11, color: 'var(--text2)' }}>{l.email}</td>
              <td><span className="chip">{l.license_type}</span></td>
              <td style={{ fontFamily: "'IBM Plex Mono',monospace", fontSize: 11 }}>{new Date(l.assigned_at).toLocaleDateString()}</td>
              <td className="td-actions">
                <ActionMenu items={[
                  { label: 'Revoke', icon: 'ti-user-minus', onClick: () => handleRevoke(l.id), danger: true },
                ]} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {modal && (
        <Modal title="Assign License" onClose={() => setModal(false)}>
          <div className="modal-body">
            {formError && <div className="field-error" style={{ marginBottom: 14 }}>{formError}</div>}
            <div className="form-group">
              <label>Employee</label>
              <select value={form.employee_id} onChange={e => setForm(f => ({ ...f, employee_id: e.target.value }))}>
                <option value="">Select employee…</option>
                {(employees ?? []).filter(e => e.status === 'ACTIVE').map(e => <option key={e.id} value={e.id}>{e.full_name}</option>)}
              </select>
            </div>
            <div className="form-group">
              <label>License Type</label>
              <select value={form.license_type} onChange={e => setForm(f => ({ ...f, license_type: e.target.value }))}>
                <option value="">Select…</option>
                {LICENSE_TYPES.map(l => <option key={l}>{l}</option>)}
              </select>
            </div>
          </div>
          <div className="modal-footer">
            <button className="btn btn-ghost" onClick={() => setModal(false)}>Cancel</button>
            <button className="btn btn-primary" onClick={handleAssign} disabled={saving}>{saving ? 'Assigning…' : 'Assign'}</button>
          </div>
        </Modal>
      )}
    </div>
  );
}

function GroupsTab() {
  const { data: groups, loading, error, reload } = useAsync(api.listGroups);
  const { data: employees } = useAsync(listEmployees);
  const [modal, setModal]       = useState(null);
  const [selected, setSelected] = useState(null);
  const [form, setForm]         = useState({ name: '', type: 'GROUP' });
  const [addEmpId, setAddEmpId] = useState('');
  const [saving, setSaving]     = useState(false);
  const [formError, setFormError] = useState('');
  const [members, setMembers]   = useState(null);   // member list for the open group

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

  async function openMembers(g) {
    setSelected(g); setMembers(null); setAddEmpId(''); setFormError(''); setModal('members');
    try { setMembers(await api.listMembers(g.id)); }
    catch (e) { setFormError(e.message); setMembers([]); }
  }

  async function refreshMembers() {
    try { setMembers(await api.listMembers(selected.id)); reload(); }
    catch (e) { setFormError(e.message); }
  }

  async function handleRemoveMember(empId) {
    try { await api.removeMember(selected.id, empId); refreshMembers(); }
    catch (e) { alert(e.message); }
  }

  async function handleAddInline() {
    if (!addEmpId) return;
    try { await api.addMember(selected.id, addEmpId); setAddEmpId(''); refreshMembers(); }
    catch (e) { alert(e.message); }
  }

  return (
    <div className="section">
      <div className="section-header">
        <i className="ti ti-users-group" style={{ color: 'var(--primary)', fontSize: 16 }} />
        <div className="section-title">Groups & Mailboxes</div>
        <div className="section-sub">{(groups ?? []).length} groups</div>
        <div className="section-actions">
          <button className="btn btn-primary" onClick={() => { setForm({ name: '', type: 'GROUP' }); setFormError(''); setModal('create'); }}>
            <i className="ti ti-plus" /> New Group
          </button>
        </div>
      </div>
      {error && <div className="field-error" style={{ margin: '12px 18px' }}>{error}</div>}
      <table>
        <thead><tr>{['Name', 'Type', 'Members', 'Created'].map(h => <th key={h}>{h}</th>)}<th className="th-actions"></th></tr></thead>
        <tbody>
          {loading && <tr><td colSpan={5} className="empty-row">Loading…</td></tr>}
          {!loading && (groups ?? []).length === 0 && <tr><td colSpan={5} className="empty-row">No groups.</td></tr>}
          {(groups ?? []).map(g => (
            <tr key={g.id} onClick={() => openMembers(g)} style={{ cursor: 'pointer' }}>
              <td><span className="av-name">{g.name}</span></td>
              <td><span className={`badge ${g.type === 'SHARED_MAILBOX' ? 'badge-purple' : 'badge-blue'}`}>{g.type.replace('_', ' ')}</span></td>
              <td>
                <span className="chip" style={{ fontSize: 11 }}>
                  <i className="ti ti-users" style={{ fontSize: 12, marginRight: 4 }} />
                  {Number(g.member_count ?? 0)}
                </span>
              </td>
              <td style={{ fontFamily: "'IBM Plex Mono',monospace", fontSize: 11, color: 'var(--text2)' }}>{new Date(g.created_at).toLocaleDateString()}</td>
              <td className="td-actions" onClick={e => e.stopPropagation()}>
                <ActionMenu items={[
                  { label: 'View Members', icon: 'ti-users', onClick: () => openMembers(g) },
                  { label: 'Add Member', icon: 'ti-user-plus', onClick: () => { setSelected(g); setAddEmpId(''); setFormError(''); setModal('addMember'); } },
                ]} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>

      {modal === 'create' && (
        <Modal title="New Group / Mailbox" onClose={() => setModal(null)}>
          <div className="modal-body">
            {formError && <div className="field-error" style={{ marginBottom: 14 }}>{formError}</div>}
            <div className="form-group"><label>Name</label><input value={form.name} onChange={e => setForm(f => ({ ...f, name: e.target.value }))} /></div>
            <div className="form-group">
              <label>Type</label>
              <select value={form.type} onChange={e => setForm(f => ({ ...f, type: e.target.value }))}>
                <option value="GROUP">Group</option>
                <option value="SHARED_MAILBOX">Shared Mailbox</option>
              </select>
            </div>
          </div>
          <div className="modal-footer">
            <button className="btn btn-ghost" onClick={() => setModal(null)}>Cancel</button>
            <button className="btn btn-primary" onClick={handleCreate} disabled={saving}>{saving ? 'Creating…' : 'Create'}</button>
          </div>
        </Modal>
      )}

      {modal === 'addMember' && (
        <Modal title={`Add Member — ${selected?.name}`} onClose={() => setModal(null)}>
          <div className="modal-body">
            {formError && <div className="field-error" style={{ marginBottom: 14 }}>{formError}</div>}
            <div className="form-group">
              <label>Employee</label>
              <select value={addEmpId} onChange={e => setAddEmpId(e.target.value)}>
                <option value="">Select…</option>
                {(employees ?? []).filter(e => e.status === 'ACTIVE').map(e => <option key={e.id} value={e.id}>{e.full_name}</option>)}
              </select>
            </div>
          </div>
          <div className="modal-footer">
            <button className="btn btn-ghost" onClick={() => setModal(null)}>Cancel</button>
            <button className="btn btn-primary" onClick={handleAddMember} disabled={saving}>{saving ? 'Adding…' : 'Add Member'}</button>
          </div>
        </Modal>
      )}

      {modal === 'members' && (
        <Modal title={`Members — ${selected?.name}`} onClose={() => setModal(null)}>
          <div className="modal-body">
            {formError && <div className="field-error" style={{ marginBottom: 14 }}>{formError}</div>}

            {members === null ? (
              <p style={{ color: 'var(--text2)', fontSize: 12 }}>Loading members…</p>
            ) : members.length === 0 ? (
              <div style={{ textAlign: 'center', padding: '20px 0', color: 'var(--text2)', fontSize: 13 }}>
                <i className="ti ti-users" style={{ fontSize: 26, display: 'block', marginBottom: 8, opacity: 0.5 }} />
                No members in this {selected?.type === 'SHARED_MAILBOX' ? 'mailbox' : 'group'} yet.
              </div>
            ) : (
              <div style={{ marginBottom: 16 }}>
                {members.map(m => (
                  <div key={m.id} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '9px 0', borderBottom: '1px solid var(--border)' }}>
                    <div className="av" style={{ width: 28, height: 28, fontSize: 10 }}>{(m.full_name?.[0] ?? '?').toUpperCase()}</div>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--text1)' }}>{m.full_name}</div>
                      <div style={{ fontSize: 11, color: 'var(--text2)' }}>{m.email}{m.department ? ` · ${m.department}` : ''}</div>
                    </div>
                    <button className="btn btn-ghost" style={{ fontSize: 11 }} onClick={() => handleRemoveMember(m.id)}>
                      <i className="ti ti-user-minus" /> Remove
                    </button>
                  </div>
                ))}
              </div>
            )}

            <div className="form-group" style={{ marginTop: 4 }}>
              <label>Add a member</label>
              <div style={{ display: 'flex', gap: 8 }}>
                <select value={addEmpId} onChange={e => setAddEmpId(e.target.value)} style={{ flex: 1 }}>
                  <option value="">Select employee…</option>
                  {(employees ?? [])
                    .filter(e => e.status === 'ACTIVE' && !(members ?? []).some(m => m.id === e.id))
                    .map(e => <option key={e.id} value={e.id}>{e.full_name}</option>)}
                </select>
                <button className="btn btn-primary" onClick={handleAddInline} disabled={!addEmpId}>
                  <i className="ti ti-user-plus" /> Add
                </button>
              </div>
            </div>
          </div>
          <div className="modal-footer">
            <button className="btn btn-ghost" onClick={() => setModal(null)}>Close</button>
          </div>
        </Modal>
      )}
    </div>
  );
}

function ReviewsTab() {
  const { data: reviews, loading, error, reload } = useAsync(api.listReviews);
  const { data: employees } = useAsync(listEmployees);
  const [modal, setModal]       = useState(null);
  const [form, setForm]         = useState({ employee_id: '', risk_score: '' });
  const [saving, setSaving]     = useState(false);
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
    <div className="section">
      <div className="section-header">
        <i className="ti ti-shield-check" style={{ color: 'var(--primary)', fontSize: 16 }} />
        <div className="section-title">Access Reviews</div>
        <div className="section-sub">{(reviews ?? []).length} reviews</div>
        <div className="section-actions">
          <button className="btn btn-primary" onClick={() => { setForm({ employee_id: '', risk_score: '' }); setFormError(''); setModal('create'); }}>
            <i className="ti ti-plus" /> New Review
          </button>
        </div>
      </div>
      {error && <div className="field-error" style={{ margin: '12px 18px' }}>{error}</div>}
      <table>
        <thead><tr>{['Employee', 'Risk Score', 'Decision', 'Reviewed'].map(h => <th key={h}>{h}</th>)}<th className="th-actions"></th></tr></thead>
        <tbody>
          {loading && <tr><td colSpan={5} className="empty-row">Loading…</td></tr>}
          {!loading && (reviews ?? []).length === 0 && <tr><td colSpan={5} className="empty-row">No reviews yet.</td></tr>}
          {(reviews ?? []).map(r => (
            <tr key={r.id}>
              <td style={{ fontFamily: "'IBM Plex Mono',monospace", fontSize: 11, color: 'var(--text2)' }}>{r.employee_id.slice(0, 8)}…</td>
              <td>
                {r.risk_score != null
                  ? <span style={{ fontWeight: 700, color: r.risk_score >= 70 ? '#991b1b' : r.risk_score >= 40 ? '#92400e' : 'var(--primary-3)', fontFamily: "'IBM Plex Mono',monospace" }}>{r.risk_score}</span>
                  : '—'}
              </td>
              <td>
                {r.decision
                  ? <Badge value={r.decision} />
                  : <span style={{ color: 'var(--text2)', fontSize: 12 }}>Pending</span>}
              </td>
              <td style={{ fontFamily: "'IBM Plex Mono',monospace", fontSize: 11, color: 'var(--text2)' }}>{r.reviewed_at ? new Date(r.reviewed_at).toLocaleDateString() : '—'}</td>
              <td className="td-actions">
                <ActionMenu items={[
                  { label: 'Approve', icon: 'ti-check',  onClick: () => handleDecision(r.id, 'APPROVED'), disabled: !!r.decision },
                  { label: 'Flag',    icon: 'ti-flag',   onClick: () => handleDecision(r.id, 'FLAGGED'),  disabled: !!r.decision, danger: true },
                ]} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>

      {modal === 'create' && (
        <Modal title="New Access Review" onClose={() => setModal(null)}>
          <div className="modal-body">
            {formError && <div className="field-error" style={{ marginBottom: 14 }}>{formError}</div>}
            <div className="form-group">
              <label>Employee</label>
              <select value={form.employee_id} onChange={e => setForm(f => ({ ...f, employee_id: e.target.value }))}>
                <option value="">Select…</option>
                {(employees ?? []).map(e => <option key={e.id} value={e.id}>{e.full_name}</option>)}
              </select>
            </div>
            <div className="form-group">
              <label>Risk Score (0–100)</label>
              <input type="number" min="0" max="100" value={form.risk_score} onChange={e => setForm(f => ({ ...f, risk_score: e.target.value }))} />
            </div>
          </div>
          <div className="modal-footer">
            <button className="btn btn-ghost" onClick={() => setModal(null)}>Cancel</button>
            <button className="btn btn-primary" onClick={handleCreate} disabled={saving}>{saving ? 'Creating…' : 'Create Review'}</button>
          </div>
        </Modal>
      )}
    </div>
  );
}
