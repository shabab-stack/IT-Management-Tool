# Module 8 — Dashboard & Reporting

**Covers:** FR-DASH-01..03 · **Build order:** after the modules it aggregates (or stub KPIs early)

## What it does
Presents top-level KPIs (employees, assets, open tickets, monthly SaaS spend, expiring licenses), lets users drill down into each KPI to the underlying records, and exports any module's data to CSV. Read-only — it owns no business data, it reads and aggregates.

## Key tables
- **None owned.** Reads aggregates from employees, assets, tickets, tools, m365_licenses. Aggregates are cached in **Redis (60s TTL)** per NFR-PERF-04, not persisted.

## Main endpoints
- `GET /dashboard/kpis` (all) → `{employees, assets, openTickets, monthlySpend, expiringLicenses}` (cached)
- `GET /dashboard/kpis/:kpi/drilldown` (all) → underlying records for one KPI, paginated (live, not cached)
- `GET /reports/:module/export` (all) → CSV stream, respects caller's role/visibility

## Tricky logic
- **KPI queries hit cache, not recompute per request.** Redis, 60s TTL (NFR-PERF-04, 500ms budget). On miss: compute, store, return. Don't run five heavy COUNT/SUM queries on every dashboard load — that blows the budget at 500 users.
- **"Expiring licenses" must match the alert windows** used by Tools (renewal) and Assets (warranty). Define exactly what "expiring" means (e.g. within 30 days) so the KPI matches the alerts users receive — mismatched definitions erode trust.
- **Drill-down must reconcile with KPI counts.** Asset count KPI and its drill-down must both exclude (or both include) retired assets, or the number won't match the list.
- **CSV export can be large** — stream it, don't build the whole file in memory. Apply role/visibility (e.g. internal ticket messages excluded for non-staff exports).
- **Cache vs freshness:** a 60s-stale KPI is fine; drill-downs should be live so clicking through shows current rows.

## Dependencies
Depends on Employees, Assets, Tickets, Tools, M365 (reads all), Auth, Redis. **Breaks:** only reporting/visibility lost; core operations continue — lowest blast radius.
