import { useState, useMemo } from 'react';
import { useAsync } from '../../hooks/useAsync.js';
import * as api from '../../api/lifecycle.js';
import { list as listEmployees } from '../../api/employees.js';
import { list as listAssets } from '../../api/assets.js';
import { list as listTools } from '../../api/tools.js';
import Modal from '../../components/common/Modal.jsx';
import Badge from '../../components/common/Badge.jsx';
import ActionMenu from '../../components/common/ActionMenu.jsx';
import { useConfirm } from '../../components/common/ConfirmProvider.jsx';

export default function LifecyclePage() {
  const { data: events, loading, error, reload } = useAsync(api.listEvents);
  const { data: employees } = useAsync(listEmployees);
  const { data: assets }    = useAsync(listAssets);
  const { data: tools }     = useAsync(listTools);

  const confirm = useConfirm();
  const [modal, setModal]         = useState(null);
  const [detail, setDetail]       = useState(null);
  const [empId, setEmpId]         = useState('');
  const [assetIds, setAssetIds]   = useState([]);
  const [toolIds, setToolIds]     = useState([]);
  const [confirmText, setConfirmText] = useState('');   // type-to-confirm for offboard
  const [saving, setSaving]       = useState(false);
  const [formError, setFormError] = useState('');
  const [evtSearch, setEvtSearch] = useState('');
  const [evtType, setEvtType]     = useState('ALL'); // ALL | ONBOARD | OFFBOARD

  // Collapse the old STARTED + COMPLETE pairs into a single row per action.
  const collapsedEvents = useMemo(() => (events ?? []).filter(e => !(e.event_type ?? '').endsWith('_STARTED')), [events]);
  const filteredEvents = useMemo(() => collapsedEvents.filter(e => {
    const matchType = evtType === 'ALL' || (e.event_type ?? '').startsWith(evtType);
    const q = evtSearch.trim().toLowerCase();
    const matchQ = !q || `${e.employee_name ?? ''} ${e.employee_email ?? ''}`.toLowerCase().includes(q);
    return matchType && matchQ;
  }), [collapsedEvents, evtType, evtSearch]);

  const assetMap = useMemo(() => Object.fromEntries((assets ?? []).map(a => [a.id, a])), [assets]);
  const toolMap  = useMemo(() => Object.fromEntries((tools  ?? []).map(t => [t.id, t])), [tools]);
  const parsePayload = (p) => p ? (typeof p === 'string' ? JSON.parse(p) : p) : {};

  function openOnboard()  { setEmpId(''); setAssetIds([]); setToolIds([]); setFormError(''); setModal('onboard'); }
  function openOffboard() { setEmpId(''); setConfirmText(''); setFormError(''); setModal('offboard'); }
  function openDetail(e)  { setDetail(e); setModal('detail'); }
  function close() { setModal(null); setDetail(null); }

  function toggleId(id, list, setter) {
    setter(list.includes(id) ? list.filter(x => x !== id) : [...list, id]);
  }

  async function handleOnboard() {
    if (!empId) { setFormError('Select an employee.'); return; }
    const emp = (employees ?? []).find(e => e.id === empId);
    // Show the totals they'll end up with (existing + newly selected), so the count
    // isn't misleading when tools/devices were already granted before onboarding.
    const existingDevices = (assets ?? []).filter(a => a.assigned_to === empId && a.status !== 'RETIRED').length;
    const existingTools   = (emp?.tool_ids ?? []).filter(Boolean).length;
    const totalDevices = existingDevices + assetIds.length;
    const totalTools   = existingTools + toolIds.length;
    const ok = await confirm({
      title: 'Confirm onboarding',
      message: `Onboard ${emp?.full_name ?? 'this employee'}? They'll have ${totalDevices} device(s) and ${totalTools} tool(s).`,
      confirmLabel: 'Onboard',
    });
    if (!ok) return;
    setSaving(true); setFormError('');
    try { await api.onboard({ employee_id: empId, asset_ids: assetIds, tool_ids: toolIds }); reload(); close(); }
    catch (e) { setFormError(e.message); }
    finally { setSaving(false); }
  }

  async function handleOffboard() {
    if (!empId) { setFormError('Select an employee.'); return; }
    setSaving(true); setFormError('');
    try { await api.offboard({ employee_id: empId }); reload(); close(); }
    catch (e) { setFormError(e.message); }
    finally { setSaving(false); }
  }

  const availableAssets = (assets ?? []).filter(a => a.status === 'AVAILABLE');
  const activeTools     = (tools ?? []).filter(t => !t.is_deprecated);
  const activeEmps      = (employees ?? []).filter(e => e.status === 'ACTIVE');
  // New hires are created INACTIVE — these are the ones to onboard (onboarding activates them).
  const onboardableEmps = (employees ?? []).filter(e => e.status === 'INACTIVE');

  const LIFECYCLE_STEPS = [
    { n: '01', title: 'Procure & Register',   desc: 'Create asset ID, vendor record, purchase cost, warranty and expected lifecycle.' },
    { n: '02', title: 'QR Tag & Verify',      desc: 'Generate QR code, print label and attach before deployment.' },
    { n: '03', title: 'Assign on Onboarding', desc: 'Select employee, location, manager, required tools and delivery checklist.' },
    { n: '04', title: 'Sign Asset Contract',  desc: 'Automatic email for e-signature with device details and return policy.' },
    { n: '05', title: 'Offboard & Recover',   desc: 'Revoke access, collect asset, verify condition, wipe and reassign.' },
  ];

  const ONBOARD_STEPS = [
    { step: 'Create MS365 user + license',     owner: 'IT',                  sla: 'Before day 1',    status: 'Automated' },
    { step: 'Assign laptop and peripherals',   owner: 'IT / Local office',   sla: 'Before day 1',    status: 'Automated' },
    { step: 'Send asset agreement email',      owner: 'System',              sla: 'Immediate',       status: 'E-sign' },
    { step: 'Provision tools by role',         owner: 'System + managers',   sla: '4 business hours',status: 'Approval required' },
    { step: 'Validate access and device health', owner: 'IT',                sla: 'End of day 1',    status: 'Checklist' },
  ];

  const OFFBOARD_CONTROLS = [
    { control: 'Disable sign-in',        purpose: 'Stop account access',   evidence: 'MS365 audit log' },
    { control: 'Revoke sessions',        purpose: 'Remove active tokens',  evidence: 'Identity log' },
    { control: 'Remove app/tool access', purpose: 'License recovery',      evidence: 'Access matrix delta' },
    { control: 'Recover assets',         purpose: 'Physical inventory',    evidence: 'QR scan + condition photo' },
    { control: 'Wipe or reassign device',purpose: 'Data protection',       evidence: 'MDM wipe certificate' },
  ];

  const STATUS_PILL = {
    'Automated':        { background: '#ede9fe', color: '#5b21b6' },
    'E-sign':           { background: '#dbeafe', color: '#1d4ed8' },
    'Approval required':{ background: '#fef3c7', color: '#92400e' },
    'Checklist':        { background: '#d1fae5', color: '#065f46' },
  };

  return (
    <div>
      {/* ── Lifecycle overview ── */}
      <div className="section" style={{ marginBottom: 16 }}>
        <div style={{ padding: '18px 20px 14px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 6 }}>
            <i className="ti ti-route" style={{ color: 'var(--primary)', fontSize: 18 }} />
            <div style={{ fontSize: 14, fontWeight: 700 }}>Standard IT Lifecycle Across 5 Locations</div>
          </div>
          <div style={{ fontSize: 12, color: 'var(--text2)', fontFamily: "'IBM Plex Mono',monospace" }}>
            Procure → tag → assign → sign → monitor → recover → wipe/reuse
          </div>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, 1fr)', gap: 12, padding: '0 20px 20px' }}>
          {LIFECYCLE_STEPS.map((s) => (
            <div key={s.n} style={{ background: 'var(--bg2)', border: '1px solid var(--border)', borderRadius: 10, padding: '14px 16px' }}>
              <div style={{ width: 28, height: 28, borderRadius: '50%', background: 'var(--black)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 10, fontWeight: 800, color: '#fff', marginBottom: 10 }}>{s.n}</div>
              <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--text1)', marginBottom: 6 }}>{s.title}</div>
              <div style={{ fontSize: 11, color: 'var(--text2)', lineHeight: 1.5 }}>{s.desc}</div>
            </div>
          ))}
        </div>
      </div>

      {/* ── Onboarding + Offboarding reference ── */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16, marginBottom: 16 }}>
        {/* Onboarding */}
        <div className="section">
          <div className="section-header">
            <i className="ti ti-user-plus" style={{ color: 'var(--primary)', fontSize: 15 }} />
            <div className="section-title">Onboarding Automation</div>
          </div>
          <table>
            <thead>
              <tr>
                {['Step', 'Owner', 'SLA', 'Status'].map(h => <th key={h}>{h}</th>)}
              </tr>
            </thead>
            <tbody>
              {ONBOARD_STEPS.map((s, i) => (
                <tr key={i}>
                  <td style={{ fontSize: 12 }}>{s.step}</td>
                  <td style={{ fontSize: 11, color: 'var(--text2)' }}>{s.owner}</td>
                  <td style={{ fontSize: 11, color: 'var(--text2)', fontFamily: "'IBM Plex Mono',monospace" }}>{s.sla}</td>
                  <td><span className="badge" style={{ fontSize: 10, ...(STATUS_PILL[s.status] ?? {}) }}>{s.status}</span></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Offboarding */}
        <div className="section">
          <div className="section-header">
            <i className="ti ti-user-minus" style={{ color: 'var(--primary)', fontSize: 15 }} />
            <div className="section-title">Offboarding Controls</div>
          </div>
          <table>
            <thead>
              <tr>
                {['Control', 'Purpose', 'Evidence'].map(h => <th key={h}>{h}</th>)}
              </tr>
            </thead>
            <tbody>
              {OFFBOARD_CONTROLS.map((c, i) => (
                <tr key={i}>
                  <td style={{ fontSize: 12, fontWeight: 600 }}>{c.control}</td>
                  <td style={{ fontSize: 11, color: 'var(--text2)' }}>{c.purpose}</td>
                  <td style={{ fontSize: 11, color: 'var(--text2)' }}>{c.evidence}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="section">
        <div className="section-header">
          <i className="ti ti-route" style={{ color: 'var(--primary)', fontSize: 16 }} />
          <div className="section-title">Lifecycle Events</div>
          <div className="section-sub">{filteredEvents.length === collapsedEvents.length ? `${filteredEvents.length} events recorded` : `${filteredEvents.length} of ${collapsedEvents.length} events`}</div>
          <div className="section-actions">
            <button className="btn btn-ghost" onClick={openOffboard}>
              <i className="ti ti-arrow-down" /> Offboard
            </button>
            <button className="btn btn-primary" onClick={openOnboard}>
              <i className="ti ti-arrow-up" /> Onboard Employee
            </button>
          </div>
        </div>

        {error && <div className="field-error" style={{ margin: '12px 18px' }}>{error}</div>}

        {/* Filter */}
        <div style={{ display: 'flex', gap: 10, padding: '12px 18px', borderBottom: '1px solid var(--border)', flexWrap: 'wrap' }}>
          <div className="search-box" style={{ flex: '1 1 220px' }}>
            <i className="ti ti-search" style={{ color: 'var(--text2)', fontSize: 14 }} />
            <input placeholder="Filter by employee…" value={evtSearch} onChange={e => setEvtSearch(e.target.value)} />
          </div>
          <select value={evtType} onChange={e => setEvtType(e.target.value)} style={{ width: 'auto', padding: '8px 12px', fontSize: 12, minHeight: 34 }}>
            <option value="ALL">All events</option>
            <option value="ONBOARD">Onboarding</option>
            <option value="OFFBOARD">Offboarding</option>
          </select>
        </div>

        <table>
          <thead>
            <tr>{['Event', 'Employee', 'Performed By', 'Details', 'Date'].map(h => <th key={h}>{h}</th>)}<th className="th-actions"></th></tr>
          </thead>
          <tbody>
            {loading && <tr><td colSpan={6} className="empty-row">Loading…</td></tr>}
            {!loading && filteredEvents.length === 0 && <tr><td colSpan={6} className="empty-row">{(events ?? []).length === 0 ? 'No lifecycle events yet.' : 'No events match your filter.'}</td></tr>}
            {filteredEvents.map(e => {
              const payload = parsePayload(e.payload);
              const empName = e.employee_name || (e.employee_id ? e.employee_id.slice(0, 8) + '…' : '—');
              return (
                <tr key={e.id} style={{ cursor: 'pointer' }} onClick={() => openDetail(e)}>
                  <td><Badge value={e.event_type} /></td>
                  <td>
                    <div className="person-cell" style={{ gap: 8 }}>
                      <div className="av" style={{ width: 26, height: 26, fontSize: 10 }}>{(empName[0] ?? '?').toUpperCase()}</div>
                      <div>
                        <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--text1)' }}>{empName}</div>
                        {e.employee_email && <div style={{ fontSize: 11, color: 'var(--text2)' }}>{e.employee_email}</div>}
                      </div>
                    </div>
                  </td>
                  <td style={{ fontSize: 12, color: 'var(--text1)' }}>{e.actor_name || (e.actor_id ? e.actor_id.slice(0, 8) + '…' : <span style={{ color: 'var(--text2)' }}>system</span>)}</td>
                  <td>
                    {payload.asset_ids?.length > 0 && <span className="chip"><i className="ti ti-package" style={{ fontSize: 10 }} /> {payload.asset_ids.length} asset{payload.asset_ids.length !== 1 ? 's' : ''}</span>}
                    {payload.tool_ids?.length  > 0 && <span className="chip"><i className="ti ti-apps" style={{ fontSize: 10 }} /> {payload.tool_ids.length} tool{payload.tool_ids.length !== 1 ? 's' : ''}</span>}
                    {!payload.asset_ids?.length && !payload.tool_ids?.length && <span style={{ fontSize: 11, color: 'var(--text2)' }}>—</span>}
                  </td>
                  <td style={{ fontFamily: "'IBM Plex Mono',monospace", fontSize: 11, color: 'var(--text2)' }}>{new Date(e.created_at).toLocaleString()}</td>
                  <td className="td-actions">
                    <ActionMenu items={[
                      { label: 'Details', icon: 'ti-eye', onClick: () => openDetail(e) },
                    ]} />
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {modal === 'onboard' && (
        <Modal title="Onboard Employee" onClose={close}>
          <div className="modal-body">
            {formError && <div className="field-error" style={{ marginBottom: 14 }}>{formError}</div>}
            <div className="form-group">
              <label>Employee *</label>
              <select value={empId} onChange={e => { setEmpId(e.target.value); setAssetIds([]); setToolIds([]); }}>
                <option value="">Select a new hire…</option>
                {onboardableEmps.map(e => <option key={e.id} value={e.id}>{e.full_name} ({e.email})</option>)}
              </select>
              {onboardableEmps.length === 0 && (
                <p style={{ fontSize: 11, color: 'var(--text2)', marginTop: 6 }}>
                  No employees awaiting onboarding. Add an employee first — new hires start inactive until onboarded.
                </p>
              )}
            </div>
            {(() => {
              const empDevices = empId ? (assets ?? []).filter(a => a.assigned_to === empId && a.status !== 'RETIRED') : [];
              const hasDevices = empDevices.length > 0;
              return (
                <div className="form-group">
                  <label>Assign Assets {hasDevices ? '(already assigned)' : '(available only)'}</label>
                  {!empId ? (
                    <div style={{ fontSize: 12, color: 'var(--text2)', padding: '10px', background: 'var(--bg3)', borderRadius: 8, border: '1px solid var(--border2)' }}>
                      Select an employee first.
                    </div>
                  ) : hasDevices ? (
                    <div style={{ fontSize: 12, color: '#92400e', background: '#fef3c7', border: '1px solid #fcd34d', borderRadius: 8, padding: '10px 12px', lineHeight: 1.5 }}>
                      <i className="ti ti-info-circle" style={{ marginRight: 6 }} />
                      This employee already has {empDevices.length} device{empDevices.length !== 1 ? 's' : ''} assigned — device selection is disabled.
                      <div style={{ marginTop: 6, display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                        {empDevices.map(a => <span key={a.id} className="chip" style={{ fontSize: 10 }}>{a.name}{a.model ? ` · ${a.model}` : ''}</span>)}
                      </div>
                      <div style={{ marginTop: 6, fontSize: 11 }}>To assign a different device, unassign their current one in <strong>Assets</strong> first.</div>
                    </div>
                  ) : (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 6, maxHeight: 140, overflowY: 'auto', padding: 10, background: 'var(--bg3)', borderRadius: 8, border: '1px solid var(--border2)' }}>
                      {availableAssets.length === 0 && <span style={{ fontSize: 12, color: 'var(--text2)' }}>No available assets.</span>}
                      {availableAssets.map(a => (
                        <label key={a.id} style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12, cursor: 'pointer', fontWeight: 400, textTransform: 'none', letterSpacing: 0, color: 'var(--text1)' }}>
                          <input type="checkbox" checked={assetIds.includes(a.id)} onChange={() => toggleId(a.id, assetIds, setAssetIds)} style={{ width: 'auto' }} />
                          {a.name} {a.model ? `(${a.model})` : ''}
                        </label>
                      ))}
                    </div>
                  )}
                </div>
              );
            })()}
            {(() => {
              const selEmp = empId ? (employees ?? []).find(e => e.id === empId) : null;
              const existingToolIds = (selEmp?.tool_ids ?? []).filter(Boolean);
              const existingTools = existingToolIds.map(id => toolMap[id]).filter(Boolean);
              return (
                <div className="form-group">
                  <label>Assign Tools</label>
                  {existingTools.length > 0 && (
                    <div style={{ fontSize: 12, color: '#92400e', background: '#fef3c7', border: '1px solid #fcd34d', borderRadius: 8, padding: '10px 12px', lineHeight: 1.5, marginBottom: 8 }}>
                      <i className="ti ti-info-circle" style={{ marginRight: 6 }} />
                      This employee already has {existingTools.length} tool{existingTools.length !== 1 ? 's' : ''}:
                      <div style={{ marginTop: 6, display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                        {existingTools.map(t => <span key={t.id} className="chip" style={{ fontSize: 10 }}>{t.name}</span>)}
                      </div>
                      <div style={{ marginTop: 6, fontSize: 11 }}>You can still add more below.</div>
                    </div>
                  )}
                  <div className="tool-pills" style={{ marginTop: 4 }}>
                    {activeTools.length === 0 && <span style={{ fontSize: 12, color: 'var(--text2)' }}>No active tools.</span>}
                    {activeTools.map(t => {
                      const already = existingToolIds.includes(t.id);
                      return (
                        <label key={t.id}
                          className={`tool-pill${already || toolIds.includes(t.id) ? ' selected' : ''}`}
                          style={already ? { opacity: 0.55, cursor: 'not-allowed' } : undefined}
                          title={already ? 'Already assigned to this employee' : undefined}>
                          <input type="checkbox" disabled={already} checked={already || toolIds.includes(t.id)}
                            onChange={() => !already && toggleId(t.id, toolIds, setToolIds)} />
                          {t.name}{already ? ' ✓' : ''}
                        </label>
                      );
                    })}
                  </div>
                </div>
              );
            })()}
          </div>
          <div className="modal-footer">
            <button className="btn btn-ghost" onClick={close}>Cancel</button>
            <button className="btn btn-primary" onClick={handleOnboard} disabled={saving}>{saving ? 'Processing…' : 'Onboard Employee'}</button>
          </div>
        </Modal>
      )}

      {modal === 'offboard' && (() => {
        const selEmp     = empId ? (employees ?? []).find(e => e.id === empId) : null;
        const empDevices = empId ? (assets ?? []).filter(a => a.assigned_to === empId && a.status !== 'RETIRED') : [];
        const empToolIds = (selEmp?.tool_ids ?? []).filter(Boolean);
        const empTools   = empToolIds.map(id => toolMap[id]).filter(Boolean);
        const nameOK     = selEmp && confirmText.trim().toLowerCase() === selEmp.full_name.trim().toLowerCase();
        return (
        <Modal title="Offboard Employee" onClose={close} icon={<i className="ti ti-user-minus" />}>
          <div className="modal-body">
            <div className="field-error" style={{ marginBottom: 14 }}>
              <strong>This cannot be undone.</strong> Offboarding revokes all tool access &amp; M365 licenses,
              returns every assigned device to the available pool, disables sign-in, and archives the employee.
            </div>
            {formError && <div className="field-error" style={{ marginBottom: 14 }}>{formError}</div>}

            <div className="form-group">
              <label>Employee *</label>
              <select value={empId} onChange={e => { setEmpId(e.target.value); setConfirmText(''); }}>
                <option value="">Select employee…</option>
                {activeEmps.map(e => <option key={e.id} value={e.id}>{e.full_name} ({e.email})</option>)}
              </select>
            </div>

            {selEmp && (
              <>
                {/* Who — make the target unmistakable */}
                <div style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '12px 14px', background: 'var(--bg3)', border: '1px solid var(--border2)', borderRadius: 10, marginBottom: 14 }}>
                  <div className="av" style={{ width: 40, height: 40, fontSize: 15 }}>{(selEmp.full_name?.[0] ?? '?').toUpperCase()}</div>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontSize: 14, fontWeight: 700, color: 'var(--text1)' }}>{selEmp.full_name}</div>
                    <div style={{ fontSize: 12, color: 'var(--text2)' }}>{selEmp.email}</div>
                    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 4 }}>
                      {selEmp.department && <span className="chip" style={{ fontSize: 10 }}><i className="ti ti-building" style={{ fontSize: 10 }} /> {selEmp.department}</span>}
                      {selEmp.work_location && <span className="chip" style={{ fontSize: 10 }}><i className="ti ti-map-pin" style={{ fontSize: 10 }} /> {selEmp.work_location}</span>}
                      {selEmp.job_title && <span className="chip" style={{ fontSize: 10 }}>{selEmp.job_title}</span>}
                    </div>
                  </div>
                </div>

                {/* What will be removed */}
                <div style={{ fontSize: 10, fontWeight: 800, color: 'var(--text2)', textTransform: 'uppercase', letterSpacing: '.8px', marginBottom: 8 }}>What will be removed</div>
                <div style={{ marginBottom: 14 }}>
                  <div style={{ fontSize: 12, color: 'var(--text1)', marginBottom: 4 }}>
                    <i className="ti ti-package" style={{ color: 'var(--primary)', marginRight: 6 }} />
                    Devices returned to pool ({empDevices.length})
                  </div>
                  {empDevices.length === 0
                    ? <div style={{ fontSize: 11, color: 'var(--text2)', marginLeft: 22, marginBottom: 8 }}>None assigned.</div>
                    : <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginLeft: 22, marginBottom: 8 }}>
                        {empDevices.map(a => <span key={a.id} className="chip" style={{ fontSize: 10 }}>{a.name}{a.serial_number ? ` · ${a.serial_number}` : ''}</span>)}
                      </div>}
                  <div style={{ fontSize: 12, color: 'var(--text1)', marginBottom: 4 }}>
                    <i className="ti ti-apps" style={{ color: 'var(--primary)', marginRight: 6 }} />
                    Tool access revoked ({empTools.length})
                  </div>
                  {empTools.length === 0
                    ? <div style={{ fontSize: 11, color: 'var(--text2)', marginLeft: 22 }}>None assigned.</div>
                    : <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginLeft: 22 }}>
                        {empTools.map(t => <span key={t.id} className="chip" style={{ fontSize: 10 }}>{t.name}</span>)}
                      </div>}
                  <div style={{ fontSize: 11, color: 'var(--text2)', marginTop: 8, marginLeft: 22 }}>
                    + all M365 licenses revoked, sign-in disabled, and the account archived.
                  </div>
                </div>

                {/* Type-to-confirm — prevents offboarding the wrong person */}
                <div className="form-group">
                  <label style={{ color: '#991b1b' }}>Type <strong>{selEmp.full_name}</strong> to confirm</label>
                  <input
                    value={confirmText}
                    onChange={e => setConfirmText(e.target.value)}
                    placeholder={selEmp.full_name}
                    autoComplete="off"
                    style={nameOK ? { borderColor: '#16a34a' } : {}}
                  />
                </div>
              </>
            )}
          </div>
          <div className="modal-footer">
            <button className="btn btn-ghost" onClick={close}>Cancel</button>
            <button className="btn btn-danger" onClick={handleOffboard} disabled={saving || !nameOK}>
              {saving ? 'Offboarding…' : 'Offboard Employee'}
            </button>
          </div>
        </Modal>
        );
      })()}

      {modal === 'detail' && detail && (() => {
        const payload = parsePayload(detail.payload);
        const detAssets = (payload.asset_ids ?? []).map(id => assetMap[id]).filter(Boolean);
        const detTools  = (payload.tool_ids  ?? []).map(id => toolMap[id]).filter(Boolean);
        const missingA  = (payload.asset_ids ?? []).length - detAssets.length;
        const missingT  = (payload.tool_ids  ?? []).length - detTools.length;
        return (
          <Modal title="Lifecycle Event Detail" onClose={close}>
            <div className="modal-body">
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 16 }}>
                <Badge value={detail.event_type} />
                <span style={{ fontSize: 11, color: 'var(--text2)', fontFamily: "'IBM Plex Mono',monospace" }}>{new Date(detail.created_at).toLocaleString()}</span>
              </div>

              <DetailRow label="Employee" value={detail.employee_name || '—'} sub={detail.employee_email} />
              {detail.employee_department && <DetailRow label="Department" value={detail.employee_department} sub={detail.employee_job_title} />}
              <DetailRow label="Performed By" value={detail.actor_name || (detail.actor_id ? detail.actor_id.slice(0, 8) + '…' : 'system')} sub={detail.actor_email} />

              <div style={{ marginTop: 18 }}>
                <div style={{ fontSize: 10, fontWeight: 800, color: 'var(--text2)', textTransform: 'uppercase', letterSpacing: '.8px', marginBottom: 8 }}>
                  Assets ({detAssets.length + Math.max(missingA, 0)})
                </div>
                {detAssets.length === 0 && missingA <= 0
                  ? <p style={{ fontSize: 12, color: 'var(--text2)', margin: 0 }}>No assets involved.</p>
                  : <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                      {detAssets.map(a => (
                        <div key={a.id} style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12, padding: '6px 0', borderBottom: '1px solid var(--border)' }}>
                          <i className="ti ti-package" style={{ color: 'var(--primary)', fontSize: 13 }} />
                          <span style={{ fontWeight: 600 }}>{a.name}</span>
                          {a.serial_number && <span style={{ fontFamily: "'IBM Plex Mono',monospace", fontSize: 11, color: 'var(--text2)' }}>{a.serial_number}</span>}
                          <span className="chip" style={{ marginLeft: 'auto', fontSize: 10 }}>{a.asset_type}</span>
                        </div>
                      ))}
                      {missingA > 0 && <span style={{ fontSize: 11, color: 'var(--text2)' }}>+ {missingA} asset(s) no longer in inventory</span>}
                    </div>}
              </div>

              <div style={{ marginTop: 18 }}>
                <div style={{ fontSize: 10, fontWeight: 800, color: 'var(--text2)', textTransform: 'uppercase', letterSpacing: '.8px', marginBottom: 8 }}>
                  Tools ({detTools.length + Math.max(missingT, 0)})
                </div>
                {detTools.length === 0 && missingT <= 0
                  ? <p style={{ fontSize: 12, color: 'var(--text2)', margin: 0 }}>No tools involved.</p>
                  : <div className="tool-pills">
                      {detTools.map(t => <span key={t.id} className="tool-pill selected" style={{ cursor: 'default' }}>{t.name}</span>)}
                      {missingT > 0 && <span style={{ fontSize: 11, color: 'var(--text2)' }}>+ {missingT} tool(s) removed</span>}
                    </div>}
              </div>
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

function DetailRow({ label, value, sub }) {
  return (
    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', padding: '8px 0', borderBottom: '1px solid var(--border)' }}>
      <span style={{ fontSize: 11, fontWeight: 700, color: 'var(--text2)', textTransform: 'uppercase', letterSpacing: '.5px' }}>{label}</span>
      <div style={{ textAlign: 'right' }}>
        <div style={{ fontSize: 13, color: 'var(--text1)', fontWeight: 600 }}>{value}</div>
        {sub && <div style={{ fontSize: 11, color: 'var(--text2)' }}>{sub}</div>}
      </div>
    </div>
  );
}
