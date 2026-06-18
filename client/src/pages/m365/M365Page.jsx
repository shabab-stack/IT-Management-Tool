import { useState, useMemo } from 'react';
import { useAsync } from '../../hooks/useAsync.js';
import * as api from '../../api/m365.js';
import { list as listEmployees } from '../../api/employees.js';
import { listITStaff } from '../../api/auth.js';
import Modal from '../../components/common/Modal.jsx';
import Badge from '../../components/common/Badge.jsx';
import ActionMenu from '../../components/common/ActionMenu.jsx';
import { useConfirm } from '../../components/common/ConfirmProvider.jsx';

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
        {['Email Access', 'Groups & Mailboxes', 'Access Reviews'].map((l, i) => (
          <button key={l} className={`tab${tab === i ? ' active' : ''}`} onClick={() => setTab(i)}>{l}</button>
        ))}
      </div>
      {tab === 0 && <EmailAccessTab onGoToReviews={() => setTab(2)} />}
      {tab === 1 && <GroupsTab />}
      {tab === 2 && <ReviewsTab />}
    </div>
  );
}

/* MS365 security standard — informational checklist shown alongside the access map */
const SECURITY_STANDARD = [
  { title: 'MFA enforced',         desc: 'All users must use phishing-resistant MFA or an authenticator app.' },
  { title: 'Role-based access',    desc: 'Access granted by department and job role, not by ad-hoc requests.' },
  { title: 'Quarterly access review', desc: 'Manager and IT approval required for privileged or shared mailbox access.' },
  { title: 'Audit trail retained', desc: 'Every grant, revoke and delegation change is logged with approver and reason.' },
  { title: 'Offboarding lock',     desc: 'Disable sign-in, revoke sessions, convert mailbox and remove delegates.' },
  { title: 'Conditional access',   desc: 'Block risky logins and require compliant devices for company data.' },
];

// Loads + composes everything the Email Access map needs in one shot.
async function loadEmailAccess() {
  const [employees, licenses, groups, reviews, staff] = await Promise.all([
    listEmployees(), api.listLicenses(), api.listGroups(), api.listReviews(), listITStaff(),
  ]);
  const sharedBoxes = (groups ?? []).filter(g => g.type === 'SHARED_MAILBOX');
  const memberLists = await Promise.all(sharedBoxes.map(g => api.listMembers(g.id)));

  const mailboxesByEmp = {};   // employeeId -> [mailbox name]
  sharedBoxes.forEach((g, i) => {
    (memberLists[i] ?? []).forEach(m => { (mailboxesByEmp[m.id] ??= []).push(g.name); });
  });
  const licenseByEmp = {};     // employeeId -> { id, license_type }
  (licenses ?? []).forEach(l => { licenseByEmp[l.employee_id] = { id: l.id, license_type: l.license_type }; });

  return { employees: employees ?? [], licenses: licenses ?? [], reviews: reviews ?? [], staff: staff ?? [], sharedBoxes, mailboxesByEmp, licenseByEmp };
}

function EmailAccessTab({ onGoToReviews }) {
  const confirm = useConfirm();
  const { data, loading, error, reload } = useAsync(loadEmailAccess);
  const [modal, setModal]   = useState(false);
  const [form, setForm]     = useState({ employee_id: '', license_type: '' });
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');

  const [search, setSearch]       = useState('');
  const [licenseFilter, setLic]   = useState('ALL');
  const [deptFilter, setDept]     = useState('ALL');

  const { employees = [], reviews = [], staff = [], sharedBoxes = [], mailboxesByEmp = {}, licenseByEmp = {} } = data ?? {};

  const kpis = useMemo(() => ({
    mailboxes:   Object.keys(licenseByEmp).length,
    shared:      sharedBoxes.length,
    adminRoles:  staff.filter(s => s.role === 'IT_ADMIN' || s.role === 'IT_MANAGER').length,
    risk:        reviews.filter(r => r.decision === 'FLAGGED').length,
  }), [licenseByEmp, sharedBoxes, staff, reviews]);

  const licenseTypes = useMemo(() => [...new Set(Object.values(licenseByEmp).map(l => l.license_type))].sort(), [licenseByEmp]);
  const departments  = useMemo(() => [...new Set(employees.map(e => e.department).filter(Boolean))].sort(), [employees]);

  const rows = useMemo(() => employees.filter(e => {
    const lic = licenseByEmp[e.id]?.license_type ?? null;
    const q = search.toLowerCase();
    const matchQ = !q || `${e.full_name} ${e.email}`.toLowerCase().includes(q);
    const matchL = licenseFilter === 'ALL' || (licenseFilter === '__NONE__' ? !lic : lic === licenseFilter);
    const matchD = deptFilter === 'ALL' || e.department === deptFilter;
    return matchQ && matchL && matchD;
  }), [employees, licenseByEmp, search, licenseFilter, deptFilter]);

  function openAssign(employeeId = '') { setForm({ employee_id: employeeId, license_type: '' }); setFormError(''); setModal(true); }

  async function handleAssign() {
    if (!form.employee_id || !form.license_type) { setFormError('All fields required.'); return; }
    setSaving(true); setFormError('');
    try { await api.assignLicense(form); reload(); setModal(false); }
    catch (e) { setFormError(e.message); }
    finally { setSaving(false); }
  }

  async function handleRevoke(licenseId) {
    const ok = await confirm({ title: 'Revoke license', message: 'Revoke this Microsoft 365 license?', confirmLabel: 'Revoke', danger: true });
    if (!ok) return;
    try { await api.revokeLicense(licenseId); reload(); }
    catch (e) { alert(e.message); }
  }

  const KPI = ({ label, value, sub, warn }) => (
    <div className="stat-card">
      <div className="stat-label" style={warn ? { color: '#92400e' } : {}}>{label}</div>
      <div className="stat-value" style={warn ? { color: '#92400e' } : {}}>{value}</div>
      <div style={{ fontSize: 11, color: 'var(--text2)', marginTop: 2 }}>{sub}</div>
    </div>
  );

  return (
    <div>
      {/* KPI cards (real data) */}
      <div className="stats-row">
        <KPI label="Mailboxes"        value={kpis.mailboxes} sub="Licensed in Microsoft 365" />
        <KPI label="Shared Mailboxes" value={kpis.shared}
             sub={sharedBoxes.length
               ? sharedBoxes.slice(0, 3).map(b => b.name).join(', ') + (sharedBoxes.length > 3 ? ` +${sharedBoxes.length - 3} more` : '')
               : 'None configured yet'} />
        <KPI label="Admin Roles"      value={kpis.adminRoles} sub="Admins & IT managers" />
        <KPI label="Risk Findings"    value={kpis.risk}       sub="Flagged access reviews" warn={kpis.risk > 0} />
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0,1.7fr) minmax(0,1fr)', gap: 16, alignItems: 'start' }} className="m365-access-grid">
        {/* Employee Email Access Map */}
        <div className="section">
          <div className="section-header" style={{ flexWrap: 'wrap', rowGap: 8 }}>
            <i className="ti ti-mail-cog" style={{ color: 'var(--primary)', fontSize: 16 }} />
            <div className="section-title">Employee Email Access Map</div>
            <div className="section-sub">{rows.length} of {employees.length}</div>
            <div className="section-actions">
              <button className="btn btn-ghost" onClick={onGoToReviews}><i className="ti ti-shield-search" /> Run Audit</button>
              <button className="btn btn-primary" onClick={() => openAssign()}><i className="ti ti-plus" /> Assign License</button>
            </div>
          </div>

          {/* Filters */}
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, padding: '12px 18px', borderBottom: '1px solid var(--border)' }}>
            <div className="search-box" style={{ flex: '1 1 200px' }}>
              <i className="ti ti-search" style={{ color: 'var(--text2)', fontSize: 14 }} />
              <input placeholder="Search name or email…" value={search} onChange={e => setSearch(e.target.value)} />
            </div>
            <select value={licenseFilter} onChange={e => setLic(e.target.value)} style={{ width: 'auto', padding: '8px 12px', fontSize: 12, minHeight: 34 }}>
              <option value="ALL">All licenses</option>
              {licenseTypes.map(l => <option key={l} value={l}>{l}</option>)}
              <option value="__NONE__">No license</option>
            </select>
            <select value={deptFilter} onChange={e => setDept(e.target.value)} style={{ width: 'auto', padding: '8px 12px', fontSize: 12, minHeight: 34 }}>
              <option value="ALL">All departments</option>
              {departments.map(d => <option key={d} value={d}>{d}</option>)}
            </select>
          </div>

          {error && <div className="field-error" style={{ margin: '12px 18px' }}>{error}</div>}
          <div style={{ overflowX: 'auto' }}>
          <table>
            <thead><tr>{['Employee', 'Primary Email', 'License', 'Shared Mailboxes'].map(h => <th key={h}>{h}</th>)}<th className="th-actions"></th></tr></thead>
            <tbody>
              {loading && <tr><td colSpan={5} className="empty-row">Loading…</td></tr>}
              {!loading && rows.length === 0 && <tr><td colSpan={5} className="empty-row">No employees match these filters.</td></tr>}
              {rows.map(e => {
                const lic = licenseByEmp[e.id];
                const boxes = mailboxesByEmp[e.id] ?? [];
                return (
                  <tr key={e.id}>
                    <td>
                      <div className="person-cell" style={{ gap: 9 }}>
                        <div className="av" style={{ width: 28, height: 28, fontSize: 11 }}>{(e.full_name?.[0] ?? '?').toUpperCase()}</div>
                        <div>
                          <div className="av-name">{e.full_name}</div>
                          {e.department && <div className="av-sub">{e.department}</div>}
                        </div>
                      </div>
                    </td>
                    <td style={{ fontFamily: "'IBM Plex Mono',monospace", fontSize: 11, color: 'var(--text2)' }}>{e.email}</td>
                    <td>{lic ? <span className="chip">{lic.license_type}</span> : <span style={{ color: 'var(--text2)' }}>—</span>}</td>
                    <td>
                      {boxes.length
                        ? <span style={{ display: 'inline-flex', flexWrap: 'wrap', gap: 4 }}>{boxes.map(b => <span key={b} className="chip" style={{ background: 'var(--primary-soft)', color: 'var(--primary)' }}>{b}</span>)}</span>
                        : <span style={{ color: 'var(--text2)' }}>—</span>}
                    </td>
                    <td className="td-actions">
                      <ActionMenu items={lic
                        ? [{ label: 'Revoke license', icon: 'ti-user-minus', onClick: () => handleRevoke(lic.id), danger: true }]
                        : [{ label: 'Assign license', icon: 'ti-user-plus', onClick: () => openAssign(e.id) }]} />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          </div>
        </div>

        {/* MS365 Security Standard */}
        <div className="section">
          <div className="section-header">
            <i className="ti ti-shield-check" style={{ color: 'var(--primary)', fontSize: 16 }} />
            <div className="section-title">MS365 Security Standard</div>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, padding: 16 }} className="m365-standard-grid">
            {SECURITY_STANDARD.map(s => (
              <div key={s.title} style={{ display: 'flex', gap: 10, background: 'var(--bg3)', border: '1px solid var(--border)', borderRadius: 10, padding: 14 }}>
                <i className="ti ti-circle-check-filled" style={{ color: 'var(--primary)', fontSize: 18, flexShrink: 0 }} />
                <div>
                  <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--text1)', marginBottom: 3 }}>{s.title}</div>
                  <div style={{ fontSize: 11, color: 'var(--text2)', lineHeight: 1.5 }}>{s.desc}</div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {modal && (
        <Modal title="Assign License" onClose={() => setModal(false)}>
          <div className="modal-body">
            {formError && <div className="field-error" style={{ marginBottom: 14 }}>{formError}</div>}
            <div className="form-group">
              <label>Employee</label>
              <select value={form.employee_id} onChange={e => setForm(f => ({ ...f, employee_id: e.target.value }))}>
                <option value="">Select employee…</option>
                {employees.filter(e => e.status === 'ACTIVE').map(e => <option key={e.id} value={e.id}>{e.full_name}</option>)}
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

// Compact access snapshot: licenses · groups · shared mailboxes.
function AccessCounts({ r }) {
  return (
    <span style={{ display: 'inline-flex', gap: 12, fontSize: 11, color: 'var(--text2)' }}>
      <span title="M365 licenses"><i className="ti ti-certificate" style={{ fontSize: 12 }} /> {r.license_count ?? 0}</span>
      <span title="Security groups"><i className="ti ti-users" style={{ fontSize: 12 }} /> {r.group_count ?? 0}</span>
      <span title="Shared mailboxes" style={{ color: (r.mailbox_count ?? 0) > 0 ? '#92400e' : 'var(--text2)' }}><i className="ti ti-mail" style={{ fontSize: 12 }} /> {r.mailbox_count ?? 0}</span>
    </span>
  );
}

function ReviewsTab() {
  const { data: reviews, loading, error, reload } = useAsync(api.listReviews);
  const { data: employees } = useAsync(listEmployees);
  const [modal, setModal]       = useState(null);
  const [form, setForm]         = useState({ employee_id: '', risk_score: '' });
  const [summary, setSummary]   = useState(null);   // selected employee's access snapshot
  const [saving, setSaving]     = useState(false);
  const [formError, setFormError] = useState('');

  // When an employee is picked, pull their access snapshot and pre-fill the suggested score.
  async function pickEmployee(employee_id) {
    setForm({ employee_id, risk_score: '' });
    setSummary(null);
    if (!employee_id) return;
    try {
      const s = await api.accessSummary(employee_id);
      setSummary(s);
      setForm(f => ({ ...f, risk_score: String(s.suggested_risk_score) }));
    } catch { /* ignore — score stays manual */ }
  }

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
        <div className="section-sub">{(reviews ?? []).length} reviews · certify who has access to what</div>
        <div className="section-actions">
          <button className="btn btn-primary" onClick={() => { setForm({ employee_id: '', risk_score: '' }); setSummary(null); setFormError(''); setModal('create'); }}>
            <i className="ti ti-plus" /> New Review
          </button>
        </div>
      </div>
      {error && <div className="field-error" style={{ margin: '12px 18px' }}>{error}</div>}
      <table>
        <thead><tr>{['Employee', 'Access', 'Risk Score', 'Decision', 'Reviewed'].map(h => <th key={h}>{h}</th>)}<th className="th-actions"></th></tr></thead>
        <tbody>
          {loading && <tr><td colSpan={6} className="empty-row">Loading…</td></tr>}
          {!loading && (reviews ?? []).length === 0 && <tr><td colSpan={6} className="empty-row">No reviews yet.</td></tr>}
          {(reviews ?? []).map(r => (
            <tr key={r.id}>
              <td>
                <div style={{ fontWeight: 600, fontSize: 13 }}>{r.employee_name ?? '—'}</div>
                {r.employee_department && <div style={{ fontSize: 11, color: 'var(--text2)' }}>{r.employee_department}</div>}
              </td>
              <td><AccessCounts r={r} /></td>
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
              <td style={{ fontSize: 11, color: 'var(--text2)' }}>
                {r.reviewed_at
                  ? <>{new Date(r.reviewed_at).toLocaleDateString()}{r.reviewer_name && <div>by {r.reviewer_name}</div>}</>
                  : '—'}
              </td>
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
            <p style={{ fontSize: 12, color: 'var(--text2)', marginBottom: 14, lineHeight: 1.5 }}>
              Certify an employee’s M365 access. Pick the person to see what they can access and a suggested risk score, then Approve or Flag the review.
            </p>
            <div className="form-group">
              <label>Employee</label>
              <select value={form.employee_id} onChange={e => pickEmployee(e.target.value)}>
                <option value="">Select…</option>
                {(employees ?? []).map(e => <option key={e.id} value={e.id}>{e.full_name}</option>)}
              </select>
            </div>
            {summary && (
              <div style={{ background: 'var(--bg3)', borderRadius: 8, padding: '12px 14px', marginBottom: 14, fontSize: 12, color: 'var(--text1)' }}>
                <div style={{ marginBottom: 6, fontWeight: 600 }}>Current access</div>
                <div style={{ display: 'flex', gap: 16, color: 'var(--text2)' }}>
                  <span><i className="ti ti-certificate" /> {summary.license_count} licenses</span>
                  <span><i className="ti ti-users" /> {summary.group_count} groups</span>
                  <span style={{ color: summary.mailbox_count > 0 ? '#92400e' : 'var(--text2)' }}><i className="ti ti-mail" /> {summary.mailbox_count} shared mailboxes</span>
                </div>
                <div style={{ marginTop: 8, fontSize: 11 }}>Suggested risk score: <strong>{summary.suggested_risk_score}</strong> (you can adjust below)</div>
              </div>
            )}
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
