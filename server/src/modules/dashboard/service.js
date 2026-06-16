import { pool } from '../../config/db.js';

export async function kpis() {
  const [employees, assets, tickets, spend, expiring] = await Promise.all([
    pool.query(`SELECT COUNT(*) FROM employees WHERE deleted_at IS NULL AND status='ACTIVE'`),
    pool.query(`SELECT COUNT(*) FROM assets WHERE status != 'RETIRED'`),
    pool.query(`SELECT COUNT(*) FROM tickets WHERE status NOT IN ('RESOLVED','CLOSED')`),
    pool.query(`SELECT COALESCE(SUM(monthly_cost),0) AS monthly_saas_spend FROM tools WHERE is_deprecated=FALSE`),
    pool.query(`SELECT COUNT(*) FROM m365_licenses WHERE revoked_at IS NULL AND employee_id IN (SELECT id FROM employees WHERE deleted_at IS NULL)`),
  ]);

  return {
    active_employees:   parseInt(employees.rows[0].count),
    active_assets:      parseInt(assets.rows[0].count),
    open_tickets:       parseInt(tickets.rows[0].count),
    monthly_saas_spend: parseFloat(spend.rows[0].monthly_saas_spend),
    active_licenses:    parseInt(expiring.rows[0].count),
  };
}

export async function getBadgeCounts() {
  const [tickets, requests] = await Promise.all([
    pool.query(`SELECT COUNT(*) FROM tickets WHERE status NOT IN ('RESOLVED','CLOSED')`),
    pool.query(`SELECT COUNT(*) FROM equipment_requests WHERE status='PENDING'`),
  ]);
  return {
    tickets:  parseInt(tickets.rows[0].count),
    requests: parseInt(requests.rows[0].count),
  };
}

function toCsv(rows) {
  if (!rows.length) return '';
  const headers = Object.keys(rows[0]).join(',');
  const lines = rows.map(r => Object.values(r).map(v => `"${String(v ?? '').replace(/"/g, '""')}"`).join(','));
  return [headers, ...lines].join('\n');
}

const MODULE_QUERIES = {
  employees: `SELECT id, full_name, email, department, status, created_at FROM employees WHERE deleted_at IS NULL`,
  assets:    `SELECT id, name, asset_type, serial_number, status, location, purchase_cost, purchased_by, warranty_expires_at FROM assets`,
  tickets:   `SELECT id, title, priority, status, category, created_at, resolved_at FROM tickets`,
  tools:     `SELECT id, name, vendor, monthly_cost, renewal_date, is_deprecated FROM tools`,
};

export async function csvExport(module) {
  const query = MODULE_QUERIES[module];
  if (!query) { const e = new Error('Unknown module'); e.status = 400; throw e; }
  const { rows } = await pool.query(query);
  return { csv: toCsv(rows), filename: `${module}-export-${Date.now()}.csv` };
}
