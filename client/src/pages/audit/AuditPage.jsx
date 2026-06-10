import { useState } from 'react';
import { useAsync } from '../../hooks/useAsync.js';
import { list } from '../../api/audit.js';

const ENTITIES = ['', 'asset', 'employee', 'ticket', 'tool', 'm365_license', 'lifecycle'];
const ACTIONS  = ['', 'CREATE', 'UPDATE', 'DELETE', 'ASSIGN', 'RETIRE', 'REVOKE', 'LOGIN', 'LOGOUT', 'FAILED_LOGIN', 'LOCKED'];

const ACTION_CLS = {
  CREATE: 'badge-green', LOGIN: 'badge-green', ONBOARD: 'badge-green',
  UPDATE: 'badge-blue',  ASSIGN: 'badge-blue',
  DELETE: 'badge-red',   RETIRE: 'badge-red', REVOKE: 'badge-red', LOCKED: 'badge-red', FAILED_LOGIN: 'badge-red',
  LOGOUT: 'badge-gray',
};

const EMPTY = { from: '', to: '', entity: '', action: '', limit: 100 };

export default function AuditPage() {
  const [filters, setFilters] = useState(EMPTY);
  // applied is the snapshot that actually drives the fetch
  const [applied, setApplied] = useState(EMPTY);

  const { data: logs, loading, error } = useAsync(() => {
    const params = {};
    if (applied.from)   params.from   = applied.from;
    if (applied.to)     params.to     = applied.to;
    if (applied.entity) params.entity = applied.entity;
    if (applied.action) params.action = applied.action;
    params.limit = applied.limit ?? 100;
    return list(params);
  }, [applied]);

  function applyFilters() { setApplied({ ...filters }); }
  function clearFilters()  { setFilters(EMPTY); setApplied(EMPTY); }

  return (
    <div>
      {/* Filter bar */}
      <div className="section" style={{ marginBottom: 16 }}>
        <div className="section-header">
          <i className="ti ti-filter" style={{ color: 'var(--primary)', fontSize: 16 }} />
          <div className="section-title">Filters</div>
          <div className="section-actions">
            <button className="btn btn-ghost" onClick={clearFilters} style={{ fontSize: 11 }}>Clear</button>
            <button className="btn btn-primary" onClick={applyFilters} style={{ fontSize: 11 }}>
              <i className="ti ti-search" style={{ fontSize: 13 }} /> Apply
            </button>
          </div>
        </div>
        <div style={{ padding: '14px 18px', display: 'flex', gap: 12, flexWrap: 'wrap', alignItems: 'flex-end' }}>
          <div className="form-group" style={{ margin: 0, minWidth: 180 }}>
            <label>From</label>
            <input type="datetime-local" value={filters.from} onChange={e => setFilters(f => ({ ...f, from: e.target.value }))} />
          </div>
          <div className="form-group" style={{ margin: 0, minWidth: 180 }}>
            <label>To</label>
            <input type="datetime-local" value={filters.to} onChange={e => setFilters(f => ({ ...f, to: e.target.value }))} />
          </div>
          <div className="form-group" style={{ margin: 0, minWidth: 150 }}>
            <label>Entity</label>
            <select value={filters.entity} onChange={e => setFilters(f => ({ ...f, entity: e.target.value }))}>
              {ENTITIES.map(e => <option key={e} value={e}>{e || 'All entities'}</option>)}
            </select>
          </div>
          <div className="form-group" style={{ margin: 0, minWidth: 150 }}>
            <label>Action</label>
            <select value={filters.action} onChange={e => setFilters(f => ({ ...f, action: e.target.value }))}>
              {ACTIONS.map(a => <option key={a} value={a}>{a || 'All actions'}</option>)}
            </select>
          </div>
          <div className="form-group" style={{ margin: 0, minWidth: 100 }}>
            <label>Limit</label>
            <select value={filters.limit} onChange={e => setFilters(f => ({ ...f, limit: Number(e.target.value) }))}>
              {[50, 100, 250, 500].map(n => <option key={n}>{n}</option>)}
            </select>
          </div>
        </div>
      </div>

      <div className="section">
        <div className="section-header">
          <i className="ti ti-shield-check" style={{ color: 'var(--primary)', fontSize: 16 }} />
          <div className="section-title">Audit Log</div>
          <div className="section-sub">{(logs ?? []).length} entries · immutable</div>
        </div>

        {error && <div className="field-error" style={{ margin: '12px 18px' }}>{error}</div>}

        <table>
          <thead>
            <tr>{['Timestamp', 'Actor', 'Action', 'Entity', 'Entity ID', 'IP', 'Changes'].map(h => <th key={h}>{h}</th>)}</tr>
          </thead>
          <tbody>
            {loading && <tr><td colSpan={7} className="empty-row">Loading…</td></tr>}
            {!loading && (logs ?? []).length === 0 && <tr><td colSpan={7} className="empty-row">No log entries match the current filters.</td></tr>}
            {(logs ?? []).map(l => (
              <tr key={l.id}>
                <td style={{ fontFamily: "'IBM Plex Mono',monospace", fontSize: 11, color: 'var(--text2)', whiteSpace: 'nowrap' }}>{new Date(l.created_at).toLocaleString()}</td>
                <td>
                  {l.actor_name
                    ? <div>
                        <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--text1)' }}>{l.actor_name}</div>
                        <div style={{ fontSize: 11, color: 'var(--text2)' }}>{l.actor_email}</div>
                      </div>
                    : <span style={{ fontSize: 11, color: 'var(--text2)' }}>system</span>}
                </td>
                <td><span className={`badge ${ACTION_CLS[l.action] ?? 'badge-gray'}`}>{l.action}</span></td>
                <td><span className="chip">{l.entity}</span></td>
                <td style={{ fontFamily: "'IBM Plex Mono',monospace", fontSize: 11, color: 'var(--text2)' }}>{l.entity_id ? l.entity_id.slice(0, 8) + '…' : '—'}</td>
                <td style={{ fontFamily: "'IBM Plex Mono',monospace", fontSize: 11, color: 'var(--text2)' }}>{l.ip_address ?? '—'}</td>
                <td>
                  {(l.before_state || l.after_state)
                    ? <details style={{ fontSize: 11 }}>
                        <summary style={{ cursor: 'pointer', color: 'var(--primary)', fontWeight: 700 }}>diff</summary>
                        <pre style={{ background: 'var(--bg3)', padding: 8, borderRadius: 6, fontSize: 10, maxHeight: 180, overflowY: 'auto', margin: '6px 0 0', border: '1px solid var(--border)' }}>
                          {JSON.stringify({ before: l.before_state, after: l.after_state }, null, 2)}
                        </pre>
                      </details>
                    : '—'}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
