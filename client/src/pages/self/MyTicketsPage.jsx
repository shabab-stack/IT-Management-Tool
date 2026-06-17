import { useState, useEffect } from 'react';
import * as self from '../../api/self.js';
import Modal from '../../components/common/Modal.jsx';
import Badge from '../../components/common/Badge.jsx';
import { usePortal, Empty, fmtDate, PRIORITIES, EMPTY_TICKET, TICKET_CATEGORIES } from './shared.jsx';

export default function MyTicketsPage() {
  const { tickets = [], reload } = usePortal();

  const [modal, setModal]         = useState(false);
  const [form, setForm]           = useState(EMPTY_TICKET);
  const [saving, setSaving]       = useState(false);
  const [formError, setFormError] = useState('');

  const [thread, setThread]       = useState(null);
  const [threadLoading, setTLoad] = useState(false);
  const [reply, setReply]         = useState('');
  const [sending, setSending]     = useState(false);

  async function submitTicket() {
    if (!form.title.trim()) { setFormError('Please describe the issue in the title.'); return; }
    setSaving(true); setFormError('');
    try { await self.createTicket(form); setModal(false); setForm(EMPTY_TICKET); reload(); }
    catch (e) { setFormError(e.message); }
    finally { setSaving(false); }
  }

  async function openThread(ticket) {
    setThread({ ticket, messages: [] }); setTLoad(true); setReply('');
    try { const data = await self.getTicketThread(ticket.id); setThread(data); }
    catch (e) { setThread({ ticket, messages: [], error: e.message }); }
    finally { setTLoad(false); }
  }

  // Live-refresh the open conversation (poll + on focus) so IT replies appear without reopening.
  useEffect(() => {
    if (!thread?.ticket?.id) return;
    let alive = true;
    const refetch = async () => {
      try { const data = await self.getTicketThread(thread.ticket.id); if (alive) setThread(data); } catch { /* ignore */ }
    };
    const id = setInterval(refetch, 10000);
    const onFocus = () => { if (document.visibilityState === 'visible') refetch(); };
    window.addEventListener('focus', onFocus);
    document.addEventListener('visibilitychange', onFocus);
    return () => {
      alive = false;
      clearInterval(id);
      window.removeEventListener('focus', onFocus);
      document.removeEventListener('visibilitychange', onFocus);
    };
  }, [thread?.ticket?.id]);

  async function sendReply() {
    if (!reply.trim()) return;
    setSending(true);
    try {
      await self.replyTicket(thread.ticket.id, reply);
      setReply('');
      const data = await self.getTicketThread(thread.ticket.id);
      setThread(data);
      reload();
    } catch (e) { alert(e.message); }
    finally { setSending(false); }
  }

  return (
    <div>
      <div className="section">
        <div className="section-header">
          <i className="ti ti-ticket" style={{ color: 'var(--primary)', fontSize: 16 }} />
          <div className="section-title">My Support Tickets</div>
          <div className="section-sub">{tickets.length}</div>
          <div className="section-actions">
            <button className="btn btn-primary" onClick={() => { setForm(EMPTY_TICKET); setFormError(''); setModal(true); }}>
              <i className="ti ti-plus" /> Raise a Ticket
            </button>
          </div>
        </div>
        {tickets.length === 0 ? <Empty icon="ti-ticket-off" text="You haven’t raised any tickets." />
          : <table>
              <thead><tr>{['Title', 'Priority', 'Status', 'Category', 'Raised', ''].map((h, i) => <th key={i}>{h}</th>)}</tr></thead>
              <tbody>
                {tickets.map(t => (
                  <tr key={t.id} onClick={() => openThread(t)} style={{ cursor: 'pointer' }}>
                    <td>
                      <span className="av-name">{t.title}</span>
                      {t.unread > 0 && <span className="badge badge-red" style={{ fontSize: 9, marginLeft: 6 }}>{t.unread} new</span>}
                    </td>
                    <td><Badge value={t.priority} /></td>
                    <td><Badge value={t.status} /></td>
                    <td style={{ color: 'var(--text2)' }}>{t.category || '—'}</td>
                    <td style={{ fontFamily: "'IBM Plex Mono',monospace", fontSize: 11, color: 'var(--text2)' }}>{fmtDate(t.created_at)}</td>
                    <td style={{ textAlign: 'right', color: 'var(--primary)', fontWeight: 600, fontSize: 11 }}>
                      <i className="ti ti-messages" /> View
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>}
      </div>

      {/* Raise ticket modal */}
      {modal && (
        <Modal title="Raise a Support Ticket" onClose={() => setModal(false)}>
          <div className="modal-body">
            {formError && <div className="field-error" style={{ marginBottom: 14 }}>{formError}</div>}
            <div className="form-group">
              <label>What’s the issue? *</label>
              <input value={form.title} onChange={e => setForm(f => ({ ...f, title: e.target.value }))} placeholder="e.g. Laptop won’t connect to Wi-Fi" />
            </div>
            <div className="form-group">
              <label>Details</label>
              <textarea rows={4} value={form.description} onChange={e => setForm(f => ({ ...f, description: e.target.value }))}
                        placeholder="Describe what’s happening…" style={{ resize: 'vertical' }} />
            </div>
            <div className="form-row">
              <div className="form-group">
                <label>Priority</label>
                <select value={form.priority} onChange={e => setForm(f => ({ ...f, priority: e.target.value }))}>
                  {PRIORITIES.map(p => <option key={p} value={p}>{p}</option>)}
                </select>
              </div>
              <div className="form-group">
                <label>Category</label>
                <select value={form.category} onChange={e => setForm(f => ({ ...f, category: e.target.value }))}>
                  <option value="">Select category…</option>
                  {TICKET_CATEGORIES.map(c => <option key={c} value={c}>{c}</option>)}
                </select>
              </div>
            </div>
          </div>
          <div className="modal-footer">
            <button className="btn btn-ghost" onClick={() => setModal(false)}>Cancel</button>
            <button className="btn btn-primary" onClick={submitTicket} disabled={saving}>{saving ? 'Submitting…' : 'Submit Ticket'}</button>
          </div>
        </Modal>
      )}

      {/* Conversation */}
      {thread && (
        <Modal title={thread.ticket.title} onClose={() => setThread(null)}>
          <div className="modal-body">
            <div style={{ display: 'flex', gap: 8, marginBottom: 14 }}>
              <Badge value={thread.ticket.priority} />
              <Badge value={thread.ticket.status} />
              {thread.ticket.category && <span className="chip" style={{ fontSize: 10 }}>{thread.ticket.category}</span>}
            </div>
            {thread.ticket.description && (
              <div style={{ fontSize: 12, color: 'var(--text1)', background: 'var(--bg3)', borderRadius: 8, padding: '10px 12px', marginBottom: 16, lineHeight: 1.5 }}>
                {thread.ticket.description}
              </div>
            )}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginBottom: 16 }}>
              {threadLoading && <p style={{ color: 'var(--text2)', fontSize: 12 }}>Loading conversation…</p>}
              {thread.error && <div className="field-error">{thread.error}</div>}
              {!threadLoading && !thread.error && thread.messages.length === 0 && (
                <p style={{ color: 'var(--text2)', fontSize: 12, textAlign: 'center', padding: '12px 0' }}>No replies yet. IT will respond here.</p>
              )}
              {thread.messages.map(m => (
                <div key={m.id} style={{ display: 'flex', flexDirection: 'column', alignItems: m.mine ? 'flex-end' : 'flex-start' }}>
                  <div style={{ maxWidth: '80%', background: m.mine ? 'var(--primary)' : 'var(--bg3)', color: m.mine ? '#fff' : 'var(--text1)', borderRadius: 10, padding: '8px 12px', fontSize: 12, lineHeight: 1.5, whiteSpace: 'pre-wrap' }}>
                    {m.body}
                  </div>
                  <div style={{ fontSize: 10, color: 'var(--text2)', marginTop: 3 }}>
                    {m.mine ? 'You' : (m.author_name || 'IT Support')} · {new Date(m.created_at).toLocaleString()}
                  </div>
                </div>
              ))}
            </div>
            <textarea placeholder="Reply to IT…" value={reply} onChange={e => setReply(e.target.value)} rows={3} style={{ resize: 'vertical', width: '100%' }} />
          </div>
          <div className="modal-footer">
            <button className="btn btn-ghost" onClick={() => setThread(null)}>Close</button>
            <button className="btn btn-primary" onClick={sendReply} disabled={sending || !reply.trim()}>{sending ? 'Sending…' : 'Send Reply'}</button>
          </div>
        </Modal>
      )}
    </div>
  );
}
