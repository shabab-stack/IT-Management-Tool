import { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import * as api from '../../api/employees.js';
import { list as listTools } from '../../api/tools.js';
import { list as listAssets } from '../../api/assets.js';
import { inviteEmployee } from '../../api/auth.js';
import Badge from '../../components/common/Badge.jsx';
import Modal from '../../components/common/Modal.jsx';
import { useConfirm } from '../../components/common/ConfirmProvider.jsx';

const DEPARTMENTS  = ['Engineering', 'Design', 'Product', 'Marketing', 'Sales', 'Operations', 'Finance', 'IT', 'HR', 'Legal'];
const LOCATIONS    = ['London', 'Dubai', 'Budapest', 'Lahore', 'Remote'];

function InfoRow({ label, value }) {
  if (!value) return null;
  return (
    <div style={{ display: 'flex', gap: 12, padding: '8px 0', borderBottom: '1px solid var(--border)' }}>
      <div style={{ width: 130, fontSize: 11, fontWeight: 700, color: 'var(--text2)', textTransform: 'uppercase', letterSpacing: '.5px', flexShrink: 0, paddingTop: 1 }}>{label}</div>
      <div style={{ fontSize: 13, color: 'var(--text1)' }}>{value}</div>
    </div>
  );
}

export default function EmployeeProfilePage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const confirm = useConfirm();

  const [emp, setEmp]         = useState(null);
  const [hist, setHist]       = useState(null);
  const [allTools, setAllTools] = useState([]);
  const [allAssets, setAllAssets] = useState([]);
  const [loading, setLoading] = useState(true);
  const [err, setErr]         = useState(null);

  const [editOpen,   setEditOpen]   = useState(false);
  const [form,       setForm]       = useState(null);
  const [saving,     setSaving]     = useState(false);
  const [formError,  setFormError]  = useState('');

  useEffect(() => {
    Promise.all([api.getById(id), api.history(id), listTools(), listAssets()])
      .then(([employee, history, tools, assets]) => {
        setEmp(employee);
        setHist(history);
        setAllTools(tools ?? []);
        setAllAssets(assets ?? []);
      })
      .catch(e => setErr(e.message))
      .finally(() => setLoading(false));
  }, [id]);

  function openEdit() {
    const parts = (emp.full_name ?? '').trim().split(/\s+/);
    setForm({
      first_name:     emp.first_name || parts[0] || '',
      last_name:      emp.last_name  || parts.slice(1).join(' ') || '',
      email:          emp.email,
      department:     emp.department ?? 'Engineering',
      job_title:      emp.job_title  ?? '',
      start_date:     emp.start_date ? emp.start_date.slice(0, 10) : '',
      work_location:  emp.work_location ?? '',
      tool_ids:       Array.isArray(emp.tool_ids) ? emp.tool_ids.filter(Boolean) : [],
      status:         emp.status,
    });
    setFormError('');
    setEditOpen(true);
  }

  function toggleTool(toolId) {
    setForm(f => ({ ...f, tool_ids: f.tool_ids.includes(toolId) ? f.tool_ids.filter(x => x !== toolId) : [...f.tool_ids, toolId] }));
  }

  async function handleSave() {
    setSaving(true); setFormError('');
    try {
      const updated = await api.update(id, { ...form, work_location: form.work_location || null });
      setEmp(e => ({ ...e, ...updated, tool_ids: form.tool_ids }));
      setEditOpen(false);
    } catch (e) { setFormError(e.message); }
    finally { setSaving(false); }
  }

  async function handleInvite() {
    const ok = await confirm({ title: 'Send portal invite', message: `Send a portal invite to ${emp.full_name} (${emp.email})?`, confirmLabel: 'Send invite' });
    if (!ok) return;
    try { await inviteEmployee(emp.id); alert(`Invite sent to ${emp.email}.`); }
    catch (e) { alert(e.message); }
  }

  if (loading) return <div style={{ padding: 32, color: 'var(--text2)' }}>Loading…</div>;
  if (err)     return <div style={{ padding: 32, color: '#b91c1c' }}>{err}</div>;
  if (!emp)    return null;

  const initials = emp.full_name
    ? emp.full_name.split(' ').map(w => w[0]).slice(0, 2).join('').toUpperCase()
    : (emp.email?.[0] ?? '?').toUpperCase();

  const assignedTools = allTools.filter(t => (emp.tool_ids ?? []).includes(t.id));
  const currentAssets = allAssets.filter(a => a.assigned_to === emp.id && a.status !== 'RETIRED');
  // A device retired while still assigned to this person keeps showing (crossed out)
  // until they're reassigned a working device — then it drops off.
  const retiredHeld   = allAssets.filter(a => a.assigned_to === emp.id && a.status === 'RETIRED');
  const shownRetired  = currentAssets.length === 0 ? retiredHeld : [];
  const deviceList    = [...currentAssets, ...shownRetired];
  const activeTools   = allTools.filter(t => !t.is_deprecated);

  const recentTickets = (hist?.tickets ?? []).slice(0, 5);

  // Merge device + tool assignments into one chronological log: each grant is an event,
  // and each return/revoke is another, newest first — "at this time they got X, then Y…".
  const assignmentLog = [
    ...(hist?.assets ?? []).flatMap(a => [
      { at: a.assigned_at,   kind: 'device', action: 'assigned', name: a.name, sub: a.asset_type },
      ...(a.unassigned_at ? [{ at: a.unassigned_at, kind: 'device', action: 'returned', name: a.name, sub: a.asset_type }] : []),
    ]),
    ...(hist?.tools ?? []).flatMap(t => [
      { at: t.assigned_at, kind: 'tool', action: 'granted', name: t.name },
      ...(t.revoked_at ? [{ at: t.revoked_at, kind: 'tool', action: 'revoked', name: t.name }] : []),
    ]),
  ]
    .filter(e => e.at)
    .sort((x, y) => new Date(y.at) - new Date(x.at));

  const LOG_META = {
    assigned: { verb: 'Assigned device',      icon: 'ti-device-laptop',  color: 'var(--primary)' },
    returned: { verb: 'Returned device',      icon: 'ti-arrow-back-up',  color: 'var(--text2)' },
    granted:  { verb: 'Granted access to',    icon: 'ti-apps',           color: 'var(--primary)' },
    revoked:  { verb: 'Revoked access to',    icon: 'ti-ban',            color: 'var(--text2)' },
  };

  return (
    <div style={{ maxWidth: 900, margin: '0 auto' }}>

      {/* Top bar */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 20 }}>
        <button className="btn btn-ghost" onClick={() => navigate('/employees')} style={{ gap: 6 }}>
          <i className="ti ti-arrow-left" /> Back to Employees
        </button>
        <div style={{ display: 'flex', gap: 8 }}>
          <button className="btn btn-ghost" onClick={handleInvite}>
            <i className="ti ti-mail-forward" /> Send Portal Invite
          </button>
          <button className="btn btn-primary" onClick={openEdit}>
            <i className="ti ti-pencil" /> Edit Employee
          </button>
        </div>
      </div>

      {/* Profile header */}
      <div className="section" style={{ marginBottom: 16 }}>
        <div style={{ padding: '24px', display: 'flex', alignItems: 'flex-start', gap: 20 }}>
          <div style={{
            width: 72, height: 72, borderRadius: '50%', flexShrink: 0,
            background: 'var(--primary)', color: '#fff',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            fontSize: 26, fontWeight: 800,
          }}>
            {initials}
          </div>
          <div style={{ flex: 1 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
              <div style={{ fontSize: 20, fontWeight: 700, color: 'var(--text1)' }}>{emp.full_name}</div>
              <Badge value={emp.status} />
            </div>
            {emp.job_title && (
              <div style={{ fontSize: 13, color: 'var(--text2)', marginTop: 3 }}>{emp.job_title}</div>
            )}
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 10 }}>
              {emp.department && <span className="chip"><i className="ti ti-building" style={{ fontSize: 11 }} /> {emp.department}</span>}
              {emp.work_location && <span className="chip"><i className={`ti ${emp.work_location === 'Remote' ? 'ti-home' : 'ti-map-pin'}`} style={{ fontSize: 11 }} /> {emp.work_location}</span>}
              {emp.start_date && <span className="chip"><i className="ti ti-calendar" style={{ fontSize: 11 }} /> Started {emp.start_date.slice(0, 10)}</span>}
            </div>
          </div>
        </div>
      </div>

      {/* Two-column layout */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16, marginBottom: 16 }}>

        {/* Contact & details */}
        <div className="section">
          <div className="section-header">
            <i className="ti ti-user" style={{ color: 'var(--primary)', fontSize: 15 }} />
            <div className="section-title">Contact & Details</div>
          </div>
          <div style={{ padding: '0 20px 16px' }}>
            <InfoRow label="Email"          value={<a href={`mailto:${emp.email}`} style={{ color: 'var(--primary)', textDecoration: 'none' }}>{emp.email}</a>} />
            <InfoRow label="Phone"          value={emp.phone ?? null} />
            <InfoRow label="Preferred Name" value={emp.preferred_name ?? null} />
            <InfoRow label="Department"     value={emp.department ?? null} />
            <InfoRow label="Job Title"      value={emp.job_title ?? null} />
            <InfoRow label="Work Location"  value={emp.work_location ?? null} />
            <InfoRow label="Start Date"     value={emp.start_date ? emp.start_date.slice(0, 10) : null} />
          </div>
        </div>

        {/* Assigned devices */}
        <div className="section">
          <div className="section-header">
            <i className="ti ti-device-laptop" style={{ color: 'var(--primary)', fontSize: 15 }} />
            <div className="section-title">Assigned Devices</div>
            <div className="section-sub">{currentAssets.length} active{shownRetired.length ? ` · ${shownRetired.length} retired` : ''}</div>
          </div>
          <div style={{ padding: '0 20px 16px' }}>
            {deviceList.length === 0 ? (
              <div style={{ color: 'var(--text2)', fontSize: 13, padding: '12px 0' }}>No devices assigned.</div>
            ) : deviceList.map(a => {
              const retired = a.status === 'RETIRED';
              return (
                <div key={a.id} style={{ padding: '10px 0', borderBottom: '1px solid var(--border)', opacity: retired ? 0.6 : 1 }}>
                  <div style={{ fontWeight: 600, fontSize: 13, textDecoration: retired ? 'line-through' : 'none' }}>{a.name}</div>
                  {a.model && <div style={{ fontSize: 11, color: 'var(--text2)', marginTop: 2, textDecoration: retired ? 'line-through' : 'none' }}>{a.model}</div>}
                  <div style={{ display: 'flex', gap: 6, marginTop: 6, flexWrap: 'wrap', alignItems: 'center' }}>
                    <span className="chip" style={{ fontSize: 10 }}>{a.asset_type}</span>
                    <Badge value={a.status} />
                    {retired && <span style={{ fontSize: 10, fontWeight: 700, color: '#991b1b' }}>Awaiting replacement</span>}
                    {a.serial_number && <span style={{ fontSize: 10, fontFamily: "'IBM Plex Mono',monospace", color: 'var(--text2)', alignSelf: 'center' }}>{a.serial_number}</span>}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Tool access */}
      <div className="section" style={{ marginBottom: 16 }}>
        <div className="section-header">
          <i className="ti ti-apps" style={{ color: 'var(--primary)', fontSize: 15 }} />
          <div className="section-title">Tool Access</div>
          <div className="section-sub">{assignedTools.length} assigned</div>
          <div className="section-actions">
            <button className="btn btn-ghost" style={{ fontSize: 12 }} onClick={() => navigate('/access-control')}>
              <i className="ti ti-shield-lock" /> Manage in Access Control
            </button>
          </div>
        </div>
        <div style={{ padding: '12px 20px 16px', display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          {assignedTools.length === 0
            ? <span style={{ color: 'var(--text2)', fontSize: 13 }}>No tools assigned.</span>
            : assignedTools.map(t => (
                <span key={t.id} className="chip">
                  <i className="ti ti-app-window" style={{ fontSize: 11 }} /> {t.name}
                </span>
              ))}
        </div>
      </div>

      {/* Recent tickets */}
      <div className="section">
        <div className="section-header">
          <i className="ti ti-ticket" style={{ color: 'var(--primary)', fontSize: 15 }} />
          <div className="section-title">Recent Tickets</div>
          <div className="section-sub">{hist?.tickets.length ?? 0} total</div>
        </div>
        <div style={{ padding: '0 20px 16px' }}>
          {recentTickets.length === 0 ? (
            <div style={{ color: 'var(--text2)', fontSize: 13, padding: '12px 0' }}>No tickets on record.</div>
          ) : recentTickets.map(t => (
            <div key={t.id} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '9px 0', borderBottom: '1px solid var(--border)' }}>
              <div>
                <div style={{ fontSize: 13, fontWeight: 500 }}>{t.title}</div>
                <div style={{ fontSize: 11, color: 'var(--text2)', marginTop: 2 }}>{new Date(t.created_at).toLocaleDateString()}</div>
              </div>
              <Badge value={t.status} />
            </div>
          ))}
        </div>
      </div>

      {/* Assignment log — chronological device + tool history */}
      <div className="section">
        <div className="section-header">
          <i className="ti ti-history" style={{ color: 'var(--primary)', fontSize: 15 }} />
          <div className="section-title">Assignment Log</div>
          <div className="section-sub">Devices & tools over time</div>
        </div>
        <div style={{ padding: '8px 20px 18px' }}>
          {assignmentLog.length === 0 ? (
            <div style={{ color: 'var(--text2)', fontSize: 13, padding: '12px 0' }}>No device or tool assignments on record.</div>
          ) : assignmentLog.map((e, i) => {
            const m = LOG_META[e.action];
            const fmt = new Date(e.at).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
            const muted = e.action === 'returned' || e.action === 'revoked';
            return (
              <div key={i} style={{ display: 'flex', gap: 12, alignItems: 'flex-start', padding: '10px 0', borderBottom: i < assignmentLog.length - 1 ? '1px solid var(--border)' : 'none' }}>
                <div style={{ width: 30, height: 30, borderRadius: '50%', flexShrink: 0, background: muted ? 'var(--border)' : 'var(--primary)', color: muted ? 'var(--text2)' : '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  <i className={`ti ${m.icon}`} style={{ fontSize: 14 }} />
                </div>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontSize: 13 }}>
                    <span style={{ color: 'var(--text2)' }}>{m.verb} </span>
                    <span style={{ fontWeight: 700 }}>{e.name}</span>
                    {e.sub && <span style={{ fontSize: 11, color: 'var(--text2)' }}> · {e.sub}</span>}
                  </div>
                  <div style={{ fontSize: 11, color: 'var(--text2)', marginTop: 2, fontFamily: "'IBM Plex Mono',monospace" }}>{fmt}</div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Edit modal */}
      {editOpen && form && (
        <Modal title="Edit Employee" onClose={() => setEditOpen(false)}>
          <div className="modal-body">
            {formError && <div className="field-error" style={{ marginBottom: 14 }}>{formError}</div>}

            <div className="form-row">
              <div className="form-group">
                <label>First Name</label>
                <input value={form.first_name} onChange={e => setForm(f => ({ ...f, first_name: e.target.value }))} />
              </div>
              <div className="form-group">
                <label>Last Name</label>
                <input value={form.last_name} onChange={e => setForm(f => ({ ...f, last_name: e.target.value }))} />
              </div>
            </div>

            <div className="form-group">
              <label>Work Email</label>
              <input type="email" value={form.email} onChange={e => setForm(f => ({ ...f, email: e.target.value }))} />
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
                <input value={form.job_title} onChange={e => setForm(f => ({ ...f, job_title: e.target.value }))} />
              </div>
            </div>

            <div className="form-group">
              <label>Start Date</label>
              <input type="date" value={form.start_date} onChange={e => setForm(f => ({ ...f, start_date: e.target.value }))} />
            </div>

            <div className="form-row">
              <div className="form-group">
                <label>Work Location</label>
                <select value={form.work_location} onChange={e => setForm(f => ({ ...f, work_location: e.target.value }))}>
                  <option value="">— Not set —</option>
                  {LOCATIONS.map(l => <option key={l}>{l}</option>)}
                </select>
              </div>
              <div className="form-group">
                <label>Status</label>
                <select value={form.status} onChange={e => setForm(f => ({ ...f, status: e.target.value }))}>
                  <option>ACTIVE</option><option>INACTIVE</option><option>OFFBOARDING</option><option>OFFBOARDED</option>
                </select>
              </div>
            </div>

            <div className="form-group">
              <label>Tool Access</label>
              <div className="tool-pills" style={{ marginTop: 4 }}>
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
            <button className="btn btn-ghost" onClick={() => setEditOpen(false)}>Cancel</button>
            <button className="btn btn-primary" onClick={handleSave} disabled={saving}>
              {saving ? 'Saving…' : 'Save Changes'}
            </button>
          </div>
        </Modal>
      )}
    </div>
  );
}
