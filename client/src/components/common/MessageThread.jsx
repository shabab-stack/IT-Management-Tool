import { useState, useEffect } from 'react';

/**
 * Reusable conversation thread (employee ↔ IT). Live-polls every 10s.
 *   fetchMessages: () => Promise<message[]>   (message: { id, body, author_kind, author_name, created_at })
 *   onSend:        (body) => Promise<any>
 *   mine:          which author_kind is the current viewer — their messages sit on the
 *                  right (default 'IT' for the admin view; pass 'EMPLOYEE' for the portal).
 */
export default function MessageThread({ fetchMessages, onSend, mine = 'IT', height = 240 }) {
  const [messages, setMessages] = useState([]);
  const [body, setBody] = useState('');
  const [sending, setSending] = useState(false);

  async function load() {
    try { setMessages((await fetchMessages()) ?? []); } catch { /* ignore */ }
  }

  useEffect(() => {
    load();
    const onVisible = () => { if (document.visibilityState === 'visible') load(); };
    const id = setInterval(onVisible, 10000);
    window.addEventListener('focus', onVisible);
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      clearInterval(id);
      window.removeEventListener('focus', onVisible);
      document.removeEventListener('visibilitychange', onVisible);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function send() {
    if (!body.trim()) return;
    setSending(true);
    try { await onSend(body.trim()); setBody(''); await load(); }
    catch (e) { alert(e.message); }
    finally { setSending(false); }
  }

  return (
    <div>
      <div style={{ fontSize: 10, fontWeight: 800, color: 'var(--text2)', textTransform: 'uppercase', letterSpacing: '.8px', margin: '6px 0 8px' }}>
        Conversation
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10, maxHeight: height, overflowY: 'auto', marginBottom: 12 }}>
        {messages.length === 0 && (
          <p style={{ color: 'var(--text2)', fontSize: 12, textAlign: 'center', padding: '8px 0' }}>
            No messages yet — start the conversation below.
          </p>
        )}
        {messages.map(m => {
          const isMine = m.author_kind === mine;            // viewer's own messages → right
          const isIT = m.author_kind === 'IT' || m.author_kind === 'SYSTEM';
          return (
            <div key={m.id} style={{ display: 'flex', flexDirection: 'column', alignItems: isMine ? 'flex-end' : 'flex-start' }}>
              <div style={{ maxWidth: '80%', background: isMine ? 'var(--primary)' : 'var(--bg3)', color: isMine ? '#fff' : 'var(--text1)', borderRadius: 10, padding: '8px 12px', fontSize: 12, lineHeight: 1.5, whiteSpace: 'pre-wrap' }}>
                {m.body}
              </div>
              <div style={{ fontSize: 10, color: 'var(--text2)', marginTop: 3 }}>
                {(isIT ? (m.author_name || 'IT Support') : (m.author_name || 'Employee'))} · {new Date(m.created_at).toLocaleString()}
              </div>
            </div>
          );
        })}
      </div>
      <textarea
        placeholder="Write a message…"
        value={body}
        onChange={e => setBody(e.target.value)}
        rows={2}
        style={{ width: '100%', resize: 'vertical', minHeight: 48 }}
      />
      <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 8 }}>
        <button className="btn btn-primary" onClick={send} disabled={sending || !body.trim()}>
          {sending ? 'Sending…' : 'Send'}
        </button>
      </div>
    </div>
  );
}
