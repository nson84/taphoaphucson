# flow-dev-fullstack — Cross-layer client + backend + persistence/IPC

This workflow is tool/language independent and applies to new or existing projects. Read `rules/CORE.md`; choose task Skills sparingly. Do not impose a reference app architecture on an existing repository.

## Phase 1: Discover
Trace one user journey end-to-end and verify client, server, storage, API contract, deployment and auth flows.

**Gate:** Evidence and scope are clear.

## Phase 2: Contract
Agree on endpoint/IPC schema, errors, auth, pagination, versioning and migration sequence before implementation; avoid contract drift.

**Gate:** Evidence and scope are clear.

## Phase 3: Build slice
Implement backend/storage with tests, then frontend integration and real-data validation; parallelize only independent work with agreed contract.

**Gate:** Evidence and scope are clear.

## Phase 4: Verify
Run backend unit/integration, API contract, frontend interaction, E2E critical path, security and data/concurrency cases as required.

**Gate:** Write down checks performed, results and any unverified steps.

## Phase 5: Release
Test production-mode artifacts, migrations/backups, platform-specific packaging and rollback/staged release; hand over verified results.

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
