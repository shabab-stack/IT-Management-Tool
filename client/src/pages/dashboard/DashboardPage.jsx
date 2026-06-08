import { useAsync } from '../../hooks/useAsync.js';
import { kpis } from '../../api/dashboard.js';

export default function DashboardPage() {
  const { data, loading, error } = useAsync(kpis);

  if (loading) return <p>Loading…</p>;
  if (error)   return <p>Error: {error}</p>;

  return (
    <div>
      <h1>Dashboard</h1>
      <dl>
        <dt>Active employees</dt>  <dd>{data.active_employees}</dd>
        <dt>Active assets</dt>     <dd>{data.active_assets}</dd>
        <dt>Open tickets</dt>      <dd>{data.open_tickets}</dd>
        <dt>Monthly SaaS spend</dt><dd>€{data.monthly_saas_spend.toFixed(2)}</dd>
        <dt>M365 licenses</dt>     <dd>{data.active_licenses}</dd>
      </dl>
    </div>
  );
}
