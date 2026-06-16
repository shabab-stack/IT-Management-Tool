import { useState } from 'react';
import * as self from '../../api/self.js';
import { useAsync } from '../../hooks/useAsync.js';
import Modal from '../../components/common/Modal.jsx';
import MessageThread from '../../components/common/MessageThread.jsx';
import { Empty, fmtDate } from './shared.jsx';

const ITEM_TYPES = ['Laptop', 'Monitor', 'Phone', 'Keyboard', 'Mouse', 'Headset', 'Dock / Hub', 'Webcam', 'Chair / Desk', 'Other'];
const URGENCIES  = ['LOW', 'MEDIUM', 'HIGH'];

const STATUS_STYLE = {
  PENDING:  { background: '#fef3c7', color: '#92400e' },
  APPROVED: { background: '#d1fae5', color: '#065f46' },
  REJECTED: { background: '#fee2e2', color: '#991b1b' },
};

const EMPTY_FORM = { item_type: '', quantity: 1, details: '', urgency: 'MEDIUM' };

export default function MyRequestsPage() {
  const { data, loading, reload } = useAsync(self.getMyRequests);
  const requests = data ?? [];

  const [modal, setModal]     = useState(false);
  const [thread, setThread]   = useState(null);   // request whose conversation is open
  const [form, setForm]       = useState(EMPTY_FORM);
  const [saving, setSaving]   = useState(false);
  const [formError, setFormError] = useState('');

  async function submit() {
    if (!form.item_type) { setFormError('Please select an item type.'); return; }
    setSaving(true); setFormError('');
    try {
      await self.requestItem(form);
      setModal(false);
      setForm(EMPTY_FORM);
      reload();
    } catch (e) { setFormError(e.message); }
    finally { setSaving(false); }
  }

  return (
    <div>
      <div className="section">
        <div className="section-header">
          <i className="ti ti-package-import" style={{ color: 'var(--primary)', fontSize: 16 }} />
          <div className="section-title">Equipment Requests</div>
          <div className="section-sub">{requests.length}</div>
          <div className="section-actions">
            <button className="btn btn-primary" onClick={() => { setForm(EMPTY_FORM); setFormError(''); setModal(true); }}>
              <i className="ti ti-plus" /> Request Equipment
            </button>
          </div>
        </div>

        {loading && <div style={{ padding: '24px 18px', color: 'var(--text2)', fontSize: 12 }}>Loading…</div>}

        {!loading && requests.length === 0 && (
          <Empty icon="ti-package-off" text="You haven't requested any equipment yet." />
        )}

        {!loading && requests.length > 0 && (
          <table>
            <thead>
              <tr>{['Item', 'Qty', 'Urgency', 'Status', 'Submitted', 'Note from IT', ''].map((h, i) => <th key={i}>{h}</th>)}</tr>
            </thead>
            <tbody>
              {requests.map(r => (
                <tr key={r.id} onClick={() => setThread(r)} style={{ cursor: 'pointer' }}>
                  <td>
                    <span style={{ fontWeight: 600, fontSize: 12 }}>{r.item_type}</span>
                    {r.details && <div style={{ fontSize: 11, color: 'var(--text2)', marginTop: 2 }}>{r.details}</div>}
                  </td>
                  <td style={{ fontFamily: "'IBM Plex Mono',monospace", fontSize: 12 }}>{r.quantity}</td>
                  <td>
                    <span style={{ fontSize: 11, fontWeight: 600, color: r.urgency === 'HIGH' ? '#991b1b' : r.urgency === 'LOW' ? '#6b7280' : '#92400e' }}>
                      {r.urgency}
                    </span>
                  </td>
                  <td>
                    <span className="badge" style={{ fontSize: 10, ...STATUS_STYLE[r.status] }}>{r.status}</span>
                  </td>
                  <td style={{ fontFamily: "'IBM Plex Mono',monospace", fontSize: 11, color: 'var(--text2)' }}>
                    {fmtDate(r.created_at)}
                  </td>
                  <td style={{ fontSize: 12, color: 'var(--text2)', fontStyle: r.review_note ? 'normal' : 'italic' }}>
                    {r.review_note ?? (r.status === 'PENDING' ? 'Awaiting review' : '—')}
                  </td>
                  <td style={{ textAlign: 'right', color: 'var(--primary)', fontWeight: 600, fontSize: 11, whiteSpace: 'nowrap' }}>
                    <i className="ti ti-messages" /> Messages
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {modal && (
        <Modal title="Request Equipment" onClose={() => setModal(false)}>
          <div className="modal-body">
            {formError && <div className="field-error" style={{ marginBottom: 14 }}>{formError}</div>}
            <div className="form-row">
              <div className="form-group" style={{ flex: 2 }}>
                <label>Item Type *</label>
                <select value={form.item_type} onChange={e => setForm(f => ({ ...f, item_type: e.target.value }))}>
                  <option value="">Select item…</option>
                  {ITEM_TYPES.map(t => <option key={t} value={t}>{t}</option>)}
                </select>
              </div>
              <div className="form-group" style={{ flex: 1 }}>
                <label>Quantity</label>
                <input
                  type="number"
                  min={1}
                  max={10}
                  value={form.quantity}
                  onChange={e => setForm(f => ({ ...f, quantity: Math.max(1, parseInt(e.target.value) || 1) }))}
                />
              </div>
            </div>
            <div className="form-group">
              <label>Urgency</label>
              <select value={form.urgency} onChange={e => setForm(f => ({ ...f, urgency: e.target.value }))}>
                {URGENCIES.map(u => <option key={u} value={u}>{u}</option>)}
              </select>
            </div>
            <div className="form-group">
              <label>Details / Justification</label>
              <textarea
                rows={3}
                value={form.details}
                onChange={e => setForm(f => ({ ...f, details: e.target.value }))}
                placeholder="e.g. My current monitor is broken, needed for daily work…"
                style={{ resize: 'vertical' }}
              />
            </div>
          </div>
          <div className="modal-footer">
            <button className="btn btn-ghost" onClick={() => setModal(false)}>Cancel</button>
            <button className="btn btn-primary" onClick={submit} disabled={saving}>
              {saving ? 'Submitting…' : 'Submit Request'}
            </button>
          </div>
        </Modal>
      )}

      {thread && (
        <Modal title={`${thread.item_type} — Conversation`} onClose={() => setThread(null)}>
          <div className="modal-body">
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 10, flexWrap: 'wrap' }}>
              <span className="badge" style={{ fontSize: 10, ...STATUS_STYLE[thread.status] }}>{thread.status}</span>
              {thread.review_note && <span style={{ fontSize: 12, color: 'var(--text2)' }}>IT note: {thread.review_note}</span>}
            </div>
            <MessageThread
              mine="EMPLOYEE"
              fetchMessages={() => self.getRequestThread(thread.id).then(r => r.messages)}
              onSend={(body) => self.replyRequest(thread.id, body)}
            />
          </div>
          <div className="modal-footer">
            <button className="btn btn-ghost" onClick={() => setThread(null)}>Close</button>
          </div>
        </Modal>
      )}
    </div>
  );
}
