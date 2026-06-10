import { useState } from 'react';
import { useAsync } from '../../hooks/useAsync.js';
import * as api from '../../api/tickets.js';
import * as usersApi from '../../api/users.js';
import { list as listEmployees } from '../../api/employees.js';
import Modal from '../../components/common/Modal.jsx';
import Badge from '../../components/common/Badge.jsx';
import ActionMenu from '../../components/common/ActionMenu.jsx';
import { useAuth } from '../../store/authStore.jsx';

const EMPTY = { title: '', description: '', priority: 'MEDIUM', category: '', reporter_id: '', assignee_id: '' };
const STATUSES   = ['OPEN', 'IN_PROGRESS', 'PENDING', 'RESOLVED', 'CLOSED'];
const PRIORITIES = ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'];
const CATEGORIES = ['Hardware', 'Software', 'Access', 'Network', 'Other'];

const P_DOT = { CRITICAL: '#050505', HIGH: '#581b4e', MEDIUM: '#6f2863', LOW: '#9ca3af' };

export default function TicketsPage() {
  const { user } = useAuth();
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

  const filtered = (tickets ?? []).filter(t => {
    const matchSearch   = `${t.title} ${t.category ?? ''}`.toLowerCase().includes(search.toLowerCase());
    const matchStatus   = filterStatus === 'ALL'   || t.status === filterStatus;
    const matchPriority = filterPriority === 'ALL' || t.priority === filterPriority;
    return matchSearch && matchStatus && matchPriority;
  });

  function openCreate() { setForm(EMPTY); setFormError(''); setModal('create'); }

  async function openDetail(t) {
    setSelected(t); setMsgBody(''); setIsInternal(false); setModal('detail');
    const msgs = await api.messages(t.id);
    setMessages(msgs);
  }

  function close() { setModal(null); setSelected(null); setMessages([]); }

  async function handleCreate() {
    if (!form.title.trim()) { setFormError('Title is required.'); return; }
    setSaving(true); setFormError('');
    try { await api.create(form); reload(); close(); }
    catch (e) { setFormError(e.message); }
    finally { setSaving(false); }
  }

  async function handleStatusChange(ticketId, status) {
    try { await api.update(ticketId, { status }); reload(); }
    catch (e) { alert(e.message); }
  }

  async function handleAssign(ticketId, assigneeId) {
    try { await api.update(ticketId, { assignee_id: assigneeId || null }); reload(); }
    catch (e) { alert(e.message); }
  }

  async function handleAssignFromDetail(assigneeId) {
    try {
      const updated = await api.update(selected.id, { assignee_id: assigneeId || null });
      setSelected(s => ({ ...s, assignee_id: updated.assignee_id, assignee_name: (itStaff ?? []).find(u => u.id === assigneeId)?.full_name ?? null }));
      reload();
    } catch (e) { alert(e.message); }
  }

  async function handleSendMessage() {
    if (!msgBody.trim()) return;
    setSaving(true);
    try {
      const msg = await api.addMessage(selected.id, { body: msgBody, is_internal: isInternal });
      setMessages(m => [...m, msg]);
      setMsgBody('');
    } catch (e) { alert(e.message); }
    finally { setSaving(false); }
  }

  const slaBreached = (t) => t.sla_deadline && new Date(t.sla_deadline) < Date.now() && !['RESOLVED', 'CLOSED'].includes(t.status);

  return (
    <div>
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
              {['Title', 'Priority', 'Status', 'Assigned To', 'Category', 'SLA', 'Created'].map(h => <th key={h}>{h}</th>)}
              <th className="th-actions"></th>
            </tr>
          </thead>
          <tbody>
            {loading && <tr><td colSpan={8} className="empty-row">Loading…</td></tr>}
            {!loading && filtered.length === 0 && <tr><td colSpan={8} className="empty-row">No tickets found.</td></tr>}
            {filtered.map(t => (
              <tr key={t.id} style={{ cursor: 'pointer', ...(slaBreached(t) ? { background: 'rgba(88,27,78,.06)' } : {}) }} onClick={() => openDetail(t)}>
                <td>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <span style={{ width: 8, height: 8, borderRadius: '50%', background: P_DOT[t.priority] ?? '#9ca3af', flexShrink: 0 }} />
                    <span style={{ fontWeight: 600, fontSize: 12 }}>{t.title}</span>
                    {slaBreached(t) && <span className="badge badge-red" style={{ fontSize: 9 }}>SLA</span>}
                  </div>
                </td>
                <td><Badge value={t.priority} /></td>
                <td><Badge value={t.status} /></td>
                <td>
                  {t.assignee_name
                    ? <span style={{ fontSize: 12, color: 'var(--text1)' }}>{t.assignee_name}</span>
                    : <span className="badge" style={{ fontSize: 10, background: '#e0f2fe', color: '#0369a1', border: '1px solid #bae6fd' }}>Unassigned</span>
                  }
                </td>
                <td>{t.category ?? '—'}</td>
                <td style={{ fontFamily: "'IBM Plex Mono',monospace", fontSize: 11, color: slaBreached(t) ? '#991b1b' : 'var(--text2)' }}>
                  {t.sla_deadline ? new Date(t.sla_deadline).toLocaleDateString() : '—'}
                </td>
                <td style={{ fontFamily: "'IBM Plex Mono',monospace", fontSize: 11, color: 'var(--text2)' }}>
                  {new Date(t.created_at).toLocaleDateString()}
                </td>
                <td className="td-actions" onClick={e => e.stopPropagation()}>
                  <ActionMenu items={[
                    { label: 'View Details', icon: 'ti-eye', onClick: () => openDetail(t) },
                    { divider: true },
                    { label: 'Assign to…', icon: 'ti-user-plus', disabled: true },
                    ...(itStaff ?? []).map(s => ({
                      label: s.full_name,
                      icon: t.assignee_id === s.id ? 'ti-user-check' : 'ti-user',
                      onClick: () => handleAssign(t.id, s.id),
                    })),
                    { label: 'Unassign', icon: 'ti-user-minus', onClick: () => handleAssign(t.id, null), disabled: !t.assignee_id },
                    { divider: true },
                    ...STATUSES
                      .filter(s => s !== t.status && (s !== 'CLOSED' || t.status === 'RESOLVED'))
                      .map(s => ({
                        label: `→ ${s.replace('_', ' ')}`,
                        icon: 'ti-arrow-right',
                        onClick: () => handleStatusChange(t.id, s),
                        disabled: ['RESOLVED', 'CLOSED'].includes(t.status),
                      })),
                  ]} />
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
              <Badge value={selected.status} />
              {selected.category && <span className="chip">{selected.category}</span>}
              {selected.sla_deadline && (
                <span className="chip" style={slaBreached(selected) ? { color: '#991b1b', background: '#fee2e2' } : {}}>
                  SLA: {new Date(selected.sla_deadline).toLocaleDateString()}
                </span>
              )}
            </div>

            {/* Assignee row */}
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 14, padding: '10px 12px', background: 'var(--bg3)', borderRadius: 8 }}>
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
