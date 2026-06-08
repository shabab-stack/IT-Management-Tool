import { useState } from 'react';
import { useAsync } from '../../hooks/useAsync.js';
import * as api from '../../api/employees.js';
import { list as listTools } from '../../api/tools.js';
import Modal from '../../components/common/Modal.jsx';
import Badge from '../../components/common/Badge.jsx';

const DEPARTMENTS = ['Engineering', 'Design', 'Product', 'Marketing', 'Sales', 'Operations', 'Finance', 'IT', 'HR', 'Legal'];
const MAC_MODELS  = ['MacBook Pro 16" M3 Max', 'MacBook Pro 14" M3 Pro', 'MacBook Air 15" M3', 'MacBook Air 13" M3', 'Mac mini M4', 'Mac Studio M2 Ultra'];
const EMPTY_FORM  = { first_name: '', last_name: '', email: '', department: 'Engineering', job_title: '', macos_username: MAC_MODELS[0], start_date: '', tool_ids: [] };

export default function EmployeesPage() {
  const { data: employees, loading, error, reload } = useAsync(api.list);
  const { data: tools }                             = useAsync(listTools);

  const [search, setSearch]       = useState('');
  const [modal, setModal]         = useState(null);
  const [selected, setSelected]   = useState(null);
  const [form, setForm]           = useState(EMPTY_FORM);
  const [saving, setSaving]       = useState(false);
  const [formError, setFormError] = useState('');
  const [history, setHistory]     = useState(null);

  const activeTools = (tools ?? []).filter(t => !t.is_deprecated);

  const filtered = (employees ?? []).filter(e =>
    `${e.full_name} ${e.email} ${e.department ?? ''} ${e.job_title ?? ''}`.toLowerCase().includes(search.toLowerCase())
  );

  function openCreate() { setForm(EMPTY_FORM); setFormError(''); setModal('create'); }

  function openEdit(emp) {
    setSelected(emp);
    setForm({
      first_name:    emp.first_name ?? '',
      last_name:     emp.last_name  ?? '',
      email:         emp.email,
      department:    emp.department ?? 'Engineering',
      job_title:     emp.job_title  ?? '',
      macos_username: emp.macos_username ?? MAC_MODELS[0],
      start_date:    emp.start_date ? emp.start_date.slice(0, 10) : '',
      tool_ids:      [],
      status:        emp.status,
    });
    setFormError(''); setModal('edit');
  }

  async function openHistory(emp) {
    setSelected(emp); setHistory(null); setModal('history');
    const h = await api.history(emp.id);
    setHistory(h);
  }

  function openDelete(emp) { setSelected(emp); setFormError(''); setModal('delete'); }
  function close() { setModal(null); setSelected(null); }

  function toggleTool(id) {
    setForm(f => ({ ...f, tool_ids: f.tool_ids.includes(id) ? f.tool_ids.filter(x => x !== id) : [...f.tool_ids, id] }));
  }

  async function handleSave() {
    if (!form.first_name.trim()) { setFormError('First name is required.'); return; }
    if (!form.email.trim())      { setFormError('Work email is required.'); return; }
    setSaving(true); setFormError('');
    try {
      if (modal === 'create') await api.create(form);
      else                    await api.update(selected.id, form);
      reload(); close();
    } catch (e) { setFormError(e.message); }
    finally { setSaving(false); }
  }

  async function handleDelete() {
    setSaving(true);
    try { await api.remove(selected.id); reload(); close(); }
    catch (e) { setFormError(e.message); }
    finally { setSaving(false); }
  }

  return (
    <div style={S.page}>
      {/* Header */}
      <div style={S.header}>
        <h1 style={S.title}>Employees</h1>
        <button className="btn btn-primary" onClick={openCreate}>+ Add Employee</button>
      </div>

      {/* Search */}
      <input style={S.search} placeholder="Search by name, email, department or role…" value={search} onChange={e => setSearch(e.target.value)} />

      {error && <p className="field-error" style={{ marginBottom: 12 }}>{error}</p>}

      {/* Table */}
      <div style={S.tableWrap}>
        <table style={S.table}>
          <thead>
            <tr style={S.thead}>
              {['Name', 'Email', 'Department', 'Role', 'Mac', 'Start', 'Status', 'Actions'].map(h => <th key={h} style={S.th}>{h}</th>)}
            </tr>
          </thead>
          <tbody>
            {loading && <tr><td colSpan={8} style={S.empty}>Loading…</td></tr>}
            {!loading && filtered.length === 0 && <tr><td colSpan={8} style={S.empty}>No employees found.</td></tr>}
            {filtered.map(emp => (
              <tr key={emp.id} style={S.tr}>
                <td style={S.td}>
                  <div style={S.nameCell}>
                    <div style={S.avatar}>{(emp.first_name?.[0] ?? emp.full_name?.[0] ?? '?').toUpperCase()}</div>
                    <div>
                      <div style={{ fontWeight: 600 }}>{emp.full_name}</div>
                      {emp.job_title && <div style={S.sub}>{emp.job_title}</div>}
                    </div>
                  </div>
                </td>
                <td style={S.td}>{emp.email}</td>
                <td style={S.td}>{emp.department ?? '—'}</td>
                <td style={S.td}>{emp.job_title ?? '—'}</td>
                <td style={S.td}>{emp.macos_username ? <span style={S.mac}>{emp.macos_username}</span> : '—'}</td>
                <td style={S.td}>{emp.start_date ? emp.start_date.slice(0,10) : '—'}</td>
                <td style={S.td}><Badge value={emp.status} /></td>
                <td style={S.tdActions}>
                  <button style={S.actionBtn} onClick={() => openHistory(emp)}>History</button>
                  <button style={S.actionBtn} onClick={() => openEdit(emp)}>Edit</button>
                  <button style={{ ...S.actionBtn, color: '#dc2626' }} onClick={() => openDelete(emp)}>Delete</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p style={S.count}>{filtered.length} employee{filtered.length !== 1 ? 's' : ''}</p>

      {/* ── Add / Edit Employee modal ── */}
      {(modal === 'create' || modal === 'edit') && (
        <Modal title={modal === 'create' ? 'Add New Employee' : 'Edit Employee'} icon="👤" onClose={close}>
          <div className="modal-body">
            {formError && <p className="field-error" style={{ marginBottom: 12 }}>{formError}</p>}

            <div className="form-row">
              <div className="form-group">
                <label>First Name</label>
                <input placeholder="First name" value={form.first_name} onChange={e => setForm(f => ({ ...f, first_name: e.target.value }))} />
              </div>
              <div className="form-group">
                <label>Last Name</label>
                <input placeholder="Last name" value={form.last_name} onChange={e => setForm(f => ({ ...f, last_name: e.target.value }))} />
              </div>
            </div>

            <div className="form-group">
              <label>Work Email</label>
              <input type="email" placeholder="name@company.com" value={form.email} onChange={e => setForm(f => ({ ...f, email: e.target.value }))} />
            </div>

            <div className="form-row">
              <div className="form-group">
                <label>Department</label>
                <select value={form.department} onChange={e => setForm(f => ({ ...f, department: e.target.value }))}>
                  {DEPARTMENTS.map(d => <option key={d}>{d}</option>)}
                </select>
              </div>
              <div className="form-group">
                <label>Role</label>
                <input placeholder="Job title" value={form.job_title} onChange={e => setForm(f => ({ ...f, job_title: e.target.value }))} />
              </div>
            </div>

            <div className="form-row">
              <div className="form-group">
                <label>Mac Model</label>
                <select value={form.macos_username} onChange={e => setForm(f => ({ ...f, macos_username: e.target.value }))}>
                  {MAC_MODELS.map(m => <option key={m}>{m}</option>)}
                </select>
              </div>
              <div className="form-group">
                <label>Start Date</label>
                <input type="date" value={form.start_date} onChange={e => setForm(f => ({ ...f, start_date: e.target.value }))} />
              </div>
            </div>

            {modal === 'edit' && (
              <div className="form-group">
                <label>Status</label>
                <select value={form.status} onChange={e => setForm(f => ({ ...f, status: e.target.value }))}>
                  <option>ACTIVE</option><option>INACTIVE</option><option>OFFBOARDED</option>
                </select>
              </div>
            )}

            <div className="form-group">
              <label>Tool Access</label>
              <div className="tool-pills">
                {activeTools.length === 0 && <span style={{ fontSize: 12, color: 'var(--text2)' }}>No active tools configured.</span>}
                {activeTools.map(t => (
                  <label key={t.id} className={`tool-pill${form.tool_ids.includes(t.id) ? ' selected' : ''}`}>
                    <input type="checkbox" checked={form.tool_ids.includes(t.id)} onChange={() => toggleTool(t.id)} />
                    {t.name}
                  </label>
                ))}
              </div>
            </div>
          </div>

          <div className="modal-footer">
            <button className="btn btn-ghost" onClick={close}>Cancel</button>
            <button className="btn btn-primary" onClick={handleSave} disabled={saving}>
              {saving ? 'Saving…' : modal === 'create' ? 'Add Employee & Provision' : 'Save changes'}
            </button>
          </div>
        </Modal>
      )}

      {/* Delete confirm */}
      {modal === 'delete' && (
        <Modal title="Delete Employee" icon="⚠️" onClose={close}>
          <div className="modal-body">
            <p style={{ fontSize: 14, color: 'var(--text1)', lineHeight: 1.6 }}>
              Soft-delete <strong>{selected?.full_name}</strong>? Their record is retained for 2 years (GDPR) before permanent removal.
            </p>
            {formError && <p className="field-error" style={{ marginTop: 8 }}>{formError}</p>}
          </div>
          <div className="modal-footer">
            <button className="btn btn-ghost" onClick={close}>Cancel</button>
            <button className="btn btn-danger" onClick={handleDelete} disabled={saving}>
              {saving ? 'Deleting…' : 'Delete Employee'}
            </button>
          </div>
        </Modal>
      )}

      {/* Activity history */}
      {modal === 'history' && (
        <Modal title={`Activity — ${selected?.full_name}`} icon="🕐" onClose={close}>
          <div className="modal-body">
            {!history ? <p style={{ color: 'var(--text2)', fontSize: 14 }}>Loading…</p> : (
              <>
                <HistSection title="Tickets">
                  {history.tickets.length === 0 ? <None /> : history.tickets.map(t => (
                    <HistRow key={t.id} left={t.title} right={<Badge value={t.status} />} sub={fmt(t.created_at)} />
                  ))}
                </HistSection>
                <HistSection title="Asset assignments">
                  {history.assets.length === 0 ? <None /> : history.assets.map(a => (
                    <HistRow key={a.id} left={a.name} right={a.unassigned_at ? 'Returned' : 'Active'} sub={`Assigned ${fmt(a.assigned_at)}`} />
                  ))}
                </HistSection>
                <HistSection title="Audit events">
                  {history.audit.length === 0 ? <None /> : history.audit.map((a, i) => (
                    <HistRow key={i} left={`${a.action} · ${a.entity}`} right="" sub={fmt(a.created_at)} />
                  ))}
                </HistSection>
              </>
            )}
          </div>
          <div className="modal-footer">
            <button className="btn btn-ghost" onClick={close}>Close</button>
          </div>
        </Modal>
      )}
    </div>
  );
}

/* ── Helpers ── */
function HistSection({ title, children }) {
  return (
    <div style={{ marginBottom: 20 }}>
      <div style={{ fontSize: 11, fontWeight: 800, color: 'var(--text2)', textTransform: 'uppercase', letterSpacing: '.8px', marginBottom: 8 }}>{title}</div>
      {children}
    </div>
  );
}

function HistRow({ left, right, sub }) {
  return (
    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '7px 0', borderBottom: '1px solid var(--border)' }}>
      <div><div style={{ fontSize: 13 }}>{left}</div><div style={{ fontSize: 11, color: 'var(--text2)', marginTop: 2 }}>{sub}</div></div>
      <div style={{ fontSize: 12 }}>{right}</div>
    </div>
  );
}

function None() { return <p style={{ color: 'var(--text2)', fontSize: 13, margin: 0 }}>None recorded.</p>; }
function fmt(d) { return new Date(d).toLocaleDateString(); }

const S = {
  page:       { padding: 32 },
  header:     { display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 },
  title:      { margin: 0, fontSize: 24, fontWeight: 700 },
  search:     { width: '100%', maxWidth: 400, padding: '9px 14px', borderRadius: 8, border: '1px solid var(--border2)', fontSize: 13, marginBottom: 16, background: 'var(--bg3)', outline: 'none' },
  tableWrap:  { overflowX: 'auto', border: '1px solid #e5e7eb', borderRadius: 10, background: '#fff' },
  table:      { width: '100%', borderCollapse: 'collapse' },
  thead:      { background: '#f9fafb' },
  th:         { padding: '10px 14px', textAlign: 'left', fontSize: 11, fontWeight: 700, color: '#6b7280', textTransform: 'uppercase', letterSpacing: '.6px' },
  tr:         { borderTop: '1px solid #f3f4f6' },
  td:         { padding: '12px 14px', fontSize: 13, verticalAlign: 'middle' },
  tdActions:  { padding: '10px 14px', display: 'flex', gap: 6 },
  nameCell:   { display: 'flex', alignItems: 'center', gap: 10 },
  avatar:     { width: 32, height: 32, borderRadius: '50%', background: 'var(--primary-soft)', color: 'var(--primary)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 13, fontWeight: 800, flexShrink: 0 },
  sub:        { fontSize: 11, color: '#9ca3af', marginTop: 1 },
  mac:        { fontSize: 12, color: 'var(--text2)', background: 'var(--bg4)', borderRadius: 5, padding: '2px 7px' },
  empty:      { padding: 32, textAlign: 'center', color: '#9ca3af', fontSize: 14 },
  count:      { fontSize: 12, color: '#9ca3af', marginTop: 10 },
  actionBtn:  { padding: '4px 10px', background: 'none', border: '1px solid #e5e7eb', borderRadius: 6, cursor: 'pointer', fontSize: 12, color: '#374151' },
};
