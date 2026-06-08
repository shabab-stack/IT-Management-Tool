import { useAsync } from '../../hooks/useAsync.js';
import { list } from '../../api/audit.js';

export default function AuditPage() {
  const { data: logs, loading, error } = useAsync(list);
  if (loading) return <p>Loading…</p>;
  if (error)   return <p>Error: {error}</p>;
  return (
    <div>
      <h1>Audit Log</h1>
      <table>
        <thead><tr><th>Action</th><th>Entity</th><th>Entity ID</th><th>Actor</th><th>IP</th><th>Date</th></tr></thead>
        <tbody>
          {logs.map(l => (
            <tr key={l.id}><td>{l.action}</td><td>{l.entity}</td><td>{l.entity_id}</td><td>{l.actor_id}</td><td>{l.ip_address}</td><td>{new Date(l.created_at).toLocaleString()}</td></tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
