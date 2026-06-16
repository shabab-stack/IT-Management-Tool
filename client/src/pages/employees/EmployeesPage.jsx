import { useState, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAsync } from '../../hooks/useAsync.js';
import * as api from '../../api/employees.js';
import { list as listTools } from '../../api/tools.js';
import { list as listAssets } from '../../api/assets.js';
import { inviteEmployee } from '../../api/auth.js';
import Modal from '../../components/common/Modal.jsx';
import Badge from '../../components/common/Badge.jsx';
import ActionMenu from '../../components/common/ActionMenu.jsx';
import { useConfirm } from '../../components/common/ConfirmProvider.jsx';
import './EmployeePage.css'

const API_BASE = import.meta.env.VITE_API_URL ?? 'http://localhost:3000';

const DEPARTMENTS = ['Engineering', 'Design', 'Product', 'Marketing', 'Sales', 'Operations', 'Finance', 'IT', 'HR', 'Legal'];
const LOCATIONS   = ['London', 'Dubai', 'Budapest', 'Lahore', 'Remote'];
const EMPTY_FORM  = { first_name: '', last_name: '', email: '', department: 'Engineering', job_title: '', start_date: '', work_location: '', tool_ids: [] };
const STATUS_OPTIONS = [
  { value: 'ACTIVE',     icon: 'ti-circle-check' },
  { value: 'INACTIVE',   icon: 'ti-circle-pause' },
  { value: 'OFFBOARDED', icon: 'ti-circle-x' },
];

export default function EmployeesPage() {
  const { data: employees, loading, error, reload } = useAsync(api.list);
  const { data: offboarded, reload: reloadOffboarded } = useAsync(api.listOffboarded);
  const { data: tools }                             = useAsync(listTools);
  const { data: assets }                            = useAsync(listAssets);

  const [showOffboarded, setShowOffboarded] = useState(false);
  const [search, setSearch]       = useState('');
  const [fDept, setFDept]         = useState('ALL');
  const [fRole, setFRole]         = useState('ALL');
  const [fLocation, setFLocation] = useState('ALL');
  const [fStatus, setFStatus]     = useState('ALL');
  const [modal, setModal]         = useState(null);
  const [selected, setSelected]   = useState(null);
  const [form, setForm]           = useState(EMPTY_FORM);
  const [saving, setSaving]       = useState(false);
  const [formError, setFormError] = useState('');
  const [history, setHistory]     = useState(null);
  const [devicesEmp, setDevicesEmp] = useState(null);
  const [sort, setSort] = useState({ field: 'full_name', dir: 'asc' });

  const navigate = useNavigate();
  const confirm = useConfirm();
  const activeTools = (tools ?? []).filter(t => !t.is_deprecated);

  // Real devices assigned to an employee (from the assets register). Prefer active
  // devices; fall back to a retired-but-not-replaced device so it still shows.
  const devicesFor = (empId) => {
    const all = (assets ?? []).filter(a => a.assigned_to === empId);
    const active = all.filter(a => a.status !== 'RETIRED');
    return active.length ? active : all;
  };

  const source      = showOffboarded ? offboarded : employees;
  const viewLoading = showOffboarded ? offboarded == null : loading;

  // Normalise for de-duping/matching so values differing only by case or
  // surrounding whitespace ("IT Operation Coordinator" vs "IT Operation Coordinator ")
  // collapse into a single option.
  const norm = (s) => (s ?? '').trim().toLowerCase();
  const uniq = (key) => {
    const seen = new Map(); // normalised -> first-seen display value
    (source ?? []).forEach(e => {
      const display = (e[key] ?? '').toString().trim();
      if (display && !seen.has(norm(display))) seen.set(norm(display), display);
    });
    return [...seen.values()].sort((a, b) => a.localeCompare(b));
  };
  const departments = useMemo(() => uniq('department'),    [source]);
  const roles       = useMemo(() => uniq('job_title'),     [source]);
  const locations   = useMemo(() => uniq('work_location'), [source]);
  const statuses    = useMemo(() => uniq('status'),        [source]);

  const filtered = (source ?? []).filter(e => {
    const q = search.toLowerCase();
    const matchQ = `${e.full_name} ${e.email} ${e.department ?? ''} ${e.job_title ?? ''}`.toLowerCase().includes(q);
    const matchDept   = fDept     === 'ALL' || norm(e.department)    === norm(fDept);
    const matchRole   = fRole     === 'ALL' || norm(e.job_title)     === norm(fRole);
    const matchLoc    = fLocation === 'ALL' || norm(e.work_location) === norm(fLocation);
    const matchStatus = fStatus   === 'ALL' || norm(e.status)        === norm(fStatus);
    return matchQ && matchDept && matchRole && matchLoc && matchStatus;
  });

  const activeFilters = [fDept, fRole, fLocation, fStatus].filter(f => f !== 'ALL').length;

  function toggleSort(field) {
    setSort(s => s.field === field ? { field, dir: s.dir === 'asc' ? 'desc' : 'asc' } : { field, dir: 'asc' });
  }

  const sorted = [...filtered].sort((a, b) => {
    const val = e => {
      switch (sort.field) {
        case 'full_name':      return e.full_name?.toLowerCase() ?? '';
        case 'email':          return e.email?.toLowerCase() ?? '';
        case 'department':     return e.department?.toLowerCase() ?? '';
        case 'job_title':      return e.job_title?.toLowerCase() ?? '';
        case 'work_location':  return e.work_location?.toLowerCase() ?? '';
        case 'device':         return (devicesFor(e.id)[0]?.name ?? '').toLowerCase();
        case 'status':         return e.status ?? '';
        default:               return '';
      }
    };
    const va = val(a), vb = val(b);
    return sort.dir === 'asc' ? va.localeCompare(vb) : vb.localeCompare(va);
  });

  function openCreate() { setForm(EMPTY_FORM); setFormError(''); setModal('create'); }

  function openEdit(emp) {
    setSelected(emp);
    // Older records only have full_name — derive first/last from it as a fallback.
    const parts = (emp.full_name ?? '').trim().split(/\s+/);
    const fallbackFirst = parts[0] ?? '';
    const fallbackLast  = parts.slice(1).join(' ');
    setForm({
      first_name:    emp.first_name || fallbackFirst,
      last_name:     emp.last_name  || fallbackLast,
      email:         emp.email,
      department:    emp.department ?? 'Engineering',
      job_title:     emp.job_title  ?? '',
      start_date:    emp.start_date ? emp.start_date.slice(0, 10) : '',
      work_location: emp.work_location ?? '',
      tool_ids:      Array.isArray(emp.tool_ids) ? emp.tool_ids.filter(Boolean) : [],
      status:        emp.status,
    });
    setFormError(''); setModal('edit');
  }

  async function openHistory(emp) {
    setSelected(emp); setHistory(null); setModal('history');
    const h = await api.history(emp.id);
    setHistory(h);
  }

  function openDelete(emp)  { setSelected(emp); setFormError(''); setModal('delete'); }
  function openDevices(emp) { setDevicesEmp(emp); setModal('devices'); }
  function close() { setModal(null); setSelected(null); setDevicesEmp(null); }

  async function handleInvite(emp) {
    const ok = await confirm({ title: 'Send portal invite', message: `Send a portal invite to ${emp.full_name} (${emp.email})?`, confirmLabel: 'Send invite' });
    if (!ok) return;
    try { await inviteEmployee(emp.id); alert(`Invite sent to ${emp.email}. They can set their password from the link.`); }
    catch (e) { alert(e.message); }
  }

  function toggleTool(id) {
    setForm(f => ({ ...f, tool_ids: f.tool_ids.includes(id) ? f.tool_ids.filter(x => x !== id) : [...f.tool_ids, id] }));
  }

  async function handleSave() {
    if (!form.first_name.trim()) { setFormError('First name is required.'); return; }
    if (!form.email.trim())      { setFormError('Work email is required.'); return; }
    setSaving(true); setFormError('');
    try {
      const payload = { ...form, work_location: form.work_location || null };
      if (modal === 'create') await api.create(payload);
      else                    await api.update(selected.id, payload);
      reload(); close();
    } catch (e) { setFormError(e.message); }
    finally { setSaving(false); }
  }

  async function handleDelete() {
    setSaving(true);
    try { await api.remove(selected.id); reload(); reloadOffboarded(); close(); }
    catch (e) { setFormError(e.message); }
    finally { setSaving(false); }
  }

  // Inline status change from the table (without opening the edit modal).
  // Setting OFFBOARDED performs the full offboard (archive + return devices),
  // so the person moves to the Offboarded view — matching the Delete action.
  async function handleStatusChange(emp, status) {
    if (status === emp.status) return;
    const offboarding = status === 'OFFBOARDED';
    const ok = await confirm({
      title: offboarding ? 'Offboard employee' : 'Change status',
      message: offboarding
        ? `Offboard ${emp.full_name}? This archives them and returns any assigned devices to the available pool.`
        : `Change ${emp.full_name}'s status to ${status}?`,
      confirmLabel: offboarding ? 'Offboard' : `Set ${status}`,
      danger: offboarding,
    });
    if (!ok) return;
    try {
      if (offboarding) await api.remove(emp.id);          // soft-delete + release devices → Offboarded view
      else             await api.update(emp.id, { status });
      reload(); reloadOffboarded();
    } catch (e) { alert(e.message); }
  }

  return (
    <div>
      <div className="section">
        <div className="section-header">
          <i className="ti ti-users" style={{ color: 'var(--primary)', fontSize: 16 }} />
          <div className="section-title">Employees</div>
          <div className="section-sub">{sorted.length} records</div>
          <div className="section-actions">
            <div className="search-box">
              <i className="ti ti-search" style={{ color: 'var(--text2)', fontSize: 14 }} />
              <input
                placeholder="Search name, email, department…"
                value={search}
                onChange={e => setSearch(e.target.value)}
              />
            </div>
            <button
              className={`btn ${showOffboarded ? 'btn-primary' : 'btn-ghost'}`}
              onClick={() => setShowOffboarded(s => !s)}
            >
              <i className="ti ti-user-off" /> Offboarded
            </button>
            <button className="btn btn-primary" onClick={openCreate}>
              <i className="ti ti-plus" /> Add Employee
            </button>
          </div>
        </div>

        {/* Filter bar */}
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'center', padding: '12px 18px', borderBottom: '1px solid var(--border)' }}>
          <i className="ti ti-filter" style={{ color: 'var(--text2)', fontSize: 14 }} />
          {[
            { value: fDept,     set: setFDept,     all: 'All departments', opts: departments },
            { value: fRole,     set: setFRole,     all: 'All roles',       opts: roles },
            { value: fLocation, set: setFLocation, all: 'All locations',   opts: locations },
            { value: fStatus,   set: setFStatus,   all: 'All statuses',    opts: statuses },
          ].map((f, i) => (
            <select key={i} value={f.value} onChange={e => f.set(e.target.value)}
              style={{ width: 'auto', padding: '7px 12px', fontSize: 12, minHeight: 32 }}>
              <option value="ALL">{f.all}</option>
              {f.opts.map(o => <option key={o} value={o}>{o}</option>)}
            </select>
          ))}
          {activeFilters > 0 && (
            <button className="btn btn-ghost" style={{ fontSize: 11 }}
              onClick={() => { setFDept('ALL'); setFRole('ALL'); setFLocation('ALL'); setFStatus('ALL'); }}>
              <i className="ti ti-x" /> Clear ({activeFilters})
            </button>
          )}
        </div>

        {error && <div className="field-error" style={{ margin: '12px 18px' }}>{error}</div>}

        <table className='tb-main'>
          <colgroup>
            <col style={{ width: '19%' }} />
            <col style={{ width: '17%' }} />
            <col style={{ width: '12%' }} />
            <col style={{ width: '13%' }} />
            <col style={{ width: '10%' }} />
            <col style={{ width: '15%' }} />
            <col />
            <col style={{ width: '52px' }} />
          </colgroup>
          <thead>
            <tr>
              {[
                { label: 'Name',       field: 'full_name'      },
                { label: 'Email',      field: 'email'          },
                { label: 'Department', field: 'department'     },
                { label: 'Role',       field: 'job_title'      },
                { label: 'Location',   field: 'work_location'  },
                { label: 'Device',     field: 'device'         },
                { label: 'Status',     field: 'status'         },
              ].map(({ label, field }) => (
                <th key={field} onClick={() => toggleSort(field)} style={{ cursor: 'pointer', userSelect: 'none' }}>
                  {label}
                  {sort.field === field
                    ? <i className={`ti ti-arrow-${sort.dir === 'asc' ? 'up' : 'down'}`} style={{ marginLeft: 4, fontSize: 10 }} />
                    : <i className="ti ti-arrows-sort" style={{ marginLeft: 4, fontSize: 10, opacity: 0.4 }} />}
                </th>
              ))}
              <th className="th-actions"></th>
            </tr>
          </thead>
          <tbody className='tb-body'>
            {viewLoading && <tr><td colSpan={8} className="empty-row">Loading…</td></tr>}
            {!viewLoading && sorted.length === 0 && <tr><td colSpan={8} className="empty-row">{showOffboarded ? 'No offboarded employees.' : 'No employees found.'}</td></tr>}
            {sorted.map(emp => (
              <tr key={emp.id}
                onClick={() => { if (!showOffboarded) navigate(`/employees/${emp.id}`); }}
                style={{ opacity: emp.status === 'OFFBOARDED' ? 0.55 : 1, cursor: showOffboarded ? 'default' : 'pointer' }}
              >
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
                  {emp.work_location
                    ? <span className="chip"><i className="ti ti-map-pin" style={{ fontSize: 10 }} /> {emp.work_location}</span>
                    : <span style={{ color: 'var(--text2)' }}>—</span>}
                </td>
                <td>
                  {(() => {
                    const devs = devicesFor(emp.id);
                    if (!devs.length) return <span style={{ color: 'var(--text2)' }}>—</span>;
                    return (
                      <span style={{ display: 'inline-flex', flexWrap: 'wrap', gap: 4 }}>
                        {devs.slice(0, 2).map(d => {
                          const retired = d.status === 'RETIRED';
                          return (
                            <span key={d.id} className="chip" style={{ textDecoration: retired ? 'line-through' : 'none', opacity: retired ? 0.6 : 1 }}>
                              <i className="ti ti-device-laptop" style={{ fontSize: 10 }} /> {d.name}
                            </span>
                          );
                        })}
                        {devs.length > 2 && <span className="chip" style={{ opacity: 0.7 }}>+{devs.length - 2}</span>}
                      </span>
                    );
                  })()}
                </td>
                <td onClick={e => e.stopPropagation()}>
                  {showOffboarded
                    ? <Badge value={emp.status} />
                    : <ActionMenu
                        trigger={<span style={{ cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 3 }}><Badge value={emp.status} /><i className="ti ti-chevron-down" style={{ fontSize: 11, color: 'var(--text2)' }} /></span>}
                        items={STATUS_OPTIONS.filter(s => s.value !== emp.status).map(s => ({
                          label: `Set ${s.value}`,
                          icon: s.icon,
                          danger: s.value === 'OFFBOARDED',
                          onClick: () => handleStatusChange(emp, s.value),
                        }))}
                      />}
                </td>
                <td className="td-actions" onClick={e => e.stopPropagation()}>
                  {!showOffboarded && (
                    <ActionMenu items={[
                      { label: 'Devices',  icon: 'ti-qrcode',      onClick: () => openDevices(emp) },
                      { label: 'History',  icon: 'ti-history',     onClick: () => openHistory(emp) },
                      { label: 'Invite to portal', icon: 'ti-mail-forward', onClick: () => handleInvite(emp) },
                      { label: 'Edit',     icon: 'ti-pencil',      onClick: () => openEdit(emp) },
                      { divider: true },
                      { label: 'Delete',   icon: 'ti-trash',       onClick: () => openDelete(emp), danger: true },
                    ]} />
                  )}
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

            <div className="form-group">
              <label>Start Date</label>
              <input type="date" value={form.start_date} onChange={e => setForm(f => ({ ...f, start_date: e.target.value }))} />
            </div>

            <div className="form-group">
              <label>Work Location</label>
              <select value={form.work_location} onChange={e => setForm(f => ({ ...f, work_location: e.target.value }))}>
                <option value="">— Not set —</option>
                {LOCATIONS.map(l => <option key={l}>{l}</option>)}
              </select>
            </div>

            {modal === 'create' && (
              <p style={{ fontSize: 11, color: 'var(--text2)', margin: '2px 0 8px', textTransform: 'none', letterSpacing: 0, lineHeight: 1.5 }}>
                <i className="ti ti-info-circle" style={{ marginRight: 4 }} />
                After creating the employee, assign a device from <strong>Assets → Assign</strong> (or via <strong>Lifecycle → Onboard</strong>).
              </p>
            )}

            {modal === 'edit' && (
              <div className="form-group">
                <label>Status</label>
                <select value={form.status} onChange={e => setForm(f => ({ ...f, status: e.target.value }))}>
                  <option>ACTIVE</option><option>INACTIVE</option><option>OFFBOARDING</option><option>OFFBOARDED</option>
                </select>
              </div>
            )}

            {modal === 'edit' ? (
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
                <p style={{ fontSize: 11, color: 'var(--text2)', marginTop: 6, textTransform: 'none', letterSpacing: 0 }}>
                  Manage individual tool access here. Bulk assignment happens during onboarding.
                </p>
              </div>
            ) : (
              <p style={{ fontSize: 11, color: 'var(--text2)', marginTop: 4, textTransform: 'none', letterSpacing: 0, lineHeight: 1.5 }}>
                <i className="ti ti-info-circle" style={{ marginRight: 4 }} />
                Assign tools from <strong>Tools &amp; Apps → Assign Seat</strong>, the employee's <strong>Edit</strong> screen, or during <strong>Lifecycle → Onboard</strong>.
              </p>
            )}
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

      {/* Devices + QR codes modal */}
      {modal === 'devices' && devicesEmp && (() => {
        const empAssets    = (assets ?? []).filter(a => a.assigned_to === devicesEmp.id && a.status !== 'RETIRED');
        const retiredAssets = (assets ?? []).filter(a => a.assigned_to === devicesEmp.id && a.status === 'RETIRED');
        return (
          <Modal title={`Devices — ${devicesEmp.full_name}`} onClose={close}>
            <div className="modal-body">
              {empAssets.length === 0 && retiredAssets.length > 0 && (
                <div style={{ background: '#fef3c7', border: '1px solid #fcd34d', borderRadius: 8, padding: '10px 12px', marginBottom: 16, fontSize: 12, color: '#92400e', lineHeight: 1.5 }}>
                  <i className="ti ti-alert-triangle" style={{ marginRight: 6 }} />
                  <strong>{retiredAssets.length} device{retiredAssets.length > 1 ? 's were' : ' was'} retired</strong> and {retiredAssets.length > 1 ? 'are' : 'is'} awaiting replacement — still shown here until a new device is assigned:
                  <div style={{ marginTop: 6, display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                    {retiredAssets.map(a => (
                      <span key={a.id} className="chip" style={{ fontSize: 10, textDecoration: 'line-through', opacity: 0.8 }}>
                        {a.name}{a.retired_at ? ` · retired ${new Date(a.retired_at).toLocaleDateString()}` : ''}
                      </span>
                    ))}
                  </div>
                </div>
              )}
              {empAssets.length === 0 ? (
                <div style={{ textAlign: 'center', padding: '24px 0', color: 'var(--text2)', fontSize: 13 }}>
                  <i className="ti ti-package-off" style={{ fontSize: 28, display: 'block', marginBottom: 8 }} />
                  No devices currently assigned to this employee.<br />
                  <span style={{ fontSize: 11 }}>Use <strong>Lifecycle → Onboard</strong> to assign devices.</span>
                </div>
              ) : empAssets.map(a => (
                <div key={a.id} style={{ display: 'flex', alignItems: 'center', gap: 16, padding: '14px 0', borderBottom: '1px solid var(--border)' }}>
                  {/* Real QR */}
                  <a href={`/device/${a.id}`} target="_blank" rel="noopener noreferrer" title="Open device page">
                    <img
                      src={`${API_BASE}/api/public/asset/${a.id}/qr.png`}
                      alt="QR"
                      style={{ width: 72, height: 72, borderRadius: 6, border: '1px solid var(--border)', display: 'block' }}
                    />
                  </a>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontWeight: 700, fontSize: 13, color: 'var(--text1)', marginBottom: 2 }}>{a.name}</div>
                    {a.model && <div style={{ fontSize: 11, color: 'var(--text2)', marginBottom: 4 }}>{a.model}</div>}
                    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                      <span className="chip" style={{ fontSize: 10 }}>{a.asset_type}</span>
                      {a.serial_number && <span style={{ fontSize: 10, fontFamily: "'IBM Plex Mono',monospace", color: 'var(--text2)' }}>{a.serial_number}</span>}
                      {a.location && <span style={{ fontSize: 10, color: 'var(--text2)' }}>{a.location}</span>}
                    </div>
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 6, alignItems: 'flex-end' }}>
                    <a
                      href={`${API_BASE}/api/public/asset/${a.id}/qr.png`}
                      download={`${a.name.replace(/\s+/g,'-')}-qr.png`}
                      className="action-btn"
                      style={{ fontSize: 11, textDecoration: 'none' }}
                    >
                      <i className="ti ti-download" /> QR
                    </a>
                    <a
                      href={`/device/${a.id}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="action-btn"
                      style={{ fontSize: 11, textDecoration: 'none' }}
                    >
                      <i className="ti ti-external-link" />
                    </a>
                  </div>
                </div>
              ))}
            </div>
            <div className="modal-footer">
              <button className="btn btn-ghost" onClick={close}>Close</button>
            </div>
          </Modal>
        );
      })()}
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
