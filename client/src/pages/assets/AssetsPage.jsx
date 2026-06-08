import { useAsync } from '../../hooks/useAsync.js';
import { list } from '../../api/assets.js';

export default function AssetsPage() {
  const { data: assets, loading, error } = useAsync(list);
  if (loading) return <p>Loading…</p>;
  if (error)   return <p>Error: {error}</p>;
  return (
    <div>
      <h1>Assets</h1>
      <table>
        <thead><tr><th>Name</th><th>Type</th><th>Serial</th><th>Status</th><th>Location</th></tr></thead>
        <tbody>
          {assets.map(a => (
            <tr key={a.id}><td>{a.name}</td><td>{a.asset_type}</td><td>{a.serial_number}</td><td>{a.status}</td><td>{a.location}</td></tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
