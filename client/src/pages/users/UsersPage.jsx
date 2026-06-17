import { useState } from 'react';
import { useAsync } from '../../hooks/useAsync.js';
import * as api from '../../api/users.js';
import * as employeesApi from '../../api/employees.js';
import { useAuth } from '../../store/authStore.jsx';
import Modal from '../../components/common/Modal.jsx';
import Badge from '../../components/common/Badge.jsx';
import ActionMenu from '../../components/common/ActionMenu.jsx';
import { useConfirm } from '../../components/common/ConfirmProvider.jsx';

const ROLES = ['IT_ADMIN', 'IT_MANAGER', 'AUDITOR', 'READ_ONLY'];

// "IT Staff Users" are the IT-related logins only. READ_ONLY (invited employees)
// and AUDITOR belong elsewhere — they are not listed or created from this page.
const IT_STAFF_ROLES = ['IT_ADMIN', 'IT_MANAGER'];

const ROLE_DESC = {
  IT_ADMIN:   'Full access — user management, all modules, audit logs',
  IT_MANAGER: 'All operational actions — CRUD, assignments, lifecycle, reviews',
  AUDITOR:    'Read everything + audit logs — no mutations',
  READ_ONLY:  'View dashboards and lists — can raise tickets',
};

const NEW_STAFF = { employee_id: '', role: 'IT_MANAGER' };

export default function UsersPage() {
  const { user: currentUser } = useAuth();
  const confirm = useConfirm();
  const { data: allUsers, loading, error, reload } = useAsync(api.list);
  const { data: allEmployees } = useAsync(employeesApi.list);
  // Only IT-related logins belong on this page (see IT_STAFF_ROLES).
  const users = (allUsers ?? []).filter(u => IT_STAFF_ROLES.includes(u.role));

  // IT staff are employees at baseline: to add one we promote an existing employee
  // rather than retyping their details. Exclude only employees who are *already* IT
  // staff (i.e. already on this page). A plain READ_ONLY login is still eligible — that
  // covers re-promoting someone who was reverted to read-only, and promoting an invited
  // employee in place (the API updates an active login's role rather than re-inviting).
  const staffEmails = new Set(
    (allUsers ?? []).filter(u => IT_STAFF_ROLES.includes(u.role)).map(u => u.email?.toLowerCase())
  );
  const eligibleEmployees = (allEmployees ?? []).filter(e => e.email && !staffEmails.has(e.email.toLowerCase()));

  const [modal, setModal]         = useState(null);
  const [selected, setSelected]   = useState(null);
  const [form, setForm]           = useState({ full_name: '', email: '', password: '', role: 'IT_MANAGER' });
  const [staff, setStaff]         = useState(NEW_STAFF);
  const [showPass, setShowPass]   = useState(false);
  const [saving, setSaving]       = useState(false);
  const [formError, setFormError] = useState('');

  function openCreate() { setStaff(NEW_STAFF); setFormError(''); setModal('create'); }

  function openEdit(u) {
    setSelected(u);
    setForm({ full_name: u.full_name, email: u.email, password: '', role: u.role });
    setShowPass(false); setFormError(''); setModal('edit');
  }

  function openDeactivate(u) { setSelected(u); setFormError(''); setModal('deactivate'); }
  function close() { setModal(null); setSelected(null); }

  // Edit an existing login (name / role / optional new password).
  async function handleSave() {
    if (!form.full_name.trim()) { setFormError('Full name is required.'); return; }

    setSaving(true); setFormError('');
    try {
      const payload = { full_name: form.full_name, role: form.role };
      if (form.password) payload.password = form.password;
      await api.update(selected.id, payload);
      reload(); close();
    } catch (e) { setFormError(e.message); }
    finally { setSaving(false); }
  }

  // Promote a chosen employee to IT staff. Confirms first, then sends a setup invite.
  async function handlePromote() {
    if (!staff.employee_id) { setFormError('Please choose an employee.'); return; }
    const emp = eligibleEmployees.find(e => e.id === staff.employee_id);
    const ok = await confirm({
      title: 'Add IT staff member',
      message: `Add ${emp?.full_name} (${emp?.email}) as ${staff.role.replace(/_/g, ' ')}? ` +
               `They'll receive an email with a link to set their own password; the account stays inactive until they do.`,
      confirmLabel: 'Send invite',
    });
    if (!ok) return;

    setSaving(true); setFormError('');
    try {
      await api.promoteStaff({ employee_id: staff.employee_id, role: staff.role });
      reload(); close();
    } catch (e) { setFormError(e.message); }
    finally { setSaving(false); }
  }

  async function handleDeactivate() {
    setSaving(true);
    try { await api.deactivate(selected.id); reload(); close(); }
    catch (e) { setFormError(e.message); }
    finally { setSaving(false); }
  }

  async function handleUnlock(u) {
    const ok = await confirm({
      title: 'Unlock account',
      message: `Unlock ${u.full_name || u.email}? This clears the failed-login lockout and lets them sign in again.`,
      confirmLabel: 'Unlock',
    });
    if (!ok) return;
    try { await api.unlock(u.id); reload(); }
    catch (e) { alert(e.message); }
  }

  // Strip IT staff privileges: drop the login back to READ_ONLY. The account stays
  // active (they keep view access), but loses admin/manager rights and leaves this list.
  async function handleRevertToReadOnly(u) {
    const ok = await confirm({
      title: 'Revert to read-only',
      message: `Remove IT staff access from ${u.full_name || u.email}? ` +
               `Their role drops from ${u.role.replace(/_/g, ' ')} to READ ONLY — they keep view access ` +
               `but lose all admin/manager rights and will no longer appear in IT Staff Users.`,
      confirmLabel: 'Revert to read-only',
    });
    if (!ok) return;
    try { await api.update(u.id, { role: 'READ_ONLY' }); reload(); }
    catch (e) { alert(e.message); }
  }

  if (currentUser?.role !== 'IT_ADMIN') {
    return (
      <div className="section">
        <div className="section-header">
          <i className="ti ti-lock" style={{ color: '#991b1b', fontSize: 16 }} />
          <div className="section-title">Access Restricted</div>
        </div>
        <div style={{ padding: '24px 18px', fontSize: 13, color: 'var(--text2)' }}>
          This page is restricted to IT_ADMIN only.
        </div>
      </div>
    );
  }

  return (
    <div>
      <div className="section">
        <div className="section-header">
          <i className="ti ti-user-cog" style={{ color: 'var(--primary)', fontSize: 16 }} />
          <div className="section-title">IT Staff Users</div>
          <div className="section-sub">People who can log into this platform</div>
          <div className="section-actions">
            <button className="btn btn-primary" onClick={openCreate}>
              <i className="ti ti-plus" /> Add User
            </button>
          </div>
        </div>

        {error && <div className="field-error" style={{ margin: '12px 18px' }}>{error}</div>}

        <table>
          <thead>
            <tr>{['Name', 'Email', 'Role', 'Status', 'Locked', 'Created'].map(h => <th key={h}>{h}</th>)}<th className="th-actions"></th></tr>
          </thead>
          <tbody>
            {loading && <tr><td colSpan={7} className="empty-row">Loading…</td></tr>}
            {!loading && (users ?? []).length === 0 && <tr><td colSpan={7} className="empty-row">No users found.</td></tr>}
            {(users ?? []).map(u => {
              const isLocked = u.locked_until && new Date(u.locked_until) > Date.now();
              const isMe = u.id === currentUser?.id;
              return (
                <tr key={u.id} style={{ opacity: u.is_active ? 1 : 0.45 }}>
                  <td>
                    <div className="person-cell">
                      <div className="av">{u.full_name[0].toUpperCase()}</div>
                      <div>
                        <div className="av-name">
                          {u.full_name}
                          {isMe && <span style={{ fontSize: 9, background: '#dbeafe', color: '#1e40af', borderRadius: 9999, padding: '1px 6px', marginLeft: 6, fontWeight: 700 }}>you</span>}
                        </div>
                      </div>
                    </div>
                  </td>
                  <td style={{ fontFamily: "'IBM Plex Mono',monospace", fontSize: 11, color: 'var(--text2)' }}>{u.email}</td>
                  <td><Badge value={u.role} /></td>
                  <td>
                    {u.is_active
                      ? <span className="badge badge-green">Active</span>
                      : u.pending_setup
                        ? <span className="badge badge-amber">Pending setup</span>
                        : <span className="badge badge-gray">Deactivated</span>}
                  </td>
                  <td>
                    {isLocked
                      ? <span className="badge badge-red">🔒 {u.failed_attempts} attempts</span>
                      : <span style={{ color: 'var(--text2)', fontSize: 12 }}>—</span>}
                  </td>
                  <td style={{ fontFamily: "'IBM Plex Mono',monospace", fontSize: 11, color: 'var(--text2)' }}>{new Date(u.created_at).toLocaleDateString()}</td>
                  <td className="td-actions">
                    <ActionMenu items={[
                      { label: 'Edit',                 icon: 'ti-pencil',      onClick: () => openEdit(u) },
                      { label: 'Unlock',               icon: 'ti-lock-open',   onClick: () => handleUnlock(u), disabled: !isLocked || isMe },
                      { divider: true },
                      { label: 'Revert to read-only',  icon: 'ti-arrow-down',  onClick: () => handleRevertToReadOnly(u), disabled: isMe },
                      { label: 'Deactivate',           icon: 'ti-user-off',    onClick: () => openDeactivate(u),  danger: true, disabled: !u.is_active || isMe },
                    ]} />
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Role reference */}
      <div className="section">
        <div className="section-header">
          <i className="ti ti-key" style={{ color: 'var(--primary)', fontSize: 16 }} />
          <div className="section-title">Role Permissions</div>
        </div>
        <div style={{ padding: '4px 0 8px' }}>
          {ROLES.map((r, i, arr) => (
            <div key={r} style={{ display: 'flex', alignItems: 'center', gap: 14, padding: '11px 18px', borderBottom: i < arr.length - 1 ? '1px solid var(--border)' : 'none' }}>
              <Badge value={r} />
              <span style={{ fontSize: 12, color: 'var(--text2)' }}>{ROLE_DESC[r]}</span>
            </div>
          ))}
        </div>
      </div>

      {/* Add IT staff — pick an existing employee to promote */}
      {modal === 'create' && (
        <Modal title="Add IT Staff User" onClose={close}>
          <div className="modal-body">
            {formError && <div className="field-error" style={{ marginBottom: 14 }}>{formError}</div>}

            <p style={{ fontSize: 12, color: 'var(--text2)', marginBottom: 14, textTransform: 'none', letterSpacing: 0, lineHeight: 1.5 }}>
              IT staff are employees too. Choose who to grant platform access — they’ll
              get an email to set their own password (no password needed here).
            </p>

            <div className="form-group">
              <label>Employee</label>
              <select value={staff.employee_id} onChange={e => setStaff(s => ({ ...s, employee_id: e.target.value }))}>
                <option value="">Select an employee…</option>
                {eligibleEmployees.map(e => (
                  <option key={e.id} value={e.id}>
                    {e.full_name} — {e.email}{e.department ? ` (${e.department})` : ''}
                  </option>
                ))}
              </select>
              {eligibleEmployees.length === 0 && (
                <p style={{ fontSize: 11, color: 'var(--text2)', marginTop: 6, textTransform: 'none', letterSpacing: 0 }}>
                  Every employee already has a login here. Add the person under Employees first.
                </p>
              )}
            </div>

            <div className="form-group">
              <label>Role</label>
              <select value={staff.role} onChange={e => setStaff(s => ({ ...s, role: e.target.value }))}>
                {IT_STAFF_ROLES.map(r => <option key={r} value={r}>{r.replace(/_/g, ' ')}</option>)}
              </select>
              <p style={{ fontSize: 11, color: 'var(--text2)', marginTop: 6, textTransform: 'none', letterSpacing: 0, lineHeight: 1.5 }}>
                {ROLE_DESC[staff.role]}
              </p>
            </div>
          </div>
          <div className="modal-footer">
            <button className="btn btn-ghost" onClick={close}>Cancel</button>
            <button className="btn btn-primary" onClick={handlePromote} disabled={saving || !staff.employee_id}>
              {saving ? 'Sending…' : 'Add as IT Staff'}
            </button>
          </div>
        </Modal>
      )}

      {/* Edit an existing login */}
      {modal === 'edit' && (
        <Modal title="Edit User" onClose={close}>
          <div className="modal-body">
            {formError && <div className="field-error" style={{ marginBottom: 14 }}>{formError}</div>}

            <div className="form-group">
              <label>Full Name</label>
              <input placeholder="Jane Smith" value={form.full_name} onChange={e => setForm(f => ({ ...f, full_name: e.target.value }))} />
            </div>

            <div className="form-group">
              <label>Work Email</label>
              <input type="email" value={form.email} disabled />
              <p style={{ fontSize: 11, color: 'var(--text2)', marginTop: 4, textTransform: 'none', letterSpacing: 0 }}>Email cannot be changed after creation.</p>
            </div>

            <div className="form-group">
              <label>New Password (leave blank to keep current)</label>
              <div style={{ position: 'relative' }}>
                <input
                  type={showPass ? 'text' : 'password'}
                  placeholder="••••••••"
                  value={form.password}
                  onChange={e => setForm(f => ({ ...f, password: e.target.value }))}
                  style={{ paddingRight: 40 }}
                />
                <button
                  type="button"
                  onClick={() => setShowPass(s => !s)}
                  style={{ position: 'absolute', right: 10, top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text2)', fontSize: 16 }}
                >
                  <i className={`ti ${showPass ? 'ti-eye-off' : 'ti-eye'}`} />
                </button>
              </div>
            </div>

            <div className="form-group">
              <label>Role</label>
              <select value={form.role} onChange={e => setForm(f => ({ ...f, role: e.target.value }))}>
                {IT_STAFF_ROLES.map(r => <option key={r} value={r}>{r.replace(/_/g, ' ')}</option>)}
              </select>
              <p style={{ fontSize: 11, color: 'var(--text2)', marginTop: 6, textTransform: 'none', letterSpacing: 0, lineHeight: 1.5 }}>
                {ROLE_DESC[form.role]}
              </p>
            </div>
          </div>
          <div className="modal-footer">
            <button className="btn btn-ghost" onClick={close}>Cancel</button>
            <button className="btn btn-primary" onClick={handleSave} disabled={saving}>
              {saving ? 'Saving…' : 'Save Changes'}
            </button>
          </div>
        </Modal>
      )}

      {modal === 'deactivate' && (
        <Modal title="Deactivate User" onClose={close}>
          <div className="modal-body">
            <p style={{ fontSize: 13, lineHeight: 1.6, color: 'var(--text1)' }}>
              Deactivate <strong>{selected?.full_name}</strong> ({selected?.email})?
              They will be immediately signed out and unable to log in. Their data is preserved.
            </p>
            {formError && <div className="field-error" style={{ marginTop: 12 }}>{formError}</div>}
          </div>
          <div className="modal-footer">
            <button className="btn btn-ghost" onClick={close}>Cancel</button>
            <button className="btn btn-danger" onClick={handleDeactivate} disabled={saving}>
              {saving ? 'Deactivating…' : 'Deactivate'}
            </button>
          </div>
        </Modal>
      )}
    </div>
  );
}
