# Non-Functional Requirements (NFR)

System-wide requirements every module must satisfy. Enforced via shared middleware, infrastructure-as-code, and CI gates rather than feature endpoints. See [10-nfr-cross-cutting.md](10-nfr-cross-cutting.md) for where each is enforced.

---

## Performance

| ID | Requirement |
|----|-------------|
| NFR-PERF-01 | Page load (Time to Interactive) under **2 seconds** on a standard corporate network. |
| NFR-PERF-02 | API response for list endpoints (p95) under **300ms** at normal load. |
| NFR-PERF-03 | API response for single-entity reads (p95) under **100ms**. |
| NFR-PERF-04 | Dashboard KPI aggregation under **500ms**, using caching (Redis, 60s TTL). |

## Availability / Reliability

| ID | Requirement |
|----|-------------|
| NFR-REL-01 | **99.9% uptime** SLA (≈ 8.7 hours downtime/year max). |
| NFR-REL-02 | Recovery Time Objective (RTO) under **1 hour** after a failure. |
| NFR-REL-03 | Recovery Point Objective (RPO) under **5 minutes** (minimal data loss). |
| NFR-REL-04 | Database automatic failover (Multi-AZ), failover under **60 seconds**. |

## Security

| ID | Requirement |
|----|-------------|
| NFR-SEC-01 | All communication encrypted with **TLS 1.2+** (1.3 preferred). |
| NFR-SEC-02 | All sensitive data encrypted at rest using **AWS KMS-managed keys**. |
| NFR-SEC-03 | Auth tokens stored **in memory only** (never localStorage/sessionStorage). |
| NFR-SEC-04 | Comply with **OWASP Top 10**; no High/Critical vulnerabilities before production. |
| NFR-SEC-05 | Rate limiting via WAF at **100 requests/min per IP** for authenticated endpoints. |

## Scalability

| ID | Requirement |
|----|-------------|
| NFR-SCALE-01 | Scale from **25 to 500+ users** without architectural changes. |
| NFR-SCALE-02 | Backend horizontal scaling via **ECS Fargate autoscaling** (~70% CPU target). |
| NFR-SCALE-03 | All list endpoints use **cursor-based pagination**. |

## Maintainability / Operations

| ID | Requirement |
|----|-------------|
| NFR-OPS-01 | All requests include a **correlation ID** for cross-service traceability. |
| NFR-OPS-02 | Automated alerts within **2 minutes** when error rate exceeds **1%**. |
| NFR-OPS-03 | At least **80% unit test coverage** for core business logic. |
| NFR-OPS-04 | **Zero-downtime deployments** (rolling updates via ECS). |
| NFR-OPS-05 | All infrastructure managed via **IaC** (Terraform or AWS CDK); no manual changes. |

## Compliance / Data Protection

| ID | Requirement |
|----|-------------|
| NFR-COMP-01 | All PII stored within the **EU region (eu-west-1)** for data residency. |
| NFR-COMP-02 | Support **GDPR right-to-erasure within 30 days** of request. |
| NFR-COMP-03 | Audit logging complies with **ISO 27001** (integrity, traceability, time sync). |

---

## Tensions worth flagging (see [10-nfr-cross-cutting.md](10-nfr-cross-cutting.md))
- **RPO < 5min** (NFR-REL-03) vs transactional audit writes — verify backup/replication actually meets it under load.
- **60s KPI cache** (NFR-PERF-04) vs correctness — compliance-sensitive views must never be served stale.
- **GDPR erasure 30d** (NFR-COMP-02) vs **audit immutability** (FR-AUDIT-03) — erase PII in operational tables, keep audit rows with PII redacted.
- **Zero-downtime deploys** (NFR-OPS-04) require backward-compatible (expand/contract) DB migrations.
- **>1% error alarm** (NFR-OPS-02) must exclude expected 4xx or it fires constantly.
- **PII residency** (NFR-COMP-01) — watch backups, logs, Redis, and third-party integrations (Slack, email) leaking PII out of region.
