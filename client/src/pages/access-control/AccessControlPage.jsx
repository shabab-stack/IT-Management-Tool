import { useState, useCallback } from 'react';
import { useAsync } from '../../hooks/useAsync.js';
import * as api from '../../api/accessControl.js';

export default function AccessControlPage() {
  const { data, loading, error, reload } = useAsync(api.getMatrix);
  const [toggling, setToggling] = useState(null); // "empId:toolId"
  const [search, setSearch] = useState('');

  const employees  = data?.employees  ?? [];
  const tools      = data?.tools      ?? [];
  const assignedSet = new Set(data?.assigned ?? []);

  const filteredEmps = search
    ? employees.filter(e => e.full_name.toLowerCase().includes(search.toLowerCase()) || (e.department ?? '').toLowerCase().includes(search.toLowerCase()))
    : employees;

  const handleToggle = useCallback(async (empId, toolId) => {
    const key = `${empId}:${toolId}`;
    setToggling(key);
    try { await api.toggle(empId, toolId); reload(); }
    catch (e) { alert(e.message); }
    finally { setToggling(null); }
  }, [reload]);

  // Initials helper
  const initials = (name) => name.split(' ').map(w => w[0]).slice(0, 2).join('').toUpperCase();

  // Tool column width
  const COL_W = 52;

  return (
    <div>
      {/* Stats */}
      <div className="stats-row" style={{ marginBottom: 16 }}>
        <div className="stat-card">
          <div className="stat-label">Total Permissions</div>
          <div className="stat-value">{data?.total_permissions ?? '—'}</div>
          <div style={{ fontSize: 11, color: 'var(--text2)', marginTop: 4 }}>Across {tools.length} tools</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">Active Employees</div>
          <div className="stat-value">{employees.length}</div>
          <div style={{ fontSize: 11, color: 'var(--text2)', marginTop: 4 }}>In access matrix</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">Tools Tracked</div>
          <div className="stat-value">{tools.length}</div>
          <div style={{ fontSize: 11, color: 'var(--text2)', marginTop: 4 }}>Non-deprecated</div>
        </div>
        {(data?.over_privileged ?? 0) > 0 && (
          <div className="stat-card" style={{ border: '1.5px solid #fca5a5' }}>
            <div className="stat-label" style={{ color: '#991b1b' }}>Over-privileged</div>
            <div className="stat-value" style={{ color: '#991b1b' }}>{data.over_privileged}</div>
            <div style={{ fontSize: 11, color: '#991b1b', marginTop: 4 }}>Review required</div>
          </div>
        )}
      </div>

      {/* Matrix */}
      <div className="section">
        <div className="section-header">
          <i className="ti ti-lock-access" style={{ color: 'var(--primary)', fontSize: 16 }} />
          <div className="section-title">Access Control Matrix</div>
          <div className="section-sub">Click any cell to toggle access</div>
          <div className="section-actions">
            <div className="search-box">
              <i className="ti ti-search" style={{ color: 'var(--text2)', fontSize: 14 }} />
              <input placeholder="Filter employees…" value={search} onChange={e => setSearch(e.target.value)} />
            </div>
          </div>
        </div>

        {error && <div className="field-error" style={{ margin: '12px 18px' }}>{error}</div>}

        {loading ? (
          <div style={{ padding: '32px', textAlign: 'center', color: 'var(--text2)', fontSize: 13 }}>Loading matrix…</div>
        ) : (
          <div style={{ overflowX: 'auto' }}>
            <table style={{ minWidth: '100%', tableLayout: 'fixed' }}>
              <colgroup>
                <col style={{ width: 220 }} />
                {tools.map(t => <col key={t.id} style={{ width: COL_W }} />)}
              </colgroup>
              <thead>
                <tr>
                  <th style={{ textAlign: 'left', padding: '10px 18px', fontSize: 11, fontWeight: 700, color: 'var(--text2)', textTransform: 'uppercase', letterSpacing: '.6px' }}>
                    Employee
                  </th>
                  {tools.map(t => (
                    <th key={t.id} style={{ padding: '8px 4px', textAlign: 'center' }}>
                      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 3 }}>
                        <div style={{ width: 28, height: 28, borderRadius: 7, background: 'var(--primary-soft)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                          <span style={{ fontSize: 9, fontWeight: 800, color: 'var(--primary)', letterSpacing: 0 }}>{t.name.slice(0, 2).toUpperCase()}</span>
                        </div>
                        <span style={{ fontSize: 9, fontWeight: 600, color: 'var(--text2)', textTransform: 'none', letterSpacing: 0, whiteSpace: 'nowrap', maxWidth: COL_W - 8, overflow: 'hidden', textOverflow: 'ellipsis' }}>{t.name}</span>
                      </div>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {filteredEmps.length === 0 && (
                  <tr><td colSpan={tools.length + 1} className="empty-row">No employees found.</td></tr>
                )}
                {filteredEmps.map((emp, i) => {
                  const empToolCount = tools.filter(t => assignedSet.has(`${emp.id}:${t.id}`)).length;
                  return (
                    <tr key={emp.id} style={{ borderBottom: '1px solid var(--border)' }}>
                      <td style={{ padding: '8px 18px' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
                          <div style={{ width: 30, height: 30, borderRadius: '50%', background: 'var(--primary)', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 11, fontWeight: 700, flexShrink: 0 }}>
                            {initials(emp.full_name)}
                          </div>
                          <div>
                            <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--text1)' }}>{emp.full_name}</div>
                            <div style={{ fontSize: 10, color: 'var(--text2)' }}>{emp.department ?? emp.email}</div>
                          </div>
                          <span style={{ marginLeft: 'auto', fontSize: 10, fontWeight: 700, color: 'var(--text2)', background: 'var(--bg3)', borderRadius: 999, padding: '2px 7px' }}>{empToolCount}</span>
                        </div>
                      </td>
                      {tools.map(t => {
                        const key = `${emp.id}:${t.id}`;
                        const hasAccess = assignedSet.has(key);
                        const busy = toggling === key;
                        return (
                          <td key={t.id} style={{ textAlign: 'center', padding: 0 }}>
                            <button
                              onClick={() => handleToggle(emp.id, t.id)}
                              disabled={busy}
                              title={hasAccess ? `Remove ${t.name} from ${emp.full_name}` : `Grant ${t.name} to ${emp.full_name}`}
                              style={{
                                width: '100%', height: 40,
                                border: 'none', background: 'none',
                                cursor: busy ? 'wait' : 'pointer',
                                display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
                              }}
                            >
                              <span style={{
                                width: 10, height: 10, borderRadius: '50%', display: 'block', flexShrink: 0,
                                transition: 'all .15s',
                                background: busy ? 'var(--border)' : hasAccess ? 'var(--primary)' : 'transparent',
                                border: busy ? '1.5px solid var(--border)' : hasAccess ? 'none' : '1.5px solid #cbd5e1',
                                boxShadow: hasAccess && !busy ? '0 0 0 2px var(--primary-soft)' : 'none',
                              }} />
                            </button>
                          </td>
                        );
                      })}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
