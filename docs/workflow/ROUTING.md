# Skill routing (choose by problem, not by count)

| User intent | Default skill | Optional specialist if evidence requires |
|---|---|---|
| New behavior / requirement | plan-feature | design-api, design-db, build-ui |
| Existing bug / failed restore | root-cause | data-integrity, test-engineering |
| API schema / compatibility | design-api | design-db, test-engineering |
| Database schema, locks, transactions | data-integrity | design-db, test-engineering |
| UI/layout/a11y | build-ui | test-engineering |
| Refactor / simplify | clean-code | test-engineering |
| Test request | test-engineering | — |
| PR code review | review-pr | audit-sec |
| Security issue | audit-sec | data-integrity |
| Slow execution | optimize-perf | data-integrity |
| Pipeline failure or setup | ci-cd | root-cause |
| Build distribution | release-management | ci-cd |
| Git cleanup / rollback | safe-git-workflow | — |
| Next session / agent switch | project-handoff | — |

**Use 0 skills for trivial edits if no specialist workflow helps.** A skill can be invoked alone; listing two does not mandate running both. If multiple apply, name one primary and invoke another only for a concrete need. Read source docs and repo conventions rather than loading all skill manuals.
