import { useState, useEffect } from 'react';
import { useAsync } from '../../hooks/useAsync.js';
import * as api from '../../api/tickets.js';
import * as usersApi from '../../api/users.js';
import { list as listEmployees } from '../../api/employees.js';
import Modal from '../../components/common/Modal.jsx';
import Badge from '../../components/common/Badge.jsx';
import { useAuth } from '../../store/authStore.jsx';
import { useConfirm } from '../../components/common/ConfirmProvider.jsx';

const EMPTY = { title: '', description: '', priority: 'MEDIUM', category: '', reporter_id: '', assignee_id: '' };
const STATUSES   = ['OPEN', 'IN_PROGRESS', 'PENDING', 'RESOLVED', 'CLOSED'];
const STATUS_LABEL = { OPEN: 'Open', IN_PROGRESS: 'In Progress', PENDING: 'Pending', RESOLVED: 'Resolved', CLOSED: 'Closed' };

// Turn the backend's terse transition error into something friendly for the popup.
function statusErrorMessage(err, target) {
  if (/illegal status transition/i.test(err?.message || '')) {
    return `This ticket can’t go straight to “${STATUS_LABEL[target] ?? target}”. Move it through the workflow first — for example mark it In Progress or Resolved, then close it.`;
  }
  return err?.message ?? 'Something went wrong. Please try again.';
}
const PRIORITIES = ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'];
const CATEGORIES = ['Hardware', 'Software', 'Access', 'Network', 'Other'];

const P_DOT = { CRITICAL: '#050505', HIGH: '#581b4e', MEDIUM: '#6f2863', LOW: '#9ca3af' };

// An OPEN ticket that was previously closed shows as REOPENED (display only).
const displayStatus = (t) => (t.status === 'OPEN' && t.closed_at) ? 'REOPENED' : t.status;

// Per-user "seen" tracking so opening a ticket clears its "new" badge until newer messages arrive.
const tSeenKey = (id, uid) => `ticketSeen:${id}:${uid ?? 'anon'}`;
const getTicketSeen = (id, uid) => Number(localStorage.getItem(tSeenKey(id, uid)) ?? -1);
const setTicketSeen = (id, uid, n) => { try { localStorage.setItem(tSeenKey(id, uid), String(n)); } catch { /* ignore */ } };

export default function TicketsPage() {
  const { user } = useAuth();
  const confirm = useConfirm();
  const { data: tickets, loading, error, reload } = useAsync(api.list);
  const { data: employees } = useAsync(listEmployees);
  const { data: itStaff }   = useAsync(usersApi.listITStaff);

  const [search, setSearch]           = useState('');
  const [filterStatus, setFilter]     = useState('ALL');
  const [filterPriority, setPriority] = useState('ALL');
  const [modal, setModal]             = useState(null);
  const [selected, setSelected]       = useState(null);
  const [form, setForm]               = useState(EMPTY);
  const [messages, setMessages]       = useState([]);
  const [msgBody, setMsgBody]         = useState('');
  const [isInternal, setIsInternal]   = useState(false);
  const [saving, setSaving]           = useState(false);
  const [formError, setFormError]     = useState('');

  const canSeeInternal = ['IT_ADMIN', 'IT_MANAGER'].includes(user?.role);

  // KPI calculations (derived from all tickets, not the filtered view)
  const allTickets = tickets ?? [];
  const todayStr = new Date().toDateString();
  const kpis = {
    open:          allTickets.filter(t => t.status === 'OPEN').length,
    inProgress:    allTickets.filter(t => t.status === 'IN_PROGRESS').length,
    resolvedToday: allTickets.filter(t => t.resolved_at && new Date(t.resolved_at).toDateString() === todayStr).length,
    avgResponse: (() => {
      const resolved = allTickets.filter(t => t.resolved_at);
      if (!resolved.length) return null;
      const avgMs = resolved.reduce((sum, t) => sum + (new Date(t.resolved_at) - new Date(t.created_at)), 0) / resolved.length;
      const mins = Math.round(avgMs / 60000);
      if (mins < 60) return `${mins}m`;
      const hrs = Math.round(mins / 60);
      if (hrs < 24) return `${hrs}h`;
      return `${Math.round(hrs / 24)}d`;
    })(),
  };

  const filtered = (tickets ?? []).filter(t => {
    const matchSearch   = `${t.title} ${t.category ?? ''}`.toLowerCase().includes(search.toLowerCase());
    const matchStatus   = filterStatus === 'ALL'   || t.status === filterStatus;
    const matchPriority = filterPriority === 'ALL' || t.priority === filterPriority;
    return matchSearch && matchStatus && matchPriority;
  });

  function openCreate() { setForm(EMPTY); setFormError(''); setModal('create'); }

  async function openDetail(t) {
    setSelected(t); setMsgBody(''); setIsInternal(false); setModal('detail');
    setTicketSeen(t.id, user?.id, t.unread || 0);   // opening = seen → clears the "new" badge
    const msgs = await api.messages(t.id);
    setMessages(msgs);
  }

  function close() { setModal(null); setSelected(null); setMessages([]); }

  // Live-refresh the open conversation: poll every 10s and on tab focus, so
  // replies from the employee appear without reopening/refreshing.
  useEffect(() => {
    if (modal !== 'detail' || !selected?.id) return;
    let alive = true;
    const refetch = async () => {
      try { const msgs = await api.messages(selected.id); if (alive) setMessages(msgs); } catch { /* ignore */ }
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
  }, [modal, selected?.id]);

  async function handleCreate() {
    if (!form.title.trim()) { setFormError('Title is required.'); return; }
    setSaving(true); setFormError('');
    try { await api.create(form); reload(); close(); }
    catch (e) { setFormError(e.message); }
    finally { setSaving(false); }
  }

  async function handleStatusChange(ticketId, status) {
    try { await api.update(ticketId, { status }); reload(); }
    catch (e) { confirm({ alert: true, title: 'Can’t change status', message: statusErrorMessage(e, status) }); }
  }

  async function handleAssign(ticketId, assigneeId) {
    try { await api.update(ticketId, { assignee_id: assigneeId || null }); reload(); }
    catch (e) { confirm({ alert: true, title: 'Couldn’t assign ticket', message: e.message }); }
  }

  async function handleAssignFromDetail(assigneeId) {
    try {
      const updated = await api.update(selected.id, { assignee_id: assigneeId || null });
      setSelected(s => ({ ...s, assignee_id: updated.assignee_id, assignee_name: (itStaff ?? []).find(u => u.id === assigneeId)?.full_name ?? null }));
      reload();
    } catch (e) { confirm({ alert: true, title: 'Couldn’t assign ticket', message: e.message }); }
  }

  async function handleStatusFromDetail(status) {
    if (status === selected.status) return;
    try {
      await api.update(selected.id, { status });
      setSelected(s => ({ ...s, status }));
      reload();
    } catch (e) { confirm({ alert: true, title: 'Can’t change status', message: statusErrorMessage(e, status) }); }
  }

  async function handleSendMessage() {
    if (!msgBody.trim()) return;
    setSaving(true);
    try {
      const msg = await api.addMessage(selected.id, { body: msgBody, is_internal: isInternal });
      setMessages(m => [...m, msg]);
      setMsgBody('');
    } catch (e) { confirm({ alert: true, title: 'Message not sent', message: e.message }); }
    finally { setSaving(false); }
  }

  return (
    <div>

      {/* KPI row */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 14, marginBottom: 16 }}>
        {[
          { label: 'OPEN',           value: kpis.open,          color: 'var(--primary)' },
          { label: 'IN PROGRESS',    value: kpis.inProgress,    color: '#d97706' },
          { label: 'RESOLVED TODAY', value: kpis.resolvedToday, color: '#16a34a' },
          { label: 'AVG RESPONSE',   value: kpis.avgResponse ?? '—', color: 'var(--text1)' },
        ].map(k => (
          <div key={k.label} className="section" style={{ margin: 0, padding: '18px 22px' }}>
            <div style={{ fontSize: 10, fontWeight: 800, color: 'var(--text2)', textTransform: 'uppercase', letterSpacing: '.8px', marginBottom: 6 }}>
              {k.label}
            </div>
            <div style={{ fontSize: 28, fontWeight: 800, color: k.color, lineHeight: 1 }}>
              {k.value}
            </div>
          </div>
        ))}
      </div>

      <div className="section">
        <div className="section-header">
          <i className="ti ti-ticket" style={{ color: 'var(--primary)', fontSize: 16 }} />
          <div className="section-title">IT Support Tickets</div>
          <div className="section-sub">{filtered.length} tickets</div>
          <div className="section-actions">
            <div className="search-box">
              <i className="ti ti-search" style={{ color: 'var(--text2)', fontSize: 14 }} />
              <input placeholder="Search title or category…" value={search} onChange={e => setSearch(e.target.value)} />
            </div>
            <select value={filterStatus} onChange={e => setFilter(e.target.value)} style={{ width: 'auto', padding: '8px 12px', fontSize: 12, minHeight: 34 }}>
              <option value="ALL">All statuses</option>
              {STATUSES.map(s => <option key={s}>{s}</option>)}
            </select>
            <select value={filterPriority} onChange={e => setPriority(e.target.value)} style={{ width: 'auto', padding: '8px 12px', fontSize: 12, minHeight: 34 }}>
              <option value="ALL">All priorities</option>
              {PRIORITIES.map(p => <option key={p}>{p}</option>)}
            </select>
            <button className="btn btn-primary" onClick={openCreate}>
              <i className="ti ti-plus" /> New Ticket
            </button>
          </div>
        </div>

        {error && <div className="field-error" style={{ margin: '12px 18px' }}>{error}</div>}

        <table>
          <thead>
            <tr>
              {['Title', 'Raised By', 'Priority', 'Status', 'Assigned To', 'Category', 'Created'].map(h => <th key={h}>{h}</th>)}
            </tr>
          </thead>
          <tbody>
            {loading && <tr><td colSpan={7} className="empty-row">Loading…</td></tr>}
            {!loading && filtered.length === 0 && <tr><td colSpan={7} className="empty-row">No tickets found.</td></tr>}
            {filtered.map(t => (
              <tr key={t.id} style={{ cursor: 'pointer' }} onClick={() => openDetail(t)}>
                <td>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <span style={{ width: 8, height: 8, borderRadius: '50%', background: P_DOT[t.priority] ?? '#9ca3af', flexShrink: 0 }} />
                    <span style={{ fontWeight: 600, fontSize: 12 }}>{t.title}</span>
                    {t.unread > 0 && t.unread !== getTicketSeen(t.id, user?.id) && <span className="badge badge-red" style={{ fontSize: 9 }}>{t.unread} new</span>}
                  </div>
                </td>
                <td>
                  {t.reporter_name
                    ? <span style={{ fontSize: 12, color: 'var(--text1)', fontWeight: 500 }}>{t.reporter_name}</span>
                    : <span style={{ fontSize: 12, color: 'var(--text2)' }}>—</span>}
                </td>
                <td><Badge value={t.priority} /></td>
                <td><Badge value={displayStatus(t)} /></td>
                <td>
                  {t.assignee_name
                    ? <span style={{ fontSize: 12, color: 'var(--text1)' }}>{t.assignee_name}</span>
                    : <span className="badge" style={{ fontSize: 10, background: '#e0f2fe', color: '#0369a1', border: '1px solid #bae6fd' }}>Unassigned</span>
                  }
                </td>
                <td>{t.category ?? '—'}</td>
                <td style={{ fontFamily: "'IBM Plex Mono',monospace", fontSize: 11, color: 'var(--text2)' }}>
                  {new Date(t.created_at).toLocaleDateString()}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Create */}
      {modal === 'create' && (
        <Modal title="New Ticket" onClose={close}>
          <div className="modal-body">
            {formError && <div className="field-error" style={{ marginBottom: 14 }}>{formError}</div>}
            <div className="form-group"><label>Title *</label><input value={form.title} onChange={e => setForm(f => ({ ...f, title: e.target.value }))} placeholder="Describe the issue…" /></div>
            <div className="form-group"><label>Description</label><textarea value={form.description} onChange={e => setForm(f => ({ ...f, description: e.target.value }))} placeholder="Additional details…" /></div>
            <div className="form-row">
              <div className="form-group">
                <label>Priority</label>
                <select value={form.priority} onChange={e => setForm(f => ({ ...f, priority: e.target.value }))}>
                  {PRIORITIES.map(p => <option key={p}>{p}</option>)}
                </select>
              </div>
              <div className="form-group">
                <label>Category</label>
                <select value={form.category} onChange={e => setForm(f => ({ ...f, category: e.target.value }))}>
                  <option value="">Select…</option>
                  {CATEGORIES.map(c => <option key={c}>{c}</option>)}
                </select>
              </div>
            </div>
            <div className="form-row">
              <div className="form-group">
                <label>Reporter (employee)</label>
                <select value={form.reporter_id} onChange={e => setForm(f => ({ ...f, reporter_id: e.target.value }))}>
                  <option value="">Select employee…</option>
                  {(employees ?? []).map(e => <option key={e.id} value={e.id}>{e.full_name}</option>)}
                </select>
              </div>
              <div className="form-group">
                <label>Assign to (optional)</label>
                <select value={form.assignee_id} onChange={e => setForm(f => ({ ...f, assignee_id: e.target.value }))}>
                  <option value="">Unassigned</option>
                  {(itStaff ?? []).map(s => <option key={s.id} value={s.id}>{s.full_name}</option>)}
                </select>
              </div>
            </div>
          </div>
          <div className="modal-footer">
            <button className="btn btn-ghost" onClick={close}>Cancel</button>
            <button className="btn btn-primary" onClick={handleCreate} disabled={saving}>{saving ? 'Creating…' : 'Create Ticket'}</button>
          </div>
        </Modal>
      )}

      {/* Detail + thread */}
      {modal === 'detail' && selected && (
        <Modal title={selected.title} onClose={close}>
          <div className="modal-body">
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 12 }}>
              <Badge value={selected.priority} />
              <Badge value={displayStatus(selected)} />
              {selected.category && <span className="chip">{selected.category}</span>}
            </div>

            {/* Reporter row */}
            {selected.reporter_name && (
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 8, padding: '8px 12px', background: 'var(--bg3)', borderRadius: 8 }}>
                <i className="ti ti-user" style={{ color: 'var(--text2)', fontSize: 14, flexShrink: 0 }} />
                <span style={{ fontSize: 12, color: 'var(--text2)', flexShrink: 0 }}>Raised by</span>
                <span style={{ fontSize: 12, color: 'var(--text1)', fontWeight: 600 }}>{selected.reporter_name}</span>
              </div>
            )}

            {/* Status + Assignee row */}
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, marginBottom: 14 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '10px 12px', background: 'var(--bg3)', borderRadius: 8 }}>
                <i className="ti ti-circle-check" style={{ color: 'var(--primary)', fontSize: 15, flexShrink: 0 }} />
                <span style={{ fontSize: 12, color: 'var(--text2)', flexShrink: 0 }}>Status</span>
                <select
                  value={selected.status}
                  onChange={e => handleStatusFromDetail(e.target.value)}
                  style={{ flex: 1, padding: '5px 8px', fontSize: 12, minHeight: 'unset', height: 30, border: '1px solid var(--border)', borderRadius: 6, background: '#fff', color: '#111' }}
                >
                  {STATUSES.map(s => <option key={s} value={s}>{s.replace('_', ' ')}</option>)}
                </select>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '10px 12px', background: 'var(--bg3)', borderRadius: 8 }}>
                <i className="ti ti-user-circle" style={{ color: 'var(--primary)', fontSize: 15, flexShrink: 0 }} />
                <span style={{ fontSize: 12, color: 'var(--text2)', flexShrink: 0 }}>Assigned to</span>
                <select
                  value={selected.assignee_id ?? ''}
                  onChange={e => handleAssignFromDetail(e.target.value)}
                  style={{ flex: 1, padding: '5px 8px', fontSize: 12, minHeight: 'unset', height: 30, border: '1px solid var(--border)', borderRadius: 6, background: '#fff', color: '#111' }}
                >
                  <option value="">Unassigned</option>
                  {(itStaff ?? []).map(s => <option key={s.id} value={s.id}>{s.full_name}</option>)}
                </select>
              </div>
            </div>

            {selected.description && (
              <p style={{ fontSize: 12, color: 'var(--text1)', marginBottom: 16, background: 'var(--bg3)', padding: '10px 12px', borderRadius: 8, lineHeight: 1.6 }}>
                {selected.description}
              </p>
            )}

            <div style={{ fontSize: 10, fontWeight: 800, color: 'var(--text2)', textTransform: 'uppercase', letterSpacing: '.8px', marginBottom: 8 }}>Thread</div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10, maxHeight: 260, overflowY: 'auto', marginBottom: 16 }}>
              {messages.length === 0 && <p style={{ color: 'var(--text2)', fontSize: 12, textAlign: 'center', padding: '12px 0' }}>No messages yet.</p>}
              {messages.map(m => {
                const isIT = m.author_kind === 'IT';
                return (
                  <div key={m.id} style={{ display: 'flex', flexDirection: 'column', alignItems: isIT ? 'flex-end' : 'flex-start' }}>
                    {m.is_internal && (
                      <div style={{ fontSize: 9, color: 'var(--primary)', fontWeight: 700, marginBottom: 2, textTransform: 'uppercase', letterSpacing: '.5px' }}>🔒 Internal note</div>
                    )}
                    <div style={{
                      maxWidth: '80%',
                      background: m.is_internal ? 'var(--primary-soft)' : isIT ? 'var(--primary)' : 'var(--bg3)',
                      color: isIT && !m.is_internal ? '#fff' : 'var(--text1)',
                      borderRadius: 10,
                      padding: '8px 12px',
                      fontSize: 12,
                      lineHeight: 1.5,
                      whiteSpace: 'pre-wrap',
                      border: m.is_internal ? '1px solid var(--primary)' : 'none',
                    }}>
                      {m.body}
                    </div>
                    <div style={{ fontSize: 10, color: 'var(--text2)', marginTop: 3 }}>
                      {isIT ? (m.author_name || 'IT Support') : (m.author_name || 'Employee')} · {new Date(m.created_at).toLocaleString()}
                    </div>
                  </div>
                );
              })}
            </div>

            <textarea
              placeholder="Write a message…"
              value={msgBody}
              onChange={e => setMsgBody(e.target.value)}
              style={{ minHeight: 60 }}
            />
            {canSeeInternal && (
              <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, marginTop: 8, cursor: 'pointer', textTransform: 'none', letterSpacing: 0, fontWeight: 500, color: 'var(--text1)' }}>
                <input type="checkbox" checked={isInternal} onChange={e => setIsInternal(e.target.checked)} style={{ width: 'auto' }} />
                Internal note (not visible to reporter)
              </label>
            )}
          </div>
          <div className="modal-footer">
            <button className="btn btn-ghost" onClick={close}>Close</button>
            <button className="btn btn-primary" onClick={handleSendMessage} disabled={saving || !msgBody.trim()}>
              {saving ? 'Sending…' : 'Send Message'}
            </button>
          </div>
        </Modal>
      )}
    </div>
  );
}
