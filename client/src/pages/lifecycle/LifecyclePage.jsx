import { useState, useMemo } from 'react';
import { useAsync } from '../../hooks/useAsync.js';
import * as api from '../../api/lifecycle.js';
import { list as listEmployees } from '../../api/employees.js';
import { list as listAssets } from '../../api/assets.js';
import { list as listTools } from '../../api/tools.js';
import Modal from '../../components/common/Modal.jsx';
import Badge from '../../components/common/Badge.jsx';
import ActionMenu from '../../components/common/ActionMenu.jsx';

export default function LifecyclePage() {
  const { data: events, loading, error, reload } = useAsync(api.listEvents);
  const { data: employees } = useAsync(listEmployees);
  const { data: assets }    = useAsync(listAssets);
  const { data: tools }     = useAsync(listTools);

  const [modal, setModal]         = useState(null);
  const [detail, setDetail]       = useState(null);
  const [empId, setEmpId]         = useState('');
  const [assetIds, setAssetIds]   = useState([]);
  const [toolIds, setToolIds]     = useState([]);
  const [saving, setSaving]       = useState(false);
  const [formError, setFormError] = useState('');

  const assetMap = useMemo(() => Object.fromEntries((assets ?? []).map(a => [a.id, a])), [assets]);
  const toolMap  = useMemo(() => Object.fromEntries((tools  ?? []).map(t => [t.id, t])), [tools]);
  const parsePayload = (p) => p ? (typeof p === 'string' ? JSON.parse(p) : p) : {};

  function openOnboard()  { setEmpId(''); setAssetIds([]); setToolIds([]); setFormError(''); setModal('onboard'); }
  function openOffboard() { setEmpId(''); setFormError(''); setModal('offboard'); }
  function openDetail(e)  { setDetail(e); setModal('detail'); }
  function close() { setModal(null); setDetail(null); }

  function toggleId(id, list, setter) {
    setter(list.includes(id) ? list.filter(x => x !== id) : [...list, id]);
  }

  async function handleOnboard() {
    if (!empId) { setFormError('Select an employee.'); return; }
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

  return (
    <div>
      <div className="section">
        <div className="section-header">
          <i className="ti ti-route" style={{ color: 'var(--primary)', fontSize: 16 }} />
          <div className="section-title">Lifecycle Events</div>
          <div className="section-sub">{(events ?? []).length} events recorded</div>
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

        <table>
          <thead>
            <tr>{['Event', 'Employee', 'Performed By', 'Details', 'Date'].map(h => <th key={h}>{h}</th>)}<th className="th-actions"></th></tr>
          </thead>
          <tbody>
            {loading && <tr><td colSpan={6} className="empty-row">Loading…</td></tr>}
            {!loading && (events ?? []).length === 0 && <tr><td colSpan={6} className="empty-row">No lifecycle events yet.</td></tr>}
            {(events ?? []).map(e => {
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
                <option value="">Select active employee…</option>
                {activeEmps.map(e => <option key={e.id} value={e.id}>{e.full_name} ({e.email})</option>)}
              </select>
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

      {modal === 'offboard' && (
        <Modal title="Offboard Employee" onClose={close}>
          <div className="modal-body">
            <div className="field-error" style={{ marginBottom: 14, background: 'rgba(5,5,5,.06)', borderColor: 'rgba(5,5,5,.14)', color: 'var(--text1)' }}>
              This will revoke all tool access, M365 licenses, unassign all assets, and mark the employee as offboarded.
            </div>
            {formError && <div className="field-error" style={{ marginBottom: 14 }}>{formError}</div>}
            <div className="form-group">
              <label>Employee *</label>
              <select value={empId} onChange={e => setEmpId(e.target.value)}>
                <option value="">Select employee…</option>
                {activeEmps.map(e => <option key={e.id} value={e.id}>{e.full_name} ({e.email})</option>)}
              </select>
            </div>
          </div>
          <div className="modal-footer">
            <button className="btn btn-ghost" onClick={close}>Cancel</button>
            <button className="btn btn-danger" onClick={handleOffboard} disabled={saving}>{saving ? 'Processing…' : 'Offboard Employee'}</button>
          </div>
        </Modal>
      )}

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
