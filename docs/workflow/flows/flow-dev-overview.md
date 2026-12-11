# flow-dev-overview — Universal development lifecycle

This workflow is tool/language independent and applies to new or existing projects. Read `rules/CORE.md`; choose task Skills sparingly. Do not impose a reference app architecture on an existing repository.

## Phase 1: Discover
Identify greenfield versus existing system, user objective, stack, restrictions, existing conventions and code ownership. Evaluate the proposed implementation critically.

**Gate:** Evidence and scope are clear.

## Phase 2: Prepare
Confirm clean working state or isolate with task branch/worktree. Write concise acceptance criteria and test plan, not lengthy speculative docs.

**Gate:** Evidence and scope are clear.

## Phase 3: Implement
Choose smallest vertical slice; review diff frequently; invoke at most relevant task Skills.

**Gate:** Evidence and scope are clear.

## Phase 4: Verify
Execute risk-appropriate tests/lint/build. For high-risk systems check transactions, secrets, concurrency, migration and rollback.

**Gate:** Write down checks performed, results and any unverified steps.

## Phase 5: Deliver
Report evidence, failures, remaining risks. Update relevant docs and request approval for commit/merge/deploy.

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
