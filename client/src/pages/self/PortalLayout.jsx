import { Outlet } from 'react-router-dom';
import { useAsync } from '../../hooks/useAsync.js';
import * as self from '../../api/self.js';
import { useAuth } from '../../store/authStore.jsx';

/**
 * Fetches the employee's portal data once and shares it with all /my/* sub-pages
 * via <Outlet context>. Sub-pages read it with usePortal().
 */
export default function PortalLayout() {
  const { user } = useAuth();
  const { data, loading, error, reload } = useAsync(self.getPortal);

  // Only show the full-page loader on the FIRST load. On reload() the previous
  // data is kept, so we keep the page (and any open modal) mounted and let the
  // refresh happen silently underneath — otherwise sending a ticket reply would
  // unmount the conversation modal mid-action.
  if (loading && !data) return <div className="section" style={{ padding: 28, color: 'var(--text2)' }}>Loading your workspace…</div>;
  if (error)   return <div className="section" style={{ padding: 28 }}><div className="field-error">{error}</div></div>;

  if (data && !data.linked) {
    return (
      <div className="section" style={{ padding: 40, textAlign: 'center', color: 'var(--text2)' }}>
        <i className="ti ti-user-question" style={{ fontSize: 32, display: 'block', marginBottom: 10, opacity: 0.5 }} />
        <div style={{ fontSize: 14, fontWeight: 700, color: 'var(--text1)', marginBottom: 6 }}>No employee profile linked</div>
        Your login ({user?.email}) isn’t linked to an employee record yet.<br />
        Please contact IT so they can connect your account.
      </div>
    );
  }

  return <Outlet context={{ ...data, reload }} />;
}
