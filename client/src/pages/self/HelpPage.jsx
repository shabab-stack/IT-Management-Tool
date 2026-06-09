import { useState } from 'react';
import { KB_ARTICLES } from './shared.jsx';

export default function HelpPage() {
  return (
    <div className="section">
      <div className="section-header">
        <i className="ti ti-help-circle" style={{ color: 'var(--primary)', fontSize: 16 }} />
        <div className="section-title">Help & FAQ</div>
        <div className="section-sub">Quick answers to common questions</div>
      </div>
      <div style={{ padding: '6px 0' }}>
        {KB_ARTICLES.map((a, i) => <KbItem key={i} q={a.q} a={a.a} />)}
      </div>
    </div>
  );
}

function KbItem({ q, a }) {
  const [open, setOpen] = useState(false);
  return (
    <div style={{ borderBottom: '1px solid var(--border)' }}>
      <button onClick={() => setOpen(o => !o)}
        style={{ display: 'flex', alignItems: 'center', gap: 8, width: '100%', background: 'none', border: 'none', cursor: 'pointer', padding: '12px 18px', textAlign: 'left', fontSize: 12, fontWeight: 600, color: 'var(--text1)' }}>
        <i className={`ti ${open ? 'ti-chevron-down' : 'ti-chevron-right'}`} style={{ color: 'var(--text2)' }} />
        {q}
      </button>
      {open && <div style={{ padding: '0 18px 14px 38px', fontSize: 12, color: 'var(--text2)', lineHeight: 1.6 }}>{a}</div>}
    </div>
  );
}
