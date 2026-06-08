import { useAsync } from '../../hooks/useAsync.js';
import { list } from '../../api/employees.js';

export default function EmployeesPage() {
  const { data: employees, loading, error } = useAsync(list);
  if (loading) return <p>Loading…</p>;
  if (error)   return <p>Error: {error}</p>;
  return (
    <div>
      <h1>Employees</h1>
      <table>
        <thead><tr><th>Name</th><th>Email</th><th>Department</th><th>Status</th></tr></thead>
        <tbody>
          {employees.map(e => (
            <tr key={e.id}><td>{e.full_name}</td><td>{e.email}</td><td>{e.department}</td><td>{e.status}</td></tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
