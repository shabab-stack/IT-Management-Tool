import { usePortal, Empty, fmtDate } from './shared.jsx';

export default function ToolsLicensesPage() {
  const { tools = [], licenses = [] } = usePortal();

  return (
    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}>
      <div className="section" style={{ margin: 0 }}>
        <div className="section-header">
          <i className="ti ti-apps" style={{ color: 'var(--primary)', fontSize: 16 }} />
          <div className="section-title">My Tools & Apps</div>
          <div className="section-sub">{tools.length}</div>
        </div>
        {tools.length === 0 ? <Empty icon="ti-apps-off" text="No tools assigned." />
          : <div style={{ padding: '6px 0' }}>
              {tools.map(t => (
                <div key={t.id} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '11px 18px', borderBottom: '1px solid var(--border)' }}>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--text1)' }}>{t.name}</div>
                    {t.vendor && <div style={{ fontSize: 11, color: 'var(--text2)' }}>{t.vendor}</div>}
                  </div>
                  {t.category && <span className="chip" style={{ fontSize: 10 }}>{t.category}</span>}
                </div>
              ))}
            </div>}
      </div>

      <div className="section" style={{ margin: 0 }}>
        <div className="section-header">
          <i className="ti ti-mail-cog" style={{ color: 'var(--primary)', fontSize: 16 }} />
          <div className="section-title">My M365 Licenses</div>
          <div className="section-sub">{licenses.length}</div>
        </div>
        {licenses.length === 0 ? <Empty icon="ti-license-off" text="No licenses assigned." />
          : <div style={{ padding: '6px 0' }}>
              {licenses.map(l => (
                <div key={l.id} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '11px 18px', borderBottom: '1px solid var(--border)' }}>
                  <i className="ti ti-circle-check" style={{ color: 'var(--primary)', fontSize: 15 }} />
                  <div style={{ flex: 1, fontSize: 12, fontWeight: 600, color: 'var(--text1)' }}>{l.license_type}</div>
                  <span style={{ fontSize: 10, color: 'var(--text2)', fontFamily: "'IBM Plex Mono',monospace" }}>since {fmtDate(l.assigned_at)}</span>
                </div>
              ))}
            </div>}
      </div>
    </div>
  );
}
