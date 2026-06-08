import { useAsync } from '../../hooks/useAsync.js';
import { listEvents } from '../../api/lifecycle.js';

export default function LifecyclePage() {
  const { data: events, loading, error } = useAsync(listEvents);
  if (loading) return <p>Loading…</p>;
  if (error)   return <p>Error: {error}</p>;
  return (
    <div>
      <h1>Onboarding / Offboarding</h1>
      <table>
        <thead><tr><th>Event</th><th>Employee</th><th>Actor</th><th>Date</th></tr></thead>
        <tbody>
          {events.map(e => (
            <tr key={e.id}><td>{e.event_type}</td><td>{e.employee_id}</td><td>{e.actor_id}</td><td>{new Date(e.created_at).toLocaleDateString()}</td></tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
