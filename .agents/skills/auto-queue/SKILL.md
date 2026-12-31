---
name: auto-queue
description: >-
  Runs milestone tasks from agent/TASKS.md sequentially in Auto-Queue Mode with
  per-task verification, tracker updates, handoff logging, and git push
  checkpoints. Use when the user asks to run auto-queue, work through the task
  board continuously, or resume an interrupted milestone run.
---

# Auto-Queue Mode (Milestone Task Runner)

Execute unblocked milestone tasks in `agent/TASKS.md` continuously until quota is exhausted, a Hard Stop condition is hit, or all eligible tasks are `[x]`.

**Default Effort Level:** `Medium` (escalate to Heavyweight `Carbon` / `Opus` at `High` effort after 2 failed verify attempts).

## Step 1: Context, Branch & Recovery Check

1. Read `AGENTS.md`, `agent/TASKS.md`, and the **top entry only** of `agent/HANDOFF.md`. Read only the sections of `docs/plan/` relevant to the active task.
2. Check `git status -sb` and current branch:
   - If on `main` (clean), create and switch to `feat/implementation` (or pull and checkout if it already exists on `origin`).
   - If already on a `feat/*` branch, run `git pull --no-rebase` if a remote tracking branch exists.
3. Check `agent/TASKS.md` for any `[~]` task interrupted by a previous session or quota limit:
   - Inspect `git diff`, finish implementing it against the spec, pass its exact `Verify Gate`, and complete its commit/push checkpoint before picking a new task.

## Step 2: Continuous Checkpoint Loop

Repeat until quota is exhausted or a Hard Stop triggers:

1. Pick the next unblocked `[ ]` task in `agent/TASKS.md` in milestone order (respect blocking Verification Gates and frozen `src/types/**` boundaries).
2. Mark the task `[~]` in `agent/TASKS.md`.
3. Implement cleanly following `AGENTS.md` (Anti-Gaming Rule, `[CALIBRATED ESTIMATE]` tags, Zero-Re-Render Rule).
4. Run the task's exact `Verify Gate` command until green (max **3 attempts**; escalate to `Carbon` / `Opus` at `High` effort on attempt 3).
5. **Checkpoint immediately before touching the next task:**
   - Commit code/tests cleanly (`feat(<TASK-ID>): <short summary>`) and capture `git rev-parse --short HEAD`.
   - Update `CHANGELOG.md` under `## [Unreleased]` (for a finished app change, under its new version section instead, with the version bumped: `AGENTS.md` rule 10) (and repeat the same notes in the PR's **Changelog** section when opening/updating a PR).
   - Mark `[x]` with the short commit SHA in `agent/TASKS.md` (if any new bug was discovered, log it in both GitHub Issues and `docs/audits/ISSUE_TRACKER.md`).
   - **Mandatory Handoff:** Prepend a concise entry to `agent/HANDOFF.md` (max 10 lines; include model + effort level; **retain only the latest 5 entries**).
   - Commit tracker/changelog/handoff updates (or include cleanly) and run `git push -u origin HEAD`.
6. Loop immediately to step 1 without pausing for user input.

## Hard Stop Conditions

Stop and report clearly **ONLY** if:
- A task requires modifying frozen contracts (`src/types/**`) or an unresolved product/branding decision,
- A `Verify Gate` fails after **3 fix attempts** (including `Carbon` / `Opus` escalation), or
- All eligible tasks in `agent/TASKS.md` are `[x]`.
