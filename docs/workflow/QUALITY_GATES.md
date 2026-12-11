# Verification by risk — rules + enforceable automation

| Risk | Examples | Minimum evidence |
|---|---|---|
| Low | Copy text, isolated styling | Diff + relevant check/visual preview if possible |
| Medium | CRUD, forms, business rules | Targeted tests, lint/type-check/build as applicable; review diff |
| High | Auth, stock, money, data migration, concurrency, backup/restore | Invariants, integration/regression, negative/duplicate/failure cases, security review, staged verification, explicit approval for real-data changes |

**Definition of Done:** acceptance criteria met; scope inspected; relevant tests executed with results; production artifact validated where applicable; known limitations documented; approvals obtained for external actions.

CI gates are stronger than promises: configure lint, static checks, tests and build *based on actual repository scripts*. Do not invent CI YAML as universally executable. Agent hooks differ across products and must never substitute for repository CI.
