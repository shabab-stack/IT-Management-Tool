import { useAsync } from '../../hooks/useAsync.js';
import { list } from '../../api/tickets.js';

export default function TicketsPage() {
  const { data: tickets, loading, error } = useAsync(list);
  if (loading) return <p>Loading…</p>;
  if (error)   return <p>Error: {error}</p>;
  return (
    <div>
      <h1>Support Tickets</h1>
      <table>
        <thead><tr><th>Title</th><th>Priority</th><th>Status</th><th>Category</th><th>Created</th></tr></thead>
        <tbody>
          {tickets.map(t => (
            <tr key={t.id}><td>{t.title}</td><td>{t.priority}</td><td>{t.status}</td><td>{t.category}</td><td>{new Date(t.created_at).toLocaleDateString()}</td></tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
