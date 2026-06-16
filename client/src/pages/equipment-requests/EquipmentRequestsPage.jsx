import { useState } from 'react';
import { useAsync } from '../../hooks/useAsync.js';
import * as api from '../../api/equipmentRequests.js';
import { list as listEmployees } from '../../api/employees.js';
import Modal from '../../components/common/Modal.jsx';
import ActionMenu from '../../components/common/ActionMenu.jsx';
import MessageThread from '../../components/common/MessageThread.jsx';

const STATUS_COLORS = {
  PENDING:  { background: '#fef3c7', color: '#92400e' },
  APPROVED: { background: '#d1fae5', color: '#065f46' },
  REJECTED: { background: '#fee2e2', color: '#991b1b' },
};

const URGENCY_COLORS = {
  HIGH:   { background: '#fee2e2', color: '#991b1b' },
  MEDIUM: { background: '#fef3c7', color: '#92400e' },
  LOW:    { background: '#f3f4f6', color: '#6b7280' },
};

const MGR_STATUS_COLORS = {
  PENDING:  { background: '#ede9fe', color: '#5b21b6' },
  APPROVED: { background: '#d1fae5', color: '#065f46' },
  REJECTED: { background: '#fee2e2', color: '#991b1b' },
};

function DetailRow({ label, value }) {
  return (
    <div style={{ display: 'flex', gap: 12, padding: '9px 0', borderBottom: '1px solid var(--border)' }}>
      <span style={{ fontSize: 11, color: 'var(--text2)', width: 130, flexShrink: 0 }}>{label}</span>
      <span style={{ fontSize: 12, color: 'var(--text1)', fontWeight: 500 }}>{value}</span>
    </div>
  );
}

export default function EquipmentRequestsPage() {
  const { data: requests, loading, error, reload } = useAsync(api.list);
  const { data: employees } = useAsync(listEmployees);

  const [filter, setFilter]       = useState('ALL');
  const [search, setSearch]       = useState('');
  const [modal, setModal]         = useState(null);
  const [note, setNote]           = useState('');
  const [forwardTo, setForwardTo] = useState('');
  const [saving, setSaving]       = useState(false);

  const filtered = (requests ?? []).filter(r => {
    const matchStatus = filter === 'ALL' || r.status === filter;
    const q = search.toLowerCase();
    const matchQ = !q || `${r.employee_name ?? ''} ${r.employee_location ?? ''} ${r.employee_department ?? ''} ${r.employee_email ?? ''} ${r.item_type ?? ''}`.toLowerCase().includes(q);
    return matchStatus && matchQ;
  });
  const pendingCount = (requests ?? []).filter(r => r.status === 'PENDING').length;

  function openDetail(req)        { setModal({ type: 'detail', req }); }
  function openReview(req, action){ setNote(''); setModal({ type: 'review', req, action }); }
  function openForward(req)       { setForwardTo(''); setModal({ type: 'forward', req }); }
  function close()                { setModal(null); }

  async function submitReview() {
    setSaving(true);
    try { await api.review(modal.req.id, { status: modal.action, review_note: note }); reload(); close(); }
    catch (e) { alert(e.message); }
    finally { setSaving(false); }
  }

  async function submitForward() {
    if (!forwardTo) return;
    setSaving(true);
    try { await api.forward(modal.req.id, { manager_employee_id: forwardTo }); reload(); close(); }
    catch (e) { alert(e.message); }
    finally { setSaving(false); }
  }

  return (
    <div>
      <div className="section">
        <div className="section-header">
          <i className="ti ti-package-import" style={{ color: 'var(--primary)', fontSize: 16 }} />
          <div className="section-title">Equipment Requests</div>
          <div className="section-sub">
            {filtered.length} requests
            {pendingCount > 0 && (
              <span className="badge badge-red" style={{ marginLeft: 8, fontSize: 10 }}>{pendingCount} pending</span>
            )}
          </div>
          <div className="section-actions">
            <div className="search-box">
              <i className="ti ti-search" style={{ color: 'var(--text2)', fontSize: 14 }} />
              <input placeholder="Search name, office, item…" value={search} onChange={e => setSearch(e.target.value)} />
            </div>
            {['ALL', 'PENDING', 'APPROVED', 'REJECTED'].map(s => (
              <button key={s} className={`btn ${filter === s ? 'btn-primary' : 'btn-ghost'}`} style={{ fontSize: 11 }} onClick={() => setFilter(s)}>
                {s === 'ALL' ? 'All' : s.charAt(0) + s.slice(1).toLowerCase()}
              </button>
            ))}
          </div>
        </div>

        {error && <div className="field-error" style={{ margin: '12px 18px' }}>{error}</div>}

        <table>
          <thead>
            <tr>
              {['Employee', 'Office', 'Item Requested', 'Qty', 'Urgency', 'Status', 'Submitted'].map(h => <th key={h}>{h}</th>)}
              <th className="th-actions"></th>
            </tr>
          </thead>
          <tbody>
            {loading && <tr><td colSpan={8} className="empty-row">Loading…</td></tr>}
            {!loading && filtered.length === 0 && <tr><td colSpan={8} className="empty-row">No requests found.</td></tr>}
            {filtered.map(r => (
              <tr key={r.id} style={{ cursor: 'pointer' }} onClick={() => openDetail(r)}>
                <td>
                  <div style={{ fontWeight: 600, fontSize: 12 }}>{r.employee_name}</div>
                  <div style={{ fontSize: 11, color: 'var(--text2)' }}>{r.employee_department ?? '—'}</div>
                </td>
                <td>
                  {r.employee_location
                    ? <span className="chip"><i className="ti ti-map-pin" style={{ fontSize: 10 }} /> {r.employee_location}</span>
                    : <span style={{ color: 'var(--text2)' }}>—</span>}
                </td>
                <td>
                  <div style={{ fontWeight: 600, fontSize: 12 }}>{r.item_type}</div>
                  {r.details && <div style={{ fontSize: 11, color: 'var(--text2)', marginTop: 2, maxWidth: 180, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{r.details}</div>}
                </td>
                <td style={{ fontFamily: "'IBM Plex Mono',monospace", fontSize: 12, textAlign: 'center' }}>{r.quantity}</td>
                <td><span className="badge" style={{ fontSize: 10, ...URGENCY_COLORS[r.urgency] }}>{r.urgency}</span></td>
                <td>
                  <span className="badge" style={{ fontSize: 10, ...STATUS_COLORS[r.status] }}>{r.status}</span>
                </td>
                <td style={{ fontFamily: "'IBM Plex Mono',monospace", fontSize: 11, color: 'var(--text2)' }}>
                  {new Date(r.created_at).toLocaleDateString()}
                </td>
                <td className="td-actions" onClick={e => e.stopPropagation()}>
                  <ActionMenu items={[
                    { label: 'View Details', icon: 'ti-eye', onClick: () => openDetail(r) },
                    ...(r.status === 'PENDING' ? [
                      { divider: true },
                      { label: r.forwarded_to ? 'Forwarded' : 'Forward to Manager', icon: r.forwarded_to ? 'ti-check' : 'ti-send', onClick: () => openForward(r), disabled: !!r.forwarded_to },
                      { divider: true },
                      { label: 'Approve', icon: 'ti-check', onClick: () => openReview(r, 'APPROVED') },
                      { label: 'Reject',  icon: 'ti-x',     onClick: () => openReview(r, 'REJECTED'), danger: true },
                    ] : []),
                  ]} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Detail modal */}
      {modal?.type === 'detail' && (
        <Modal title="Request Details" onClose={close}>
          <div className="modal-body">
            <div style={{ paddingBottom: 4 }}>
              <DetailRow label="Employee"     value={modal.req.employee_name} />
              <DetailRow label="Department"   value={modal.req.employee_department ?? '—'} />
              <DetailRow label="Office"       value={modal.req.employee_location ?? '—'} />
              <DetailRow label="Email"        value={modal.req.employee_email} />
              <DetailRow label="Item"         value={`${modal.req.item_type}${modal.req.quantity > 1 ? ` × ${modal.req.quantity}` : ''}`} />
              <DetailRow label="Urgency"      value={<span className="badge" style={{ fontSize: 10, ...URGENCY_COLORS[modal.req.urgency] }}>{modal.req.urgency}</span>} />
              <DetailRow label="Status"       value={<span className="badge" style={{ fontSize: 10, ...STATUS_COLORS[modal.req.status] }}>{modal.req.status}</span>} />
              <DetailRow label="Submitted"    value={new Date(modal.req.created_at).toLocaleString()} />
              {modal.req.details && <DetailRow label="Justification" value={modal.req.details} />}
              {modal.req.reviewer_name && <DetailRow label="Reviewed by" value={`${modal.req.reviewer_name} · ${new Date(modal.req.reviewed_at).toLocaleString()}`} />}
              {modal.req.review_note  && <DetailRow label="IT Note"     value={modal.req.review_note} />}
              {modal.req.manager_name && (
                <>
                  <DetailRow label="Forwarded to"  value={`${modal.req.manager_name} · ${new Date(modal.req.forwarded_at).toLocaleString()}`} />
                  <DetailRow label="Manager status" value={<span className="badge" style={{ fontSize: 10, ...MGR_STATUS_COLORS[modal.req.manager_status] }}>{modal.req.manager_status}</span>} />
                  {modal.req.manager_note && <DetailRow label="Manager note" value={modal.req.manager_note} />}
                  {modal.req.manager_decided_at && <DetailRow label="Decided at" value={new Date(modal.req.manager_decided_at).toLocaleString()} />}
                </>
              )}
            </div>
            <div style={{ borderTop: '1px solid var(--border)', marginTop: 8, paddingTop: 10 }}>
              <MessageThread
                fetchMessages={() => api.messages(modal.req.id)}
                onSend={(body) => api.addMessage(modal.req.id, body)}
              />
            </div>
          </div>
          <div className="modal-footer">
            {modal.req.status === 'PENDING' ? (
              <>
                <button className="btn btn-ghost" onClick={close}>Close</button>
                <button className="btn btn-ghost" style={{ color: '#5b21b6', borderColor: '#c4b5fd' }} onClick={() => openForward(modal.req)} disabled={!!modal.req.forwarded_to}>
                  <i className={modal.req.forwarded_to ? 'ti ti-check' : 'ti ti-send'} /> {modal.req.forwarded_to ? 'Forwarded' : 'Forward'}
                </button>
                <button className="btn btn-ghost" style={{ color: '#991b1b', borderColor: '#fca5a5' }} onClick={() => openReview(modal.req, 'REJECTED')}>
                  <i className="ti ti-x" /> Reject
                </button>
                <button className="btn btn-primary" style={{ background: '#065f46', borderColor: '#065f46' }} onClick={() => openReview(modal.req, 'APPROVED')}>
                  <i className="ti ti-check" /> Approve
                </button>
              </>
            ) : (
              <button className="btn btn-ghost" onClick={close}>Close</button>
            )}
          </div>
        </Modal>
      )}

      {/* Forward modal */}
      {modal?.type === 'forward' && (
        <Modal title="Forward to Line Manager" onClose={close}>
          <div className="modal-body">
            <div style={{ background: 'var(--bg3)', borderRadius: 8, padding: '12px 14px', marginBottom: 16 }}>
              <div style={{ fontSize: 12, fontWeight: 700, marginBottom: 2 }}>{modal.req.item_type} × {modal.req.quantity}</div>
              <div style={{ fontSize: 12, color: 'var(--text2)' }}>From {modal.req.employee_name} · {modal.req.employee_department}</div>
            </div>
            <div className="form-group">
              <label>Select manager to forward to *</label>
              <select value={forwardTo} onChange={e => setForwardTo(e.target.value)}>
                <option value="">Choose employee…</option>
                {(employees ?? [])
                  .filter(e => e.id !== modal.req.employee_id && e.status === 'ACTIVE')
                  .map(e => <option key={e.id} value={e.id}>{e.full_name}{e.department ? ` · ${e.department}` : ''}</option>)
                }
              </select>
            </div>
            <p style={{ fontSize: 11, color: 'var(--text2)', marginTop: 8 }}>
              The selected person will see a notification when they next log in and can approve or reject from their portal.
            </p>
          </div>
          <div className="modal-footer">
            <button className="btn btn-ghost" onClick={close}>Cancel</button>
            <button className="btn btn-primary" onClick={submitForward} disabled={saving || !forwardTo}>
              {saving ? 'Forwarding…' : 'Forward Request'}
            </button>
          </div>
        </Modal>
      )}

      {/* Review modal */}
      {modal?.type === 'review' && (
        <Modal title={modal.action === 'APPROVED' ? 'Approve Request' : 'Reject Request'} onClose={close}>
          <div className="modal-body">
            <div style={{ background: 'var(--bg3)', borderRadius: 8, padding: '12px 14px', marginBottom: 16 }}>
              <div style={{ fontSize: 12, fontWeight: 700, marginBottom: 4 }}>{modal.req.item_type} × {modal.req.quantity}</div>
              <div style={{ fontSize: 12, color: 'var(--text2)' }}>Requested by {modal.req.employee_name} · {modal.req.employee_department}</div>
              {modal.req.details && <div style={{ fontSize: 12, color: 'var(--text1)', marginTop: 6 }}>{modal.req.details}</div>}
            </div>
            <div className="form-group">
              <label>Note for employee (optional)</label>
              <textarea value={note} onChange={e => setNote(e.target.value)}
                placeholder={modal.action === 'APPROVED' ? 'e.g. Equipment will be ready by Friday…' : 'e.g. Budget freeze in place…'}
                style={{ minHeight: 80 }} />
            </div>
          </div>
          <div className="modal-footer">
            <button className="btn btn-ghost" onClick={close}>Cancel</button>
            <button className="btn btn-primary"
              style={modal.action === 'REJECTED' ? { background: '#991b1b', borderColor: '#991b1b' } : {}}
              onClick={submitReview} disabled={saving}>
              {saving ? 'Saving…' : modal.action === 'APPROVED' ? 'Confirm Approval' : 'Confirm Rejection'}
            </button>
          </div>
        </Modal>
      )}
    </div>
  );
}
