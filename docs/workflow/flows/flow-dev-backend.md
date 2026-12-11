# flow-dev-backend — Backend, APIs, workers and server-side services

This workflow is tool/language independent and applies to new or existing projects. Read `rules/CORE.md`; choose task Skills sparingly. Do not impose a reference app architecture on an existing repository.

## Phase 1: Discover
Inspect runtime, module boundaries, data storage, auth, API/IPC contracts, transaction boundaries, dependencies and currently run tests.

**Gate:** Evidence and scope are clear.

## Phase 2: Design
Specify DTO/schema, validation, error semantics, persistence, query access, invariants and compatibility; challenge risky shortcuts.

**Gate:** Evidence and scope are clear.

## Phase 3: Implement
Keep controllers/handlers thin where architecture supports it, separate business logic from transport, handle cancellation/timeouts and errors.

**Gate:** Evidence and scope are clear.

## Phase 4: Verify
Unit tests for rules, integration for DB/transactions, contract for consumers, concurrency/idempotency for critical writes, security for auth/input.

**Gate:** Write down checks performed, results and any unverified steps.

## Phase 5: Operate
Set health checks, structured logs/metrics without secrets, migration/version policy, reproducible build and recovery plan.

**Gate:** Write down checks performed, results and any unverified steps.

## Real-world constraints
- Preserve behavior and user data; follow current team conventions and code ownership.
- Prefer automated CI gates to agent-only promises; do not over-test trivial cosmetic edits.
- For high-risk auth/finance/inventory/migration/backup work, require explicit invariants, failure simulations and additional approval.
- A development server is not proof that a distributable web/desktop/mobile artifact works.

## Delivery checklist
- [ ] User goal and scope understood, assumptions identified
- [ ] Existing conventions preserved and code readable
- [ ] Relevant checks executed; failure cases covered
- [ ] Diff reviewed, no secrets or unrelated changes
- [ ] Docs updated only where behavior/contract/operation changed
- [ ] No unapproved commit, push, migration, deploy or data destruction
