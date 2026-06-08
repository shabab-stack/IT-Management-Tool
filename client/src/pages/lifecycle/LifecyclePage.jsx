import { useState } from 'react';
import { useAsync } from '../../hooks/useAsync.js';
import * as api from '../../api/lifecycle.js';
import { list as listEmployees } from '../../api/employees.js';
import { list as listAssets } from '../../api/assets.js';
import { list as listTools } from '../../api/tools.js';
import Modal from '../../components/common/Modal.jsx';
import Badge from '../../components/common/Badge.jsx';

const EVENT_COLORS = {
  ONBOARDING_STARTED:   { bg: '#dbeafe', color: '#1e40af' },
  ONBOARDING_COMPLETE:  { bg: '#dcfce7', color: '#166534' },
  OFFBOARDING_STARTED:  { bg: '#fef9c3', color: '#854d0e' },
  OFFBOARDING_COMPLETE: { bg: '#fee2e2', color: '#991b1b' },
};

export default function LifecyclePage() {
  const { data: events, loading, error, reload } = useAsync(api.listEvents);
  const { data: employees } = useAsync(listEmployees);
  const { data: assets }    = useAsync(listAssets);
  const { data: tools }     = useAsync(listTools);

  const [modal, setModal]     = useState(null);
  const [empId, setEmpId]     = useState('');
  const [assetIds, setAssetIds]   = useState([]);
  const [toolIds, setToolIds]     = useState([]);
  const [saving, setSaving]   = useState(false);
  const [formError, setFormError] = useState('');

  function openOnboard() { setEmpId(''); setAssetIds([]); setToolIds([]); setFormError(''); setModal('onboard'); }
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
    <div style={S.page}>
      <div style={S.header}>
        <h1 style={S.title}>Lifecycle — Onboarding / Offboarding</h1>
        <div style={{ display: 'flex', gap: 10 }}>
          <button style={S.primaryBtn} onClick={openOnboard}>↑ Onboard Employee</button>
          <button style={{ ...S.primaryBtn, background: '#dc2626' }} onClick={openOffboard}>↓ Offboard Employee</button>
        </div>
      </div>

      {error && <p style={S.error}>{error}</p>}

      <div style={S.tableWrap}>
        <table style={S.table}>
          <thead>
            <tr style={S.thead}>
              {['Event', 'Employee ID', 'Actor ID', 'Details', 'Date'].map(h => <th key={h} style={S.th}>{h}</th>)}
            </tr>
          </thead>
          <tbody>
            {loading && <tr><td colSpan={5} style={S.empty}>Loading…</td></tr>}
            {!loading && (events ?? []).length === 0 && <tr><td colSpan={5} style={S.empty}>No lifecycle events yet.</td></tr>}
            {(events ?? []).map(e => {
              const c = EVENT_COLORS[e.event_type] ?? { bg: '#f3f4f6', color: '#374151' };
              const payload = e.payload ? (typeof e.payload === 'string' ? JSON.parse(e.payload) : e.payload) : {};
              return (
                <tr key={e.id} style={S.tr}>
                  <td style={S.td}>
                    <span style={{ ...S.eventBadge, background: c.bg, color: c.color }}>
                      {e.event_type.replace(/_/g, ' ')}
                    </span>
                  </td>
                  <td style={S.tdMono}>{e.employee_id}</td>
                  <td style={S.tdMono}>{e.actor_id ?? '—'}</td>
                  <td style={S.td}>
                    {payload.asset_ids?.length > 0 && <span style={S.chip}>📦 {payload.asset_ids.length} asset{payload.asset_ids.length !== 1 ? 's' : ''}</span>}
                    {payload.tool_ids?.length  > 0 && <span style={S.chip}>🔧 {payload.tool_ids.length} tool{payload.tool_ids.length !== 1 ? 's' : ''}</span>}
                  </td>
                  <td style={S.td}>{new Date(e.created_at).toLocaleString()}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Onboard modal */}
      {modal === 'onboard' && (
        <Modal title="Onboard Employee" onClose={close}>
          {formError && <p style={S.error}>{formError}</p>}
          <div style={S.formGrid}>
            <div>
              <label style={S.label}>Employee *</label>
              <select style={S.input} value={empId} onChange={e => setEmpId(e.target.value)}>
                <option value="">Select active employee…</option>
                {activeEmps.map(e => <option key={e.id} value={e.id}>{e.full_name} ({e.email})</option>)}
              </select>
            </div>

            <div>
              <label style={S.label}>Assign assets (available only)</label>
              <div style={S.checkList}>
                {availableAssets.length === 0 && <span style={{ fontSize: 13, color: '#9ca3af' }}>No available assets.</span>}
                {availableAssets.map(a => (
                  <label key={a.id} style={S.checkItem}>
                    <input type="checkbox" checked={assetIds.includes(a.id)} onChange={() => toggleId(a.id, assetIds, setAssetIds)} />
                    {a.name} {a.model ? `(${a.model})` : ''}
                  </label>
                ))}
              </div>
            </div>

            <div>
              <label style={S.label}>Assign tools</label>
              <div style={S.checkList}>
                {activeTools.length === 0 && <span style={{ fontSize: 13, color: '#9ca3af' }}>No active tools.</span>}
                {activeTools.map(t => (
                  <label key={t.id} style={S.checkItem}>
                    <input type="checkbox" checked={toolIds.includes(t.id)} onChange={() => toggleId(t.id, toolIds, setToolIds)} />
                    {t.name} {t.vendor ? `— ${t.vendor}` : ''}
                  </label>
                ))}
              </div>
            </div>
          </div>
          <div style={S.footer}>
            <button style={S.ghostBtn} onClick={close}>Cancel</button>
            <button style={S.primaryBtn} onClick={handleOnboard} disabled={saving}>{saving ? 'Processing…' : 'Onboard'}</button>
          </div>
        </Modal>
      )}

      {/* Offboard modal */}
      {modal === 'offboard' && (
        <Modal title="Offboard Employee" onClose={close}>
          <p style={{ margin: '0 0 12px', fontSize: 14, color: '#374151' }}>
            This will revoke all tool access, M365 licenses, unassign all assets, and soft-delete the employee record.
          </p>
          {formError && <p style={S.error}>{formError}</p>}
          <label style={S.label}>Employee *</label>
          <select style={S.input} value={empId} onChange={e => setEmpId(e.target.value)}>
            <option value="">Select employee…</option>
            {activeEmps.map(e => <option key={e.id} value={e.id}>{e.full_name} ({e.email})</option>)}
          </select>
          <div style={S.footer}>
            <button style={S.ghostBtn} onClick={close}>Cancel</button>
            <button style={{ ...S.primaryBtn, background: '#dc2626' }} onClick={handleOffboard} disabled={saving}>{saving ? 'Processing…' : 'Offboard'}</button>
          </div>
        </Modal>
      )}
    </div>
  );
}

const S = {
  page:       { padding: 32 },
  header:     { display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 24 },
  title:      { margin: 0, fontSize: 24, fontWeight: 700 },
  tableWrap:  { overflowX: 'auto', border: '1px solid #e5e7eb', borderRadius: 10 },
  table:      { width: '100%', borderCollapse: 'collapse' },
  thead:      { background: '#f9fafb' },
  th:         { padding: '10px 14px', textAlign: 'left', fontSize: 12, fontWeight: 600, color: '#6b7280', textTransform: 'uppercase', letterSpacing: '.5px' },
  tr:         { borderTop: '1px solid #f3f4f6' },
  td:         { padding: '12px 14px', fontSize: 14, verticalAlign: 'middle' },
  tdMono:     { padding: '12px 14px', fontSize: 11, color: '#9ca3af', fontFamily: 'monospace', verticalAlign: 'middle', maxWidth: 160, overflow: 'hidden', textOverflow: 'ellipsis' },
  eventBadge: { display: 'inline-block', borderRadius: 9999, padding: '3px 10px', fontSize: 12, fontWeight: 600, whiteSpace: 'nowrap' },
  chip:       { display: 'inline-block', background: '#f3f4f6', borderRadius: 9999, padding: '2px 8px', fontSize: 12, marginRight: 4 },
  empty:      { padding: 24, textAlign: 'center', color: '#9ca3af', fontSize: 14 },
  primaryBtn: { padding: '8px 18px', background: '#2563eb', color: '#fff', border: 'none', borderRadius: 8, cursor: 'pointer', fontWeight: 600, fontSize: 14 },
  ghostBtn:   { padding: '8px 18px', background: '#f3f4f6', color: '#374151', border: '1px solid #d1d5db', borderRadius: 8, cursor: 'pointer', fontSize: 14 },
  formGrid:   { display: 'flex', flexDirection: 'column', gap: 16 },
  label:      { display: 'block', fontSize: 13, fontWeight: 500, marginBottom: 4 },
  input:      { padding: '8px 10px', border: '1px solid #d1d5db', borderRadius: 6, fontSize: 14, width: '100%', boxSizing: 'border-box' },
  checkList:  { display: 'flex', flexDirection: 'column', gap: 6, maxHeight: 160, overflowY: 'auto', padding: '8px', border: '1px solid #e5e7eb', borderRadius: 6 },
  checkItem:  { display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, cursor: 'pointer' },
  footer:     { display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 24 },
  error:      { color: '#dc2626', fontSize: 13, margin: '0 0 12px' },
};
