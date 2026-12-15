# Data model overview

Recensa is a multi-tenant platform on PostgreSQL. This page describes the data model at a high level. The migrations themselves are not published.

## Tenancy and security

- Every customer works inside a **workspace** (organization). Members hold one of four roles: `owner`, `admin`, `member`, `viewer`.
- Row-level security is enabled on every table, and tenant isolation is enforced in the database itself, not only in application code.
- Composite foreign keys make cross-workspace references impossible, even for a buggy query.
- Privileged operations go through a small set of restricted database functions with a fixed, empty search path.
- Customers can never read execution jobs or stored credentials directly. Audit records cannot be changed by ordinary users.

## Entities

| Entity | Purpose |
| --- | --- |
| Workspaces, members, profiles | Tenancy and roles |
| Audit log | Append-only security and operational history |
| Agents and agent versions | Registered AI agents and every configuration they have had |
| Agent connections | Endpoint and authentication settings for each agent |
| Connection secrets | Encrypted credentials, in a private schema |
| Test suites and test cases | Versioned evaluation scenarios |
| Evaluation runs | One execution of a suite against an agent, with a frozen snapshot of everything involved |
| Evaluation jobs | Persistent server-side execution queue |
| Results and scores | Per-case output and each scorer's verdict and rationale |
| Findings | Failures and vulnerabilities, with severity and a lifecycle |
| Evidence records | Commitments to configuration, execution, results and report |
| Kaspa anchors | On-chain commitments of each run's digest |

## Lifecycles

| Entity | States |
| --- | --- |
| Agent | draft, active, archived |
| Connection | unverified, verified, failed, disabled |
| Evaluation run | queued, running, completed, partial, failed, cancelled |
| Job | pending, running, completed, failed, cancelled |
| Finding severity | critical, high, medium, low, informational |
| Finding | open, investigating, resolved, accepted, dismissed |
| Anchor | pending, submitted, confirmed, failed |

## Test categories and scorers

Test categories: accuracy, instruction following, groundedness, hallucination, policy compliance, prompt injection, data leakage, multi-turn, consistency, task completion, performance, custom.

Scorer types: deterministic, LLM judge, human.

## Run integrity

A run cannot be created without a complete snapshot of its subject, harness, suite and scorers in the open run-record format (`docs/run-record/v1.md`). Configuration is immutable once a run starts, so every result points at exactly what was tested.
