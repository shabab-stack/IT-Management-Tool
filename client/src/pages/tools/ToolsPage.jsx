import { useAsync } from '../../hooks/useAsync.js';
import { list } from '../../api/tools.js';

export default function ToolsPage() {
  const { data: tools, loading, error } = useAsync(list);
  if (loading) return <p>Loading…</p>;
  if (error)   return <p>Error: {error}</p>;
  return (
    <div>
      <h1>SaaS Tools & Subscriptions</h1>
      <table>
        <thead><tr><th>Name</th><th>Vendor</th><th>Monthly Cost</th><th>Renewal</th><th>Deprecated</th></tr></thead>
        <tbody>
          {tools.map(t => (
            <tr key={t.id}><td>{t.name}</td><td>{t.vendor}</td><td>€{t.monthly_cost}</td><td>{t.renewal_date}</td><td>{t.is_deprecated ? 'Yes' : 'No'}</td></tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
