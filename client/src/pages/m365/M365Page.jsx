import { useAsync } from '../../hooks/useAsync.js';
import { listLicenses } from '../../api/m365.js';

export default function M365Page() {
  const { data: licenses, loading, error } = useAsync(listLicenses);
  if (loading) return <p>Loading…</p>;
  if (error)   return <p>Error: {error}</p>;
  return (
    <div>
      <h1>MS365 / Access Management</h1>
      <table>
        <thead><tr><th>Employee</th><th>Email</th><th>License</th><th>Assigned</th></tr></thead>
        <tbody>
          {licenses.map(l => (
            <tr key={l.id}><td>{l.full_name}</td><td>{l.email}</td><td>{l.license_type}</td><td>{new Date(l.assigned_at).toLocaleDateString()}</td></tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
