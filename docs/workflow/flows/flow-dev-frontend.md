# flow-dev-frontend — Web, desktop and mobile UI development

This workflow is tool/language independent and applies to new or existing projects. Read `rules/CORE.md`; choose task Skills sparingly. Do not impose a reference app architecture on an existing repository.

## Phase 1: Discover
Identify framework, application type, routing, design system, state/data-fetching pattern and platform navigation conventions.

**Gate:** Evidence and scope are clear.

## Phase 2: Design
Specify UI states, user journeys, responsive/adaptive behaviors, accessibility, form validation and contract alignment.

**Gate:** Evidence and scope are clear.

## Phase 3: Implement
Reuse established components/tokens; separate presentation and business logic, handle async errors and optimistic states carefully.

**Gate:** Evidence and scope are clear.

## Phase 4: Verify
Test keyboard/focus/a11y, responsive targets, loading/error/empty states, critical E2E flow, performance where measured.

**Gate:** Write down checks performed, results and any unverified steps.

## Phase 5: Package
For web validate production bundle and deployment config; for desktop/mobile validate installers, signing, permissions, native integrations and upgrades.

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
