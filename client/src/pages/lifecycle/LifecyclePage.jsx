import { useState } from 'react';
import { useAsync } from '../../hooks/useAsync.js';
import * as api from '../../api/lifecycle.js';
import { list as listEmployees } from '../../api/employees.js';
import { list as listAssets } from '../../api/assets.js';
import { list as listTools } from '../../api/tools.js';
import Modal from '../../components/common/Modal.jsx';
import Badge from '../../components/common/Badge.jsx';

export default function LifecyclePage() {
  const { data: events, loading, error, reload } = useAsync(api.listEvents);
  const { data: employees } = useAsync(listEmployees);
  const { data: assets }    = useAsync(listAssets);
  const { data: tools }     = useAsync(listTools);

  const [modal, setModal]         = useState(null);
  const [empId, setEmpId]         = useState('');
  const [assetIds, setAssetIds]   = useState([]);
  const [toolIds, setToolIds]     = useState([]);
  const [saving, setSaving]       = useState(false);
  const [formError, setFormError] = useState('');

  function openOnboard()  { setEmpId(''); setAssetIds([]); setToolIds([]); setFormError(''); setModal('onboard'); }
  function openOffboard() { setEmpId(''); setFormError(''); setModal('offboard'); }
  function close() { setModal(null); }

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
            <tr>{['Event', 'Employee', 'Actor', 'Details', 'Date'].map(h => <th key={h}>{h}</th>)}</tr>
          </thead>
          <tbody>
            {loading && <tr><td colSpan={5} className="empty-row">Loading…</td></tr>}
            {!loading && (events ?? []).length === 0 && <tr><td colSpan={5} className="empty-row">No lifecycle events yet.</td></tr>}
            {(events ?? []).map(e => {
              const payload = e.payload ? (typeof e.payload === 'string' ? JSON.parse(e.payload) : e.payload) : {};
              return (
                <tr key={e.id}>
                  <td><Badge value={e.event_type} /></td>
                  <td style={{ fontFamily: "'IBM Plex Mono',monospace", fontSize: 11, color: 'var(--text2)' }}>{e.employee_id.slice(0, 8)}…</td>
                  <td style={{ fontFamily: "'IBM Plex Mono',monospace", fontSize: 11, color: 'var(--text2)' }}>{e.actor_id ? e.actor_id.slice(0, 8) + '…' : '—'}</td>
                  <td>
                    {payload.asset_ids?.length > 0 && <span className="chip"><i className="ti ti-package" style={{ fontSize: 10 }} /> {payload.asset_ids.length} asset{payload.asset_ids.length !== 1 ? 's' : ''}</span>}
                    {payload.tool_ids?.length  > 0 && <span className="chip"><i className="ti ti-apps" style={{ fontSize: 10 }} /> {payload.tool_ids.length} tool{payload.tool_ids.length !== 1 ? 's' : ''}</span>}
                  </td>
                  <td style={{ fontFamily: "'IBM Plex Mono',monospace", fontSize: 11, color: 'var(--text2)' }}>{new Date(e.created_at).toLocaleString()}</td>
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
              <select value={empId} onChange={e => setEmpId(e.target.value)}>
                <option value="">Select active employee…</option>
                {activeEmps.map(e => <option key={e.id} value={e.id}>{e.full_name} ({e.email})</option>)}
              </select>
            </div>
            <div className="form-group">
              <label>Assign Assets (available only)</label>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6, maxHeight: 140, overflowY: 'auto', padding: 10, background: 'var(--bg3)', borderRadius: 8, border: '1px solid var(--border2)' }}>
                {availableAssets.length === 0 && <span style={{ fontSize: 12, color: 'var(--text2)' }}>No available assets.</span>}
                {availableAssets.map(a => (
                  <label key={a.id} style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12, cursor: 'pointer', fontWeight: 400, textTransform: 'none', letterSpacing: 0, color: 'var(--text1)' }}>
                    <input type="checkbox" checked={assetIds.includes(a.id)} onChange={() => toggleId(a.id, assetIds, setAssetIds)} style={{ width: 'auto' }} />
                    {a.name} {a.model ? `(${a.model})` : ''}
                  </label>
                ))}
              </div>
            </div>
            <div className="form-group">
              <label>Assign Tools</label>
              <div className="tool-pills" style={{ marginTop: 4 }}>
                {activeTools.length === 0 && <span style={{ fontSize: 12, color: 'var(--text2)' }}>No active tools.</span>}
                {activeTools.map(t => (
                  <label key={t.id} className={`tool-pill${toolIds.includes(t.id) ? ' selected' : ''}`}>
                    <input type="checkbox" checked={toolIds.includes(t.id)} onChange={() => toggleId(t.id, toolIds, setToolIds)} />
                    {t.name}
                  </label>
                ))}
              </div>
            </div>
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
    </div>
  );
}
