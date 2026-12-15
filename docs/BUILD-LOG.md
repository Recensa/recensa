# Build log

Milestones in the private Recensa platform repository.

| Date | Milestone |
| --- | --- |
| 2026-12-06 | Project started: Next.js, TypeScript, PostgreSQL. |
| 2026-12-06 | Multi-tenant database foundation: workspaces, roles, row-level security, audit log, verified security policies. |
| 2026-12-06 | Evaluation data model: agents, connections, suites, runs, jobs, results, scores, findings, evidence and anchors. Authentication and workspace onboarding. |
| By 2026-12-14 | Agent management and connection management, with encrypted credential storage. |
| By 2026-12-14 | Secure outbound networking: endpoint rules, DNS filtering, IP-pinned HTTPS transport. |
| By 2026-12-14 | Execution adapters for generic JSON and OpenAI-compatible agents, credential-exposure detection and the integrated execution engine. |
| 2026-12-14 | Connection verification service with per-workspace rate limiting. All 44 live connection checks pass against the real database. |
| 2026-12-15 | Run provenance: model, harness and scorer identity pinned in every run snapshot and hashed. |
| 2026-12-15 | Open run-record format, reference implementation and verifier (`docs/run-record/`, `packages/run-record/`). |
| 2026-12-15 | Public website. |

Next: scoring, findings and risk reports end to end, then Kaspa anchoring on testnet.
