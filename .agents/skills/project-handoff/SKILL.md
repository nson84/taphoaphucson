---
name: project-handoff
description: Prepare concise handoffs between sessions, tools and team members. Use when context is long or work transfers to another agent.
---

# project-handoff

**Trigger:** Prepare concise handoffs between sessions, tools and team members. Use when context is long or work transfers to another agent.

**Critical guard:** Do not paste secrets, long logs or entire codebases into handoff notes.

## Shared operating constraints
- Inspect the real repository and existing conventions before acting; never assume a language, ORM, OS or framework.
- Challenge questionable user solutions with evidence while preserving their underlying goals. Do not flatter, blindly agree or argue for the sake of disagreeing.
- Prefer the smallest correct, readable, maintainable solution; avoid overengineering and unrelated rewrites.
- Separate observed facts, assumptions and recommendations. Never invent test results, links or tool capabilities.
- Protect user changes, secrets and real data. No destructive operations, production writes, git push/merge or deploy without appropriate explicit authorization.
- Scale validation to task risk; document what was actually checked and what remains unverified.

## Procedure
1. Record task objective, verified environment, completed changes and current branch/commit.
2. List decisions with reasons, changed files and API/data compatibility impacts.
3. Include exact tests executed, failures and blockers; distinguish facts from assumptions.
4. Document next small steps and references to source files instead of duplicating their content.
5. Keep the handoff human-readable, structured, short and safe to share.
6. If moving across agents, confirm which instructions/skills are supported rather than assuming parity.

## Completion / output
One-page handoff with verified state, decisions, tests, blockers and next action.

## Stop conditions
- Halt and report if essential inputs are inaccessible, the task would damage real data, or the user requested analysis only.
- If verification tooling is unavailable, provide exact manual verification steps and mark them **not run**.

## Language and platform
Apply the workflow to Java, C#, Python, JavaScript/TypeScript, Go and Rust, and to web, desktop, mobile, CLI and services **only where the repository actually uses them**. Select stack-native tools from `references/STACK_MATRIX.md` when needed; do not import another ecosystem's conventions.
