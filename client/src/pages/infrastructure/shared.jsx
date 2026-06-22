import { useState, useEffect, useCallback } from 'react';
import Modal from '../../components/common/Modal.jsx';

/**
 * List state persisted to localStorage so entries you add survive a refresh,
 * even though there's no backend yet. Seeded with sample data the first time.
 * Swap this for an API call when a server/network backend module is built.
 */
export function useStoredList(key, seed) {
  const [list, setList] = useState(() => {
    try {
      const raw = localStorage.getItem(key);
      if (raw) return JSON.parse(raw);
    } catch { /* ignore corrupt storage */ }
    return seed;
  });

  useEffect(() => {
    try { localStorage.setItem(key, JSON.stringify(list)); } catch { /* quota / privacy mode */ }
  }, [key, list]);

  const add    = useCallback((rec) => setList(l => [{ ...rec, id: crypto.randomUUID() }, ...l]), []);
  const update = useCallback((id, rec) => setList(l => l.map(r => (r.id === id ? { ...r, ...rec } : r))), []);
  const remove = useCallback((id) => setList(l => l.filter(r => r.id !== id)), []);
  const reset  = useCallback(() => setList(seed), [seed]);

  return { list, add, update, remove, reset };
}

/** Masked secret with reveal toggle + copy-to-clipboard. */
export function Secret({ value }) {
  const [shown, setShown] = useState(false);
  const [copied, setCopied] = useState(false);
  if (!value) return <span style={{ color: 'var(--text2)' }}>—</span>;

  const copy = async () => {
    try { await navigator.clipboard.writeText(value); setCopied(true); setTimeout(() => setCopied(false), 1200); }
    catch { /* clipboard blocked */ }
  };

  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontFamily: "'IBM Plex Mono', monospace", fontSize: 12 }}>
      <span style={{ color: 'var(--text1)' }}>{shown ? value : '••••••••••'}</span>
      <button type="button" onClick={() => setShown(s => !s)} title={shown ? 'Hide' : 'Reveal'}
              style={iconBtn}><i className={`ti ${shown ? 'ti-eye-off' : 'ti-eye'}`} /></button>
      <button type="button" onClick={copy} title="Copy" style={iconBtn}>
        <i className={`ti ${copied ? 'ti-check' : 'ti-copy'}`} style={copied ? { color: '#16a34a' } : undefined} />
      </button>
    </span>
  );
}

const iconBtn = {
  border: 'none', background: 'none', cursor: 'pointer', padding: 2,
  color: 'var(--text2)', display: 'inline-flex', fontSize: 14, lineHeight: 1,
};

/** A label/value row used inside the cards. `secret` masks the value. */
export function Field({ label, value, secret, mono }) {
  return (
    <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, padding: '5px 0', borderBottom: '1px solid var(--border)' }}>
      <span style={{ fontSize: 11, color: 'var(--text2)', fontWeight: 600, flexShrink: 0 }}>{label}</span>
      {secret
        ? <Secret value={value} />
        : <span style={{ fontSize: 12, color: 'var(--text1)', textAlign: 'right', wordBreak: 'break-word',
                         fontFamily: mono ? "'IBM Plex Mono', monospace" : undefined }}>{value || '—'}</span>}
    </div>
  );
}

const STATUS_COLORS = {
  Online:      { bg: '#dcfce7', fg: '#166534' },
  Offline:     { bg: '#fee2e2', fg: '#991b1b' },
  Maintenance: { bg: '#fef9c3', fg: '#854d0e' },
  Degraded:    { bg: '#ffedd5', fg: '#9a3412' },
};
export function StatusPill({ status }) {
  const c = STATUS_COLORS[status] ?? { bg: 'var(--bg3)', fg: 'var(--text2)' };
  return (
    <span style={{ fontSize: 10, fontWeight: 700, padding: '3px 9px', borderRadius: 999, background: c.bg, color: c.fg,
                   display: 'inline-flex', alignItems: 'center', gap: 5 }}>
      <span style={{ width: 6, height: 6, borderRadius: '50%', background: c.fg }} />{status}
    </span>
  );
}

/**
 * Generic add/edit form driven by a field schema:
 *   [{ key, label, type?: 'text'|'select'|'textarea', options?, secret?, placeholder?, full? }]
 */
export function RecordModal({ title, icon, fields, initial, onSave, onClose }) {
  const [form, setForm] = useState(() => initial ?? Object.fromEntries(fields.map(f => [f.key, ''])));
  const set = (k, v) => setForm(f => ({ ...f, [k]: v }));

  return (
    <Modal title={title} icon={icon} onClose={onClose}>
      <div className="modal-body">
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
          {fields.map(f => (
            <div className="form-group" key={f.key} style={{ gridColumn: f.full ? '1 / -1' : 'auto', margin: 0 }}>
              <label>{f.label}</label>
              {f.type === 'select' ? (
                <select value={form[f.key] ?? ''} onChange={e => set(f.key, e.target.value)}>
                  {f.options.map(o => <option key={o} value={o}>{o}</option>)}
                </select>
              ) : f.type === 'textarea' ? (
                <textarea rows={2} value={form[f.key] ?? ''} placeholder={f.placeholder}
                          onChange={e => set(f.key, e.target.value)} style={{ resize: 'vertical' }} />
              ) : (
                <input value={form[f.key] ?? ''} placeholder={f.placeholder}
                       onChange={e => set(f.key, e.target.value)} />
              )}
            </div>
          ))}
        </div>
      </div>
      <div className="modal-footer">
        <button className="btn btn-ghost" onClick={onClose}>Cancel</button>
        <button className="btn btn-primary" onClick={() => onSave(form)}>Save</button>
      </div>
    </Modal>
  );
}
