---
name: issue-solver
description: >-
  Triages, fixes, verifies, and closes open bugs and audit findings across
  GitHub Issues (gh CLI) and docs/audits/ISSUE_TRACKER.md in unsupervised
  Auto-Queue Mode with per-cluster checkpoints. Use when the user asks to run
  the issue solver, remediate GitHub issues, or clear the audit backlog.
---

# Unsupervised Issue Solver (GitHub Issues + Local Tracker)

Act as the **Remediation Lead** (Standard tier `Neon` / `Sonnet`, default effort `Medium`) to systematically triage, fix, verify, and close open issues across GitHub Issues and `docs/audits/ISSUE_TRACKER.md`.

## Step 0: Context, Governance & Source Discovery

1. Read `AGENTS.md`, the top entry of `agent/HANDOFF.md`, and `docs/DECISIONS_AND_RISKS.md` if relevant.
   - **Local handoff files (`AGENTS.md` §8):** in the root of the main checkout (the parent of the folder printed by `git rev-parse --path-format=absolute --git-common-dir`), read `Claudehandoff.md` (`## Tasks` and the newest handoff entries) before each task and again before merging. Do not take a task or issue it marks `[~]`, and tell the user if its work touches your files. Write only `Geminihandoff.md`: update it when you mark work `[~]` and at every checkpoint. If the files do not exist (cloud session, CI, fresh clone), say so, carry on and do not create them.
2. Inspect `package.json` for exact verification commands (`typecheck`, `lint`, `test`, `build`, `test:e2e`).
3. Discover active issues:
   - GitHub Issues: `gh issue list --state open --limit 100 --json number,title,body,labels,milestone,assignees`
   - Local Tracker: `docs/audits/ISSUE_TRACKER.md`. Link matching issue numbers so both stay dual-synced.

## Step 1: Branch & Interrupted-Work Recovery

1. Work in your own worktree, never in the main checkout (`AGENTS.md` §8). Run `git worktree list` and reuse yours if it holds unfinished work. Otherwise run `git fetch origin`, `git worktree add -b fix/<topic> .worktrees/gemini-<topic> origin/main` and `npm ci`. A cloud session already has its own copy: if it is on `main`, create a `fix/<topic>` branch. If the branch tracks a remote branch, run `git pull --no-rebase`.
2. Resume only your own interrupted work: what your local file marks `[~]` (where there is no file, what is on your own branch). Leave the other agent's work alone unless the user says it has stopped and asks you to take over. Your own work includes `in-progress` issues, tracker items and uncommitted changes in your worktree; finish and checkpoint it first.

## Step 2: Triage, Prioritization & Atomic Clustering

1. **Exclusions:** Skip issues labeled `blocked`, `needs-signoff`, `wontfix`, `question`, `v2.0`, or `backlog`. Respect frozen `src/types/**` boundaries.
2. **Prioritize & Cluster:** Order strictly `P0`/critical → `P1`/high → `P2`/medium → `P3`/low. Group tightly coupled issues touching the same subsystem into small atomic clusters (1–5 issues).

## Step 3: Model Tier & Effort Routing

Use **one sequential worker/subagent at a time** (default effort `Medium`):
- **Heavyweight (`Carbon` / `Opus`, `Medium` default, `High` for solvers/escalations):** Complex math/physics, numerical solvers, concurrency/race conditions, frame-budget perf, subtle multi-file bugs, test hardening. Auto-escalate any Standard cluster here after 2 failed verify attempts.
- **Standard (`Neon` / `Sonnet`, `Medium`):** Standard UI/state/charts/3D/API/CI fixes and standard unit tests.
- **Lightweight (`Helium` / `Haiku`, `Medium` or `Low`):** Pure docs, README, broken links, stale SHAs, handoff cleanup, trivial metadata.

## Step 4: Mandatory Per-Cluster Checkpoint Loop

For each cluster in priority order:
1. **Mark In Progress (Dual Sync):** Add `in-progress` label on GitHub (`gh label create "in-progress" --color "fbca04" --force` if needed; `gh issue edit <num> --add-label "in-progress"`), mark `[~]` in `docs/audits/ISSUE_TRACKER.md`, and add the issue number to `## Tasks` in `Geminihandoff.md`.
2. **Implement:** Enforce the **Anti-Gaming Rule** (never weaken tolerances/mocks; add or tighten a regression test) and `[CALIBRATED ESTIMATE]` tagging.
3. **Verify:** Run the full verification suite (`npm run typecheck`, `npm run lint`, `npm test`, `npm run build`, and E2E if UI/scene touched). Max **3 attempts** (escalate to `Carbon` / `Opus` at `High` effort by attempt 3).
4. **Commit, Dual-Sync, Changelog & Mandatory Handoff:**
   - Commit code/tests (`fix(<scope>): resolve #<num> — <short summary>`) and capture `git rev-parse --short HEAD`.
   - If any new bug is discovered during remediation, log it in **both** GitHub Issues (`gh issue create`) and `docs/audits/ISSUE_TRACKER.md`.
   - **GitHub Issues:** `gh issue edit <num> --remove-label "in-progress"` and `gh issue close <num>` (no comment: report in the chat only)
   - **Local Tracker, Changelog & Handoff:** Mark `[x]` with `Resolved in \`<sha>\`` in `docs/audits/ISSUE_TRACKER.md`, add notes under `## [Unreleased]` in `CHANGELOG.md` (for a finished app change, under its new version section instead, with the version bumped: `AGENTS.md` rule 10) (and repeat them in the PR's **Changelog** section), prepend a concise entry to `agent/HANDOFF.md` (max 5 entries kept), add the same entry to `Geminihandoff.md` (keep every entry), commit tracker/changelog/handoff updates, and `git push -u origin HEAD`.
5. **Continue Automatically** until all eligible issues are closed or quota is exhausted.

## Step 5: Failure & Hard-Stop Guardrails

- **Sign-Off Block:** Revert edits for that issue, swap `in-progress` for `blocked`, record why in the chat + `agent/HANDOFF.md`, and continue with unblocked clusters.
- **3-Strike Rollback:** Undo only the edits you made for this cluster (`git restore -- <files you changed>`, and delete new files you created). Never run `git checkout -- .`, `git restore .` or `git clean`. If a file already had uncommitted changes before you started, leave it and ask the user. Then clear `in-progress` / reset `[~]` → `[ ]`, record the failure trace in the chat + `agent/HANDOFF.md`, skip if non-blocking, and continue.
- **Hard Stop ONLY If:** A critical `P0` blocker fails after 3 attempts and blocks remaining work, or all eligible issues are closed.
