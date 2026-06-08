import { useState } from 'react';
import { useAsync } from '../../hooks/useAsync.js';
import * as api from '../../api/users.js';
import { useAuth } from '../../store/authStore.jsx';
import Modal from '../../components/common/Modal.jsx';
import Badge from '../../components/common/Badge.jsx';

const ROLES = ['IT_ADMIN', 'IT_MANAGER', 'AUDITOR', 'READ_ONLY'];

const ROLE_DESC = {
  IT_ADMIN:   'Full access — user management, all modules, audit logs',
  IT_MANAGER: 'All operational actions — CRUD, assignments, lifecycle, reviews',
  AUDITOR:    'Read everything + audit logs — no mutations',
  READ_ONLY:  'View dashboards and lists — can raise tickets',
};

const EMPTY = { full_name: '', email: '', password: '', role: 'IT_MANAGER' };

export default function UsersPage() {
  const { user: currentUser } = useAuth();
  const { data: users, loading, error, reload } = useAsync(api.list);

  const [modal, setModal]         = useState(null);
  const [selected, setSelected]   = useState(null);
  const [form, setForm]           = useState(EMPTY);
  const [showPass, setShowPass]   = useState(false);
  const [saving, setSaving]       = useState(false);
  const [formError, setFormError] = useState('');

  function openCreate() { setForm(EMPTY); setShowPass(false); setFormError(''); setModal('create'); }

  function openEdit(u) {
    setSelected(u);
    setForm({ full_name: u.full_name, email: u.email, password: '', role: u.role });
    setShowPass(false); setFormError(''); setModal('edit');
  }

  function openDeactivate(u) { setSelected(u); setFormError(''); setModal('deactivate'); }
  function close() { setModal(null); setSelected(null); }

  async function handleSave() {
    if (!form.full_name.trim())           { setFormError('Full name is required.'); return; }
    if (!form.email.trim())               { setFormError('Email is required.'); return; }
    if (modal === 'create' && !form.password) { setFormError('Password is required.'); return; }

    setSaving(true); setFormError('');
    try {
      if (modal === 'create') {
        await api.create({ full_name: form.full_name, email: form.email, password: form.password, role: form.role });
      } else {
        const payload = { full_name: form.full_name, role: form.role };
        if (form.password) payload.password = form.password; // only send if changed
        await api.update(selected.id, payload);
      }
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

  async function handleUnlock(id) {
    try { await api.unlock(id); reload(); }
    catch (e) { alert(e.message); }
  }

  // Only IT_ADMIN can see this page (route-level too, but guard visually)
  if (currentUser?.role !== 'IT_ADMIN') {
    return <div style={S.page}><p style={{ color: '#dc2626' }}>Access restricted to IT_ADMIN only.</p></div>;
  }

  return (
    <div style={S.page}>
      <div style={S.header}>
        <div>
          <h1 style={S.title}>IT Staff Users</h1>
          <p style={S.sub}>People who can log into this platform · separate from managed employees</p>
        </div>
        <button className="btn btn-primary" onClick={openCreate}>+ Add User</button>
      </div>

      {error && <p className="field-error" style={{ marginBottom: 12 }}>{error}</p>}

      <div style={S.tableWrap}>
        <table style={S.table}>
          <thead>
            <tr style={S.thead}>
              {['Name', 'Email', 'Role', 'Status', 'Locked', 'Created', 'Actions'].map(h => <th key={h} style={S.th}>{h}</th>)}
            </tr>
          </thead>
          <tbody>
            {loading && <tr><td colSpan={7} style={S.empty}>Loading…</td></tr>}
            {!loading && (users ?? []).length === 0 && <tr><td colSpan={7} style={S.empty}>No users found.</td></tr>}
            {(users ?? []).map(u => {
              const isLocked = u.locked_until && new Date(u.locked_until) > Date.now();
              const isMe = u.id === currentUser?.id;
              return (
                <tr key={u.id} style={{ ...S.tr, opacity: u.is_active ? 1 : 0.45 }}>
                  <td style={S.td}>
                    <div style={S.nameCell}>
                      <div style={S.avatar}>{u.full_name[0].toUpperCase()}</div>
                      <div>
                        <div style={{ fontWeight: 600 }}>{u.full_name}{isMe && <span style={S.meTag}> you</span>}</div>
                      </div>
                    </div>
                  </td>
                  <td style={S.td}>{u.email}</td>
                  <td style={S.td}><Badge value={u.role} /></td>
                  <td style={S.td}>
                    <span style={u.is_active ? S.active : S.inactive}>
                      {u.is_active ? 'Active' : 'Deactivated'}
                    </span>
                  </td>
                  <td style={S.td}>
                    {isLocked
                      ? <span style={S.locked}>🔒 Locked · {u.failed_attempts} attempts
                          {!isMe && <button style={S.unlockBtn} onClick={() => handleUnlock(u.id)}>Unlock</button>}
                        </span>
                      : <span style={{ color: '#9ca3af', fontSize: 12 }}>—</span>}
                  </td>
                  <td style={S.td}>{new Date(u.created_at).toLocaleDateString()}</td>
                  <td style={S.tdActions}>
                    <button style={S.actionBtn} onClick={() => openEdit(u)}>Edit</button>
                    {u.is_active && !isMe && (
                      <button style={{ ...S.actionBtn, color: '#dc2626' }} onClick={() => openDeactivate(u)}>Deactivate</button>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p style={S.count}>{(users ?? []).length} user{users?.length !== 1 ? 's' : ''}</p>

      {/* Role reference */}
      <div style={S.roleCard}>
        <div style={S.roleCardTitle}>Role permissions</div>
        <div style={S.roleGrid}>
          {ROLES.map(r => (
            <div key={r} style={S.roleItem}>
              <Badge value={r} />
              <span style={S.roleDesc}>{ROLE_DESC[r]}</span>
            </div>
          ))}
        </div>
      </div>

      {/* Create / Edit */}
      {(modal === 'create' || modal === 'edit') && (
        <Modal title={modal === 'create' ? 'Add IT Staff User' : 'Edit User'} icon="👤" onClose={close}>
          <div className="modal-body">
            {formError && <p className="field-error" style={{ marginBottom: 12 }}>{formError}</p>}

            <div className="form-group">
              <label>Full Name</label>
              <input placeholder="Jane Smith" value={form.full_name} onChange={e => setForm(f => ({ ...f, full_name: e.target.value }))} />
            </div>

            <div className="form-group">
              <label>Work Email</label>
              <input type="email" placeholder="jane@company.com" value={form.email}
                onChange={e => setForm(f => ({ ...f, email: e.target.value }))}
                disabled={modal === 'edit'} // email is the login identifier, don't change it
              />
              {modal === 'edit' && <p style={{ fontSize: 11, color: 'var(--text2)', marginTop: 4, textTransform: 'none', letterSpacing: 0 }}>Email cannot be changed after creation.</p>}
            </div>

            <div className="form-group">
              <label>{modal === 'edit' ? 'New Password (leave blank to keep current)' : 'Password'}</label>
              <div style={{ position: 'relative' }}>
                <input
                  type={showPass ? 'text' : 'password'}
                  placeholder={modal === 'edit' ? '••••••••' : 'Min 8 characters'}
                  value={form.password}
                  onChange={e => setForm(f => ({ ...f, password: e.target.value }))}
                  style={{ paddingRight: 40 }}
                />
                <button
                  type="button"
                  onClick={() => setShowPass(s => !s)}
                  style={{ position: 'absolute', right: 10, top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text2)', fontSize: 14 }}
                >
                  {showPass ? '🙈' : '👁'}
                </button>
              </div>
            </div>

            <div className="form-group">
              <label>Role</label>
              <select value={form.role} onChange={e => setForm(f => ({ ...f, role: e.target.value }))}>
                {ROLES.map(r => <option key={r} value={r}>{r.replace(/_/g, ' ')}</option>)}
              </select>
              <p style={{ fontSize: 11, color: 'var(--text2)', marginTop: 6, textTransform: 'none', letterSpacing: 0, lineHeight: 1.5 }}>
                {ROLE_DESC[form.role]}
              </p>
            </div>
          </div>

          <div className="modal-footer">
            <button className="btn btn-ghost" onClick={close}>Cancel</button>
            <button className="btn btn-primary" onClick={handleSave} disabled={saving}>
              {saving ? 'Saving…' : modal === 'create' ? 'Create User' : 'Save changes'}
            </button>
          </div>
        </Modal>
      )}

      {/* Deactivate confirm */}
      {modal === 'deactivate' && (
        <Modal title="Deactivate User" icon="⚠️" onClose={close}>
          <div className="modal-body">
            <p style={{ fontSize: 14, lineHeight: 1.6, color: 'var(--text1)' }}>
              Deactivate <strong>{selected?.full_name}</strong> ({selected?.email})?
              They will be immediately signed out and unable to log in. Their data is preserved.
            </p>
            {formError && <p className="field-error" style={{ marginTop: 8 }}>{formError}</p>}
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

const S = {
  page:        { padding: 32 },
  header:      { display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 24 },
  title:       { margin: 0, fontSize: 24, fontWeight: 700 },
  sub:         { margin: '4px 0 0', fontSize: 13, color: '#6b7280' },
  tableWrap:   { overflowX: 'auto', border: '1px solid #e5e7eb', borderRadius: 10, background: '#fff' },
  table:       { width: '100%', borderCollapse: 'collapse' },
  thead:       { background: '#f9fafb' },
  th:          { padding: '10px 14px', textAlign: 'left', fontSize: 11, fontWeight: 700, color: '#6b7280', textTransform: 'uppercase', letterSpacing: '.6px' },
  tr:          { borderTop: '1px solid #f3f4f6' },
  td:          { padding: '12px 14px', fontSize: 13, verticalAlign: 'middle' },
  tdActions:   { padding: '10px 14px', display: 'flex', gap: 6 },
  nameCell:    { display: 'flex', alignItems: 'center', gap: 10 },
  avatar:      { width: 32, height: 32, borderRadius: '50%', background: 'var(--primary-soft)', color: 'var(--primary)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 13, fontWeight: 800, flexShrink: 0 },
  meTag:       { fontSize: 11, background: '#dbeafe', color: '#1e40af', borderRadius: 9999, padding: '1px 6px', marginLeft: 6, fontWeight: 600 },
  active:      { fontSize: 12, fontWeight: 600, color: '#166534', background: '#dcfce7', borderRadius: 9999, padding: '2px 10px' },
  inactive:    { fontSize: 12, fontWeight: 600, color: '#6b7280', background: '#f3f4f6', borderRadius: 9999, padding: '2px 10px' },
  locked:      { fontSize: 12, color: '#92400e', display: 'flex', alignItems: 'center', gap: 8 },
  unlockBtn:   { padding: '2px 8px', background: 'none', border: '1px solid #d97706', borderRadius: 5, cursor: 'pointer', fontSize: 11, color: '#92400e' },
  empty:       { padding: 32, textAlign: 'center', color: '#9ca3af', fontSize: 14 },
  count:       { fontSize: 12, color: '#9ca3af', marginTop: 10, marginBottom: 24 },
  actionBtn:   { padding: '4px 10px', background: 'none', border: '1px solid #e5e7eb', borderRadius: 6, cursor: 'pointer', fontSize: 12, color: '#374151' },
  roleCard:    { background: '#fff', border: '1px solid #e5e7eb', borderRadius: 10, padding: '16px 20px' },
  roleCardTitle: { fontSize: 12, fontWeight: 700, color: '#6b7280', textTransform: 'uppercase', letterSpacing: '.6px', marginBottom: 12 },
  roleGrid:    { display: 'flex', flexDirection: 'column', gap: 10 },
  roleItem:    { display: 'flex', alignItems: 'center', gap: 12 },
  roleDesc:    { fontSize: 13, color: '#374151' },
};
