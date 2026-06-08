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
    <div>
      <div className="section">
        <div className="section-header">
          <i className="ti ti-users" style={{ color: 'var(--primary)', fontSize: 16 }} />
          <div className="section-title">Employees</div>
          <div className="section-sub">{filtered.length} records</div>
          <div className="section-actions">
            <div className="search-box">
              <i className="ti ti-search" style={{ color: 'var(--text2)', fontSize: 14 }} />
              <input
                placeholder="Search name, email, department…"
                value={search}
                onChange={e => setSearch(e.target.value)}
              />
            </div>
            <button className="btn btn-primary" onClick={openCreate}>
              <i className="ti ti-plus" /> Add Employee
            </button>
          </div>
        </div>

        {error && <div className="field-error" style={{ margin: '12px 18px' }}>{error}</div>}

        <table>
          <thead>
            <tr>
              {['Name', 'Email', 'Department', 'Role', 'Mac', 'Start', 'Status', 'Actions'].map(h => (
                <th key={h}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {loading && <tr><td colSpan={8} className="empty-row">Loading…</td></tr>}
            {!loading && filtered.length === 0 && <tr><td colSpan={8} className="empty-row">No employees found.</td></tr>}
            {filtered.map(emp => (
              <tr key={emp.id} style={{ opacity: emp.status === 'OFFBOARDED' ? 0.5 : 1 }}>
                <td>
                  <div className="person-cell">
                    <div className="av">{(emp.first_name?.[0] ?? emp.full_name?.[0] ?? '?').toUpperCase()}</div>
                    <div>
                      <div className="av-name">{emp.full_name}</div>
                      {emp.job_title && <div className="av-sub">{emp.job_title}</div>}
                    </div>
                  </div>
                </td>
                <td style={{ fontFamily: "'IBM Plex Mono',monospace", fontSize: 11, color: 'var(--text2)' }}>{emp.email}</td>
                <td>{emp.department ?? '—'}</td>
                <td>{emp.job_title ?? '—'}</td>
                <td>
                  {emp.macos_username
                    ? <span className="chip">{emp.macos_username}</span>
                    : '—'}
                </td>
                <td style={{ fontFamily: "'IBM Plex Mono',monospace", fontSize: 11 }}>
                  {emp.start_date ? emp.start_date.slice(0, 10) : '—'}
                </td>
                <td><Badge value={emp.status} /></td>
                <td className="td-actions">
                  <button className="action-btn" onClick={() => openHistory(emp)}>History</button>
                  <button className="action-btn" onClick={() => openEdit(emp)}>Edit</button>
                  <button className="action-btn danger" onClick={() => openDelete(emp)}>Delete</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Add / Edit */}
      {(modal === 'create' || modal === 'edit') && (
        <Modal title={modal === 'create' ? 'Add New Employee' : 'Edit Employee'} onClose={close}>
          <div className="modal-body">
            {formError && <div className="field-error" style={{ marginBottom: 14 }}>{formError}</div>}

            <div className="form-row">
              <div className="form-group">
                <label>First Name</label>
                <input placeholder="Jane" value={form.first_name} onChange={e => setForm(f => ({ ...f, first_name: e.target.value }))} />
              </div>
              <div className="form-group">
                <label>Last Name</label>
                <input placeholder="Smith" value={form.last_name} onChange={e => setForm(f => ({ ...f, last_name: e.target.value }))} />
              </div>
            </div>

            <div className="form-group">
              <label>Work Email</label>
              <input type="email" placeholder="jane@company.com" value={form.email} onChange={e => setForm(f => ({ ...f, email: e.target.value }))} />
            </div>

            <div className="form-row">
              <div className="form-group">
                <label>Department</label>
                <select value={form.department} onChange={e => setForm(f => ({ ...f, department: e.target.value }))}>
                  {DEPARTMENTS.map(d => <option key={d}>{d}</option>)}
                </select>
              </div>
              <div className="form-group">
                <label>Job Title</label>
                <input placeholder="Software Engineer" value={form.job_title} onChange={e => setForm(f => ({ ...f, job_title: e.target.value }))} />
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
                  <option>ACTIVE</option><option>INACTIVE</option><option>OFFBOARDING</option><option>OFFBOARDED</option>
                </select>
              </div>
            )}

            <div className="form-group">
              <label>Tool Access</label>
              <div className="tool-pills" style={{ marginTop: 4 }}>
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
              {saving ? 'Saving…' : modal === 'create' ? 'Add Employee' : 'Save Changes'}
            </button>
          </div>
        </Modal>
      )}

      {/* Delete confirm */}
      {modal === 'delete' && (
        <Modal title="Delete Employee" onClose={close}>
          <div className="modal-body">
            <p style={{ fontSize: 13, color: 'var(--text1)', lineHeight: 1.6 }}>
              Soft-delete <strong>{selected?.full_name}</strong>? Their record is retained for 2 years (GDPR) before permanent removal.
            </p>
            {formError && <div className="field-error" style={{ marginTop: 12 }}>{formError}</div>}
          </div>
          <div className="modal-footer">
            <button className="btn btn-ghost" onClick={close}>Cancel</button>
            <button className="btn btn-danger" onClick={handleDelete} disabled={saving}>
              {saving ? 'Deleting…' : 'Delete Employee'}
            </button>
          </div>
        </Modal>
      )}

      {/* History */}
      {modal === 'history' && (
        <Modal title={`Activity — ${selected?.full_name}`} onClose={close}>
          <div className="modal-body">
            {!history
              ? <p style={{ color: 'var(--text2)', fontSize: 13 }}>Loading…</p>
              : <>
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
            }
          </div>
          <div className="modal-footer">
            <button className="btn btn-ghost" onClick={close}>Close</button>
          </div>
        </Modal>
      )}
    </div>
  );
}

function HistSection({ title, children }) {
  return (
    <div style={{ marginBottom: 20 }}>
      <div style={{ fontSize: 10, fontWeight: 800, color: 'var(--text2)', textTransform: 'uppercase', letterSpacing: '.8px', marginBottom: 8 }}>{title}</div>
      {children}
    </div>
  );
}
function HistRow({ left, right, sub }) {
  return (
    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '7px 0', borderBottom: '1px solid var(--border)' }}>
      <div><div style={{ fontSize: 12 }}>{left}</div><div style={{ fontSize: 10, color: 'var(--text2)', marginTop: 2 }}>{sub}</div></div>
      <div style={{ fontSize: 11 }}>{right}</div>
    </div>
  );
}
function None() { return <p style={{ color: 'var(--text2)', fontSize: 12, margin: 0 }}>None recorded.</p>; }
function fmt(d) { return new Date(d).toLocaleDateString(); }
