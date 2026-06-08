import { useState } from 'react';
import { useAsync } from '../../hooks/useAsync.js';
import * as api from '../../api/tickets.js';
import { list as listEmployees } from '../../api/employees.js';
import Modal from '../../components/common/Modal.jsx';
import Badge from '../../components/common/Badge.jsx';
import { useAuth } from '../../store/authStore.jsx';

const EMPTY = { title: '', description: '', priority: 'MEDIUM', category: '', reporter_id: '', assignee_id: '' };
const STATUSES  = ['OPEN', 'IN_PROGRESS', 'PENDING', 'RESOLVED', 'CLOSED'];
const PRIORITIES = ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'];
const CATEGORIES = ['Hardware', 'Software', 'Access', 'Network', 'Other'];

export default function TicketsPage() {
  const { user } = useAuth();
  const { data: tickets, loading, error, reload } = useAsync(api.list);
  const { data: employees } = useAsync(listEmployees);

  const [search, setSearch]         = useState('');
  const [filterStatus, setFilter]   = useState('ALL');
  const [filterPriority, setPriority] = useState('ALL');
  const [modal, setModal]           = useState(null);
  const [selected, setSelected]     = useState(null);
  const [form, setForm]             = useState(EMPTY);
  const [messages, setMessages]     = useState([]);
  const [msgBody, setMsgBody]       = useState('');
  const [isInternal, setIsInternal] = useState(false);
  const [saving, setSaving]         = useState(false);
  const [formError, setFormError]   = useState('');

  const canSeeInternal = ['IT_ADMIN', 'IT_MANAGER'].includes(user?.role);

  const filtered = (tickets ?? []).filter(t => {
    const matchSearch   = `${t.title} ${t.category ?? ''}`.toLowerCase().includes(search.toLowerCase());
    const matchStatus   = filterStatus === 'ALL' || t.status === filterStatus;
    const matchPriority = filterPriority === 'ALL' || t.priority === filterPriority;
    return matchSearch && matchStatus && matchPriority;
  });

  function openCreate() { setForm(EMPTY); setFormError(''); setModal('create'); }

  async function openDetail(t) {
    setSelected(t); setMsgBody(''); setIsInternal(false);
    setModal('detail');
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

  const slaBreached = (t) => t.sla_deadline && new Date(t.sla_deadline) < Date.now() && !['RESOLVED','CLOSED'].includes(t.status);

  return (
    <div style={S.page}>
      <div style={S.header}>
        <h1 style={S.title}>Support Tickets</h1>
        <button style={S.primaryBtn} onClick={openCreate}>+ New Ticket</button>
      </div>

      <div style={S.toolbar}>
        <input style={S.search} placeholder="Search title or category…" value={search} onChange={e => setSearch(e.target.value)} />
        <select style={S.select} value={filterStatus} onChange={e => setFilter(e.target.value)}>
          <option value="ALL">All statuses</option>
          {STATUSES.map(s => <option key={s}>{s}</option>)}
        </select>
        <select style={S.select} value={filterPriority} onChange={e => setPriority(e.target.value)}>
          <option value="ALL">All priorities</option>
          {PRIORITIES.map(p => <option key={p}>{p}</option>)}
        </select>
      </div>

      {error && <p style={S.error}>{error}</p>}

      <div style={S.tableWrap}>
        <table style={S.table}>
          <thead>
            <tr style={S.thead}>
              {['Title', 'Priority', 'Status', 'Category', 'SLA deadline', 'Created', 'Actions'].map(h => <th key={h} style={S.th}>{h}</th>)}
            </tr>
          </thead>
          <tbody>
            {loading && <tr><td colSpan={7} style={S.empty}>Loading…</td></tr>}
            {!loading && filtered.length === 0 && <tr><td colSpan={7} style={S.empty}>No tickets found.</td></tr>}
            {filtered.map(t => (
              <tr key={t.id} style={{ ...S.tr, ...(slaBreached(t) ? S.breachedRow : {}) }}>
                <td style={S.td}>
                  <span style={{ fontWeight: 600 }}>{t.title}</span>
                  {slaBreached(t) && <span style={S.slaTag}> ⚠️ SLA</span>}
                </td>
                <td style={S.td}><Badge value={t.priority} /></td>
                <td style={S.td}><Badge value={t.status} /></td>
                <td style={S.td}>{t.category ?? '—'}</td>
                <td style={S.td}>{t.sla_deadline ? new Date(t.sla_deadline).toLocaleString() : '—'}</td>
                <td style={S.td}>{new Date(t.created_at).toLocaleDateString()}</td>
                <td style={S.tdActions}>
                  <button style={S.actionBtn} onClick={() => openDetail(t)}>View</button>
                  {!['RESOLVED','CLOSED'].includes(t.status) && (
                    <select style={S.miniSelect} value={t.status} onChange={e => handleStatusChange(t.id, e.target.value)}>
                      {STATUSES.filter(s => s !== 'CLOSED' || t.status === 'RESOLVED').map(s => <option key={s} value={s}>{s.replace('_',' ')}</option>)}
                    </select>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p style={S.count}>{filtered.length} ticket{filtered.length !== 1 ? 's' : ''}</p>

      {/* Create ticket */}
      {modal === 'create' && (
        <Modal title="New Ticket" onClose={close}>
          {formError && <p style={S.error}>{formError}</p>}
          <div style={S.formGrid}>
            <Field label="Title *" value={form.title} onChange={v => setForm(f => ({ ...f, title: v }))} />
            <div>
              <label style={S.label}>Description</label>
              <textarea style={{ ...S.input, height: 80, resize: 'vertical' }} value={form.description} onChange={e => setForm(f => ({ ...f, description: e.target.value }))} />
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
              <div>
                <label style={S.label}>Priority</label>
                <select style={S.input} value={form.priority} onChange={e => setForm(f => ({ ...f, priority: e.target.value }))}>
                  {PRIORITIES.map(p => <option key={p}>{p}</option>)}
                </select>
              </div>
              <div>
                <label style={S.label}>Category</label>
                <select style={S.input} value={form.category} onChange={e => setForm(f => ({ ...f, category: e.target.value }))}>
                  <option value="">Select…</option>
                  {CATEGORIES.map(c => <option key={c}>{c}</option>)}
                </select>
              </div>
            </div>
            <div>
              <label style={S.label}>Reporter (employee)</label>
              <select style={S.input} value={form.reporter_id} onChange={e => setForm(f => ({ ...f, reporter_id: e.target.value }))}>
                <option value="">Select employee…</option>
                {(employees ?? []).map(e => <option key={e.id} value={e.id}>{e.full_name}</option>)}
              </select>
            </div>
          </div>
          <div style={S.footer}>
            <button style={S.ghostBtn} onClick={close}>Cancel</button>
            <button style={S.primaryBtn} onClick={handleCreate} disabled={saving}>
              {saving ? 'Creating…' : 'Create Ticket'}
            </button>
          </div>
        </Modal>
      )}

      {/* Ticket detail + thread */}
      {modal === 'detail' && selected && (
        <Modal title={selected.title} onClose={close}>
          <div style={S.detailMeta}>
            <Badge value={selected.priority} />
            <Badge value={selected.status} />
            {selected.category && <span style={S.metaChip}>{selected.category}</span>}
            {selected.sla_deadline && <span style={{ ...S.metaChip, ...(slaBreached(selected) ? { color: '#dc2626' } : {}) }}>SLA: {new Date(selected.sla_deadline).toLocaleString()}</span>}
          </div>
          {selected.description && <p style={S.desc}>{selected.description}</p>}

          <h3 style={S.threadTitle}>Thread</h3>
          <div style={S.thread}>
            {messages.length === 0 && <p style={{ color: '#9ca3af', fontSize: 13 }}>No messages yet.</p>}
            {messages.map(m => (
              <div key={m.id} style={{ ...S.message, ...(m.is_internal ? S.internalMsg : {}) }}>
                <div style={S.msgMeta}>{m.is_internal ? '🔒 Internal · ' : ''}{new Date(m.created_at).toLocaleString()}</div>
                <div style={S.msgBody}>{m.body}</div>
              </div>
            ))}
          </div>

          <div style={S.replyBox}>
            <textarea style={{ ...S.input, height: 64, resize: 'vertical' }} placeholder="Write a message…" value={msgBody} onChange={e => setMsgBody(e.target.value)} />
            {canSeeInternal && (
              <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 13, marginTop: 6, cursor: 'pointer' }}>
                <input type="checkbox" checked={isInternal} onChange={e => setIsInternal(e.target.checked)} />
                Internal note (not visible to reporter)
              </label>
            )}
            <div style={{ ...S.footer, marginTop: 10 }}>
              <button style={S.primaryBtn} onClick={handleSendMessage} disabled={saving || !msgBody.trim()}>
                {saving ? 'Sending…' : 'Send'}
              </button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}

function Field({ label, value, onChange }) {
  return (
    <div>
      <label style={S.label}>{label}</label>
      <input style={S.input} value={value} onChange={e => onChange(e.target.value)} />
    </div>
  );
}

const S = {
  page:        { padding: 32 },
  header:      { display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 },
  title:       { margin: 0, fontSize: 24, fontWeight: 700 },
  toolbar:     { display: 'flex', gap: 10, marginBottom: 16, flexWrap: 'wrap' },
  search:      { flex: 1, minWidth: 200, maxWidth: 340, padding: '8px 12px', borderRadius: 8, border: '1px solid #d1d5db', fontSize: 14, boxSizing: 'border-box' },
  select:      { padding: '8px 12px', borderRadius: 8, border: '1px solid #d1d5db', fontSize: 14, background: '#fff' },
  miniSelect:  { padding: '3px 6px', borderRadius: 5, border: '1px solid #d1d5db', fontSize: 12, background: '#fff', cursor: 'pointer' },
  tableWrap:   { overflowX: 'auto', border: '1px solid #e5e7eb', borderRadius: 10 },
  table:       { width: '100%', borderCollapse: 'collapse' },
  thead:       { background: '#f9fafb' },
  th:          { padding: '10px 14px', textAlign: 'left', fontSize: 12, fontWeight: 600, color: '#6b7280', textTransform: 'uppercase', letterSpacing: '.5px' },
  tr:          { borderTop: '1px solid #f3f4f6' },
  breachedRow: { background: '#fff7ed' },
  td:          { padding: '12px 14px', fontSize: 14, verticalAlign: 'middle' },
  tdActions:   { padding: '10px 14px', display: 'flex', gap: 6, alignItems: 'center' },
  slaTag:      { color: '#dc2626', fontSize: 12, fontWeight: 600 },
  empty:       { padding: 24, textAlign: 'center', color: '#9ca3af', fontSize: 14 },
  count:       { fontSize: 13, color: '#9ca3af', marginTop: 10 },
  detailMeta:  { display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 12 },
  metaChip:    { background: '#f3f4f6', borderRadius: 9999, padding: '2px 10px', fontSize: 12, color: '#374151' },
  desc:        { fontSize: 14, color: '#374151', marginBottom: 16, background: '#f9fafb', padding: 12, borderRadius: 8 },
  threadTitle: { fontSize: 14, fontWeight: 600, margin: '0 0 8px' },
  thread:      { display: 'flex', flexDirection: 'column', gap: 8, maxHeight: 260, overflowY: 'auto', marginBottom: 16 },
  message:     { background: '#f9fafb', borderRadius: 8, padding: '8px 12px' },
  internalMsg: { background: '#fef9c3', borderLeft: '3px solid #eab308' },
  msgMeta:     { fontSize: 11, color: '#9ca3af', marginBottom: 4 },
  msgBody:     { fontSize: 14 },
  replyBox:    {},
  primaryBtn:  { padding: '8px 18px', background: '#2563eb', color: '#fff', border: 'none', borderRadius: 8, cursor: 'pointer', fontWeight: 600, fontSize: 14 },
  ghostBtn:    { padding: '8px 18px', background: '#f3f4f6', color: '#374151', border: '1px solid #d1d5db', borderRadius: 8, cursor: 'pointer', fontSize: 14 },
  actionBtn:   { padding: '4px 10px', background: 'none', border: '1px solid #e5e7eb', borderRadius: 6, cursor: 'pointer', fontSize: 13 },
  formGrid:    { display: 'flex', flexDirection: 'column', gap: 12 },
  label:       { display: 'block', fontSize: 13, fontWeight: 500, marginBottom: 4 },
  input:       { padding: '8px 10px', border: '1px solid #d1d5db', borderRadius: 6, fontSize: 14, width: '100%', boxSizing: 'border-box' },
  footer:      { display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 24 },
  error:       { color: '#dc2626', fontSize: 13, margin: '0 0 12px' },
};
