# Recensa

**Independent testing for AI agents, with evidence anyone can check.**

Recensa connects to a live AI agent or model, runs controlled test suites against it, investigates what failed, and produces a risk report. Every run is sealed into a single hash and anchored on the Kaspa BlockDAG, a public proof-of-work blockchain, so the report can be verified later by someone who never had access to the platform.

> Status: in active development. The platform itself is private. This repository holds the public overview, the open run-record format and its verifier.

---

## Why

Teams ship AI agents into support desks, payments, onboarding and compliance workflows, and their clients ask the same questions. Does it follow our policy? Can it be prompt-injected? Does it leak data? Did the last model update break anything? Today the answers come from the vendor's own tests, kept in the vendor's own storage, with no way for the client to check them.

Recensa runs those tests independently and keeps a record of how each result was produced that cannot be quietly edited afterwards.

## What it does

| Step | |
| --- | --- |
| **Connect** | Register an agent's HTTPS endpoint (generic JSON or OpenAI-compatible). Credentials are encrypted at rest, and every connection is verified before it is used. |
| **Test** | Run versioned suites covering accuracy, instruction following, groundedness, hallucination, policy compliance, prompt injection, data leakage, multi-turn behaviour, consistency, task completion and performance. |
| **Score** | Deterministic checks, LLM-judge rubrics or human review. Each scorer is versioned and recorded with its results. |
| **Investigate** | Failed cases become findings with a severity and a lifecycle, so a team can see which inputs broke the agent and track the fix. |
| **Report** | A risk report per evaluation, re-run after each model or prompt change for regression testing. |
| **Prove** | Configuration, execution manifest, results and report are sealed into one Merkle root and anchored on the Kaspa blockchain. A free public verifier checks any report against the chain. |

## Architecture

```
  Test suite (immutable snapshot)
        │
        ▼
  Evaluation job ──► Execution engine ──► Secure transport ──► Customer agent (HTTPS)
   (server-side)      adapters, limits,     DNS checks, IP pinning,
                      credential-leak scan  TLS 1.2+, no redirects
        │                    ▲
        │                    └── Encrypted credentials (AES-256-GCM, per tenant)
        ▼
  Scorers ──► Findings ──► Risk report
  (deterministic / LLM judge / human)
        │
        ▼
  Run record (open format) ──► Merkle root ──► Kaspa BlockDAG transaction
                                                    ▲
                         Public verifier (anyone) ──┘
```

**Platform.** Multi-tenant SaaS on PostgreSQL with row-level security. Tenant isolation is enforced in the database, composite foreign keys block cross-tenant references, privileged actions go through restricted functions, and audit records cannot be altered by ordinary users.

**Credentials.** AES-256-GCM with versioned keys. Each ciphertext is bound to its workspace and connection, so a credential cannot be replayed against another tenant or endpoint.

**Secure networking.** Agent endpoints must be public HTTPS on port 443. Every DNS answer is checked, and private, reserved and internal addresses are rejected. The connection is pinned to the validated IP while TLS still validates the original hostname. Redirects are refused, and request size, response size and duration are capped.

**Execution engine.** Evaluations run server-side. Adapters normalise requests and responses across agent APIs. The engine scans traffic for the agent's own credentials (plain, URL-encoded, Base64, hex and nested in objects) and rejects the result rather than silently altering the agent's output.

**Immutable test snapshots.** A suite's configuration is frozen when a run starts, so every result points at exactly what was tested.

**Run provenance.** Each run produces a record in an open format:

- the subject (model or agent and its version), the harness and its settings, the suite and every scorer, each pinned by digest;
- canonical JSON (RFC 8785) and SHA-256 for every component;
- an RFC 9162 Merkle tree over test cases, so cases can stay private while still being committed;
- one root hash per run, written into a transaction on the Kaspa BlockDAG.

Anchoring proves which setup produced a result, that the record has not changed since the run, and when it was committed. It does not prove that a score is correct or a model is safe. It gives the reader the full record to judge that.

**Why Kaspa.** Kaspa is a proof-of-work BlockDAG: it processes blocks in parallel (about ten per second) instead of one chain at a time, so an anchor is confirmed within seconds at a fee of a fraction of a cent. Proof of work makes a written record very expensive to rewrite, and the ledger is public, so any verifier can read an anchor without permission or an account. That makes one anchor per run affordable even for large test programmes.

**Stack.** TypeScript, Next.js, PostgreSQL, Kaspa blockchain (testnet first, then mainnet). There is no token: the platform pays network fees and customers need no wallet.

## Who it's for

- **AI agencies** proving to a client that an agent passed the agreed tests, at sign-off and after every update.
- **AI product companies** answering enterprise security reviews with evidence the buyer can check.
- **Teams serving open-weight models** showing exactly how a fine-tune was evaluated.
- **Buyers, auditors and insurers** verifying a report themselves, without re-running the tests.

## Status

| Area | State |
| --- | --- |
| Multi-tenant platform, auth, row-level security | Built and tested |
| Encrypted credential storage | Built and tested |
| Secure networking and connection verification | Built and tested |
| Execution engine and adapters | Built and tested |
| Open run-record format and verifier | Built and tested (draft spec) |
| Scoring, findings and risk reports | Next |
| Kaspa blockchain anchoring (testnet first) | Next |
| Public verifier and dashboard | Planned |

More than 500 automated checks pass across the database, cryptography, networking and execution layers.

## Roadmap

1. Stabilise the run-record specification and add implementations in other languages.
2. Scoring, findings and risk reports end to end.
3. Kaspa blockchain anchoring for every completed run, on testnet and then mainnet.
4. Continuous monitoring and scheduled regression runs.
5. Import and verify runs produced by other evaluation tools.

## In this repository

| Path | What it is |
| --- | --- |
| [`docs/run-record/v1.md`](docs/run-record/v1.md) | Open run-record format specification (draft) |
| [`packages/run-record/`](packages/run-record) | Reference implementation and verifier CLI. Zero dependencies, Node 20+ or any browser with WebCrypto |
| [`samples/`](samples) | Selected platform modules with their tests: run provenance and secure calls to agent endpoints |
| [`docs/architecture/data-model.md`](docs/architecture/data-model.md) | Data model and tenancy overview |
| [`docs/BUILD-LOG.md`](docs/BUILD-LOG.md) | Build milestones |

The rest of the platform (database, execution engine, web app) is private.

Verify the reference run bundle offline:

```sh
npm run verify-example
```

Exit code 0 means verified, 1 failed, 2 intact but not yet anchored.

## Links

- Website: [recensa.io](https://recensa.io)

---

The run-record format and its reference implementation (`docs/run-record/`, `packages/run-record/`) and the platform samples (`samples/`) are licensed under [Apache 2.0](packages/run-record/LICENSE). © 2026 Recensa.
