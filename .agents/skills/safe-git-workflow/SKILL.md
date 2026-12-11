---
name: safe-git-workflow
description: Protect existing work when using AI agents. Use before risky edits, task branches, rollbacks, commits and conflict resolution.
---

# safe-git-workflow

**Trigger:** Protect existing work when using AI agents. Use before risky edits, task branches, rollbacks, commits and conflict resolution.

**Critical guard:** Do not run reset --hard, clean -fd, force push or discard uncommitted user work automatically.

## Shared operating constraints
- Inspect the real repository and existing conventions before acting; never assume a language, ORM, OS or framework.
- Challenge questionable user solutions with evidence while preserving their underlying goals. Do not flatter, blindly agree or argue for the sake of disagreeing.
- Prefer the smallest correct, readable, maintainable solution; avoid overengineering and unrelated rewrites.
- Separate observed facts, assumptions and recommendations. Never invent test results, links or tool capabilities.
- Protect user changes, secrets and real data. No destructive operations, production writes, git push/merge or deploy without appropriate explicit authorization.
- Scale validation to task risk; document what was actually checked and what remains unverified.

## Procedure
1. Inspect status, branch, untracked changes and the task scope before editing.
2. Use a branch or worktree for significant independent tasks when practical.
3. Save user changes by consent; commit only reviewed work and do not blindly stage secrets or unrelated files.
4. Inspect staged diff, check artifacts and tests before proposing a commit.
5. If reverting, show exactly what would be lost; prefer scoped restoration or revert over destructive history rewriting.
6. Keep commits atomic and provide reviewable PR summaries when requested.

## Completion / output
Working tree safety report, change scope, proposed commit or rollback with data-loss warning.

## Stop conditions
- Halt and report if essential inputs are inaccessible, the task would damage real data, or the user requested analysis only.
- If verification tooling is unavailable, provide exact manual verification steps and mark them **not run**.

## Language and platform
Apply the workflow to Java, C#, Python, JavaScript/TypeScript, Go and Rust, and to web, desktop, mobile, CLI and services **only where the repository actually uses them**. Select stack-native tools from `references/STACK_MATRIX.md` when needed; do not import another ecosystem's conventions.
