import { useState, useCallback } from 'react';
import { useAsync } from '../../hooks/useAsync.js';
import { list } from '../../api/audit.js';

const ENTITIES = ['', 'asset', 'employee', 'ticket', 'tool', 'm365_license', 'lifecycle'];
const ACTIONS  = ['', 'CREATE', 'UPDATE', 'DELETE', 'ASSIGN', 'RETIRE', 'REVOKE', 'LOGIN', 'LOGOUT', 'FAILED_LOGIN', 'LOCKED'];

export default function AuditPage() {
  const [filters, setFilters] = useState({ from: '', to: '', entity: '', action: '', limit: 100 });
  const [applied, setApplied] = useState({});

  const fetcher = useCallback(() => {
    const params = {};
    if (applied.from)   params.from   = applied.from;
    if (applied.to)     params.to     = applied.to;
    if (applied.entity) params.entity = applied.entity;
    if (applied.action) params.action = applied.action;
    params.limit = applied.limit ?? 100;
    return list(params);
  }, [applied]);

  const { data: logs, loading, error } = useAsync(fetcher, [applied]);

  function applyFilters() { setApplied({ ...filters }); }
  function clearFilters()  { const blank = { from: '', to: '', entity: '', action: '', limit: 100 }; setFilters(blank); setApplied({}); }

  return (
    <div style={S.page}>
      <h1 style={S.title}>Audit Log</h1>

      {/* Filters */}
      <div style={S.filterBox}>
        <div style={S.filterRow}>
          <div>
            <label style={S.label}>From</label>
            <input style={S.input} type="datetime-local" value={filters.from} onChange={e => setFilters(f => ({ ...f, from: e.target.value }))} />
          </div>
          <div>
            <label style={S.label}>To</label>
            <input style={S.input} type="datetime-local" value={filters.to} onChange={e => setFilters(f => ({ ...f, to: e.target.value }))} />
          </div>
          <div>
            <label style={S.label}>Entity</label>
            <select style={S.input} value={filters.entity} onChange={e => setFilters(f => ({ ...f, entity: e.target.value }))}>
              {ENTITIES.map(e => <option key={e} value={e}>{e || 'All entities'}</option>)}
            </select>
          </div>
          <div>
            <label style={S.label}>Action</label>
            <select style={S.input} value={filters.action} onChange={e => setFilters(f => ({ ...f, action: e.target.value }))}>
              {ACTIONS.map(a => <option key={a} value={a}>{a || 'All actions'}</option>)}
            </select>
          </div>
          <div>
            <label style={S.label}>Limit</label>
            <select style={S.input} value={filters.limit} onChange={e => setFilters(f => ({ ...f, limit: Number(e.target.value) }))}>
              {[50, 100, 250, 500].map(n => <option key={n}>{n}</option>)}
            </select>
          </div>
        </div>
        <div style={{ display: 'flex', gap: 8, marginTop: 12 }}>
          <button style={S.primaryBtn} onClick={applyFilters}>Apply filters</button>
          <button style={S.ghostBtn}   onClick={clearFilters}>Clear</button>
        </div>
      </div>

      {error && <p style={S.error}>{error}</p>}

      <div style={S.tableWrap}>
        <table style={S.table}>
          <thead>
            <tr style={S.thead}>
              {['Timestamp', 'Actor', 'Action', 'Entity', 'Entity ID', 'IP', 'Changes'].map(h => <th key={h} style={S.th}>{h}</th>)}
            </tr>
          </thead>
          <tbody>
            {loading && <tr><td colSpan={7} style={S.empty}>Loading…</td></tr>}
            {!loading && (logs ?? []).length === 0 && <tr><td colSpan={7} style={S.empty}>No log entries match the current filters.</td></tr>}
            {(logs ?? []).map(l => (
              <tr key={l.id} style={S.tr}>
                <td style={S.tdMono}>{new Date(l.created_at).toLocaleString()}</td>
                <td style={S.tdMono}>{l.actor_id ? l.actor_id.slice(0, 8) + '…' : <span style={{ color: '#9ca3af' }}>system</span>}</td>
                <td style={S.td}><span style={actionStyle(l.action)}>{l.action}</span></td>
                <td style={S.td}>{l.entity}</td>
                <td style={S.tdMono}>{l.entity_id ? l.entity_id.slice(0, 8) + '…' : '—'}</td>
                <td style={S.tdMono}>{l.ip_address ?? '—'}</td>
                <td style={S.td}>
                  {(l.before_state || l.after_state)
                    ? <details style={{ fontSize: 12 }}>
                        <summary style={{ cursor: 'pointer', color: '#2563eb' }}>diff</summary>
                        <pre style={S.pre}>{JSON.stringify({ before: l.before_state, after: l.after_state }, null, 2)}</pre>
                      </details>
                    : '—'}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p style={{ fontSize: 13, color: '#9ca3af', marginTop: 10 }}>
        {(logs ?? []).length} entr{logs?.length !== 1 ? 'ies' : 'y'} · Audit logs are immutable and cannot be deleted.
      </p>
    </div>
  );
}

function actionStyle(action) {
  const color =
    ['DELETE', 'RETIRE', 'REVOKE', 'LOCKED', 'FAILED_LOGIN'].includes(action) ? '#dc2626' :
    ['CREATE', 'LOGIN', 'ONBOARD'].includes(action)                             ? '#166534' :
    ['UPDATE', 'ASSIGN'].includes(action)                                       ? '#1e40af' : '#374151';
  return { fontWeight: 600, fontSize: 12, color };
}

const S = {
  page:       { padding: 32 },
  title:      { margin: '0 0 20px', fontSize: 24, fontWeight: 700 },
  filterBox:  { background: '#f9fafb', border: '1px solid #e5e7eb', borderRadius: 10, padding: 16, marginBottom: 20 },
  filterRow:  { display: 'flex', gap: 12, flexWrap: 'wrap', alignItems: 'flex-end' },
  label:      { display: 'block', fontSize: 12, fontWeight: 500, marginBottom: 4, color: '#374151' },
  input:      { padding: '7px 10px', border: '1px solid #d1d5db', borderRadius: 6, fontSize: 13, boxSizing: 'border-box' },
  primaryBtn: { padding: '8px 18px', background: '#2563eb', color: '#fff', border: 'none', borderRadius: 8, cursor: 'pointer', fontWeight: 600, fontSize: 14 },
  ghostBtn:   { padding: '8px 18px', background: '#fff', color: '#374151', border: '1px solid #d1d5db', borderRadius: 8, cursor: 'pointer', fontSize: 14 },
  tableWrap:  { overflowX: 'auto', border: '1px solid #e5e7eb', borderRadius: 10 },
  table:      { width: '100%', borderCollapse: 'collapse' },
  thead:      { background: '#f9fafb' },
  th:         { padding: '10px 14px', textAlign: 'left', fontSize: 12, fontWeight: 600, color: '#6b7280', textTransform: 'uppercase', letterSpacing: '.5px' },
  tr:         { borderTop: '1px solid #f3f4f6' },
  td:         { padding: '10px 14px', fontSize: 13, verticalAlign: 'middle' },
  tdMono:     { padding: '10px 14px', fontSize: 11, color: '#6b7280', fontFamily: 'monospace', verticalAlign: 'middle' },
  empty:      { padding: 24, textAlign: 'center', color: '#9ca3af', fontSize: 14 },
  pre:        { background: '#f3f4f6', padding: 8, borderRadius: 6, fontSize: 11, maxHeight: 200, overflowY: 'auto', margin: '6px 0 0' },
  error:      { color: '#dc2626', fontSize: 13, marginBottom: 12 },
};
