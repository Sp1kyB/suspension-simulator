---
description: Run milestone tasks from agent/TASKS.md sequentially in Auto-Queue Mode with per-task verification and git push checkpoints.
---

Run in **Auto-Queue Mode** per `AGENTS.md` and `CLAUDE.md`.
**Lead:** `sonnet` at `Medium` effort (default unless overridden in `$ARGUMENTS`).

### 1. Startup & Recovery Check
1. Read `AGENTS.md`, `agent/TASKS.md`, and the **top entry only** of `agent/HANDOFF.md`. Read only the sections of `docs/plan/` relevant to the active task.
2. Run `git status -sb`:
   - If on `main` (clean), create/checkout `feat/implementation` (or pull and checkout if it exists on `origin`).
   - If already on a `feat/*` branch, run `git pull --no-rebase` if a remote tracking branch exists.
3. Inspect `agent/TASKS.md` for any `[~]` task interrupted by a previous session or quota limit. Finish, verify, and checkpoint it before picking a new task.

### 2. Continuous Checkpoint Loop
1. Pick the next unblocked `[ ]` task in `agent/TASKS.md` in milestone order (respect blocking Verification Gates and frozen `src/types/**`).
2. Mark it `[~]` in `agent/TASKS.md`.
3. Delegate implementation to one sequential subagent using explicit model aliases (`"opus"` / `Carbon`, `"sonnet"` / `Neon`, `"haiku"` / `Helium` — **never** `"inherit"`) or `.claude/agents/{opus,sonnet,haiku}-fixer.md`. Default effort is `Medium`.
4. Lead runs the task's exact `Verify Gate` command until green (max **3 attempts**; escalate to `opus` at `High` effort on attempt 3).
5. **Checkpoint immediately before touching the next task:**
   - Commit code/tests (`feat(<TASK-ID>): <short summary>`) and capture `git rev-parse --short HEAD`.
   - Update `CHANGELOG.md` under `## [Unreleased]` (for a finished app change, under its new version section instead, with the version bumped: `AGENTS.md` rule 10) (and repeat the same notes in the PR's **Changelog** section when opening/updating a PR).
   - Mark `[x]` with the short commit SHA in `agent/TASKS.md` (log any newly discovered bugs in both GitHub Issues and `docs/audits/ISSUE_TRACKER.md`).
   - **Mandatory Handoff:** Prepend a concise entry to `agent/HANDOFF.md` (max 10 lines; include model + effort; **retain only the latest 5 entries**).
   - Commit tracker/changelog/handoff updates (or include cleanly) and run `git push -u origin HEAD`.
6. Loop immediately to step 1 without pausing.

### Hard Stop Conditions
Stop and report clearly **ONLY** if:
- A task requires modifying frozen contracts (`src/types/**`) or an unresolved product decision,
- A `Verify Gate` fails after **3 fix attempts** (including `opus` escalation), or
- All eligible tasks in `agent/TASKS.md` are `[x]`.
