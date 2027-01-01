# Multi-Agent Execution Workflow — Antigravity (Gemini) + Claude Code

> **Audience:** Human operator playbook & reusable prompt library (kept out of root [`AGENTS.md`](../AGENTS.md) to keep always-on context lean).
> **Shared Control Files:** [`AGENTS.md`](../AGENTS.md) · [`CLAUDE.md`](../CLAUDE.md) · [`TASKS.md`](./TASKS.md) · [`HANDOFF.md`](./HANDOFF.md) · [`ISSUE_TRACKER.md`](../docs/audits/ISSUE_TRACKER.md)

---

## 1. Context-Lean Session Protocol & Tool Relay

Never paste chat history between **Claude Code** and **Antigravity**. Every fresh session reads only:
1. Root `AGENTS.md` (auto-loaded by Antigravity; imported via `@AGENTS.md` in `CLAUDE.md` for Claude).
2. `agent/TASKS.md` and/or `docs/audits/ISSUE_TRACKER.md` + `gh issue list`.
3. Top entry of `agent/HANDOFF.md` (rolling 5-entry baton; older history lives in `git log`).
   The other agent's local file (`Claudehandoff.md` or `Geminihandoff.md`, `AGENTS.md` §8): its `## Tasks` and newest entries.
4. Only the spec sections and source files inside its assigned scope (plus read-only `src/types/**`).

### Seamless Tool Relay (Antigravity ↔ Claude)
Each tool has its own worktree and local handoff file (`AGENTS.md` §8), and every task or issue cluster checkpoints (verify → commit → update trackers → push). When one tool hits 0% quota:
1. Do **not** revert or clean up anything manually.
2. Open the other tool and tell it that the first one has stopped and that it should take over. Then run the same workflow skill/command (or prompt below).
3. It reads the stopped agent's local file, continues the interrupted work in that agent's worktree (`git worktree list`), and records the takeover in its own file. Without your instruction it leaves the other agent's `[~]` work alone.

---

## 2. Cross-Tool Model Routing & Effort Levels

**Default effort level is `Medium` unless specified otherwise.**

| Tier | Claude | Antigravity (Gemini) | Effort | Track / Task Scope |
| :--- | :--- | :--- | :--- | :--- |
| **Heavyweight** | `Opus` | `Carbon` | `Medium` (`High` for complex physics/solvers, adversarial audits, or 3rd-attempt escalations) | Track A core physics & solvers, 4-bar/6-bar kinematics closure, concurrency/perf, subtle multi-file bugs, test hardening |
| **Standard (Lead)** | `Sonnet` | `Neon` *(or `Orchestrator` for fresh-quota Auto-Queue)* | `Medium` | Lead orchestration, Track B isolated 3D rigs, Track C Worker/charts/store/UI, CI wiring, standard unit/integration tests |
| **Lightweight** | `Haiku` | `Helium` | `Medium` (`Low` for trivial edits) | Pure documentation, README updates, broken links, stale SHAs, `HANDOFF.md` cleanup, trivial `package.json` metadata |

### Track Directory Fences
Never let two concurrent agents edit overlapping paths in the same batch (`src/types/**` is frozen unless explicitly approved):
- **Track A — Physics & Math:** `src/physics/**`, `src/data/**`, `tests/physics/**`
- **Track B — Procedural 3D & Kinematics:** `src/scene/**`, `tests/kinematics/**`
- **Track C — Worker, Charts & UI:** `src/worker/**`, `src/telemetry/**`, `src/store/**`, `src/charts/**`, `src/ui/**`

---

## 3. Tool-Specific Best Practices

### Antigravity (Gemini)
- **Native Skills:** Reusable workflows live in `.agents/skills/` (`auto-queue`, `issue-solver`, `change-request`, `adversarial-audit`). Simply ask Antigravity to run them (e.g., *"Run the auto-queue skill"*) instead of copy-pasting prompts.
- **Model Selection:**
  - Use **`Orchestrator`** (`Medium` effort) for **Auto-Queue** on fresh quota: pairs a heavyweight planner with a fast executor in one sequential thread, auto-escalates after 2 failed test runs, burns ~24% less quota, and avoids Git lock collisions.
  - When quota is low (`< 25%`) on simple tasks, use **`Helium`** (`Medium` or `Low` effort) for docs/boilerplate or **`Neon`** (`Medium` effort) for standard UI/tests.
- **Fresh chat every 3–4 tasks:** Long threads bloat planner context. Because every task commits and pushes, starting a fresh chat keeps token usage lean.
- **Auto-execution:** Allowlist `npm`, `npx`, `git`, `gh` in workspace settings so unattended runs don't stall.
- **When to use `/swarm` (and when NOT to):**
  - **Do NOT use `/swarm`** for sequential/coupled milestones (core physics/solvers) or loops where workers run `git add -A` concurrently (causes `.git/index.lock` errors and tracker overwrites).
  - **Use `/swarm` only** when independent directory tracks exist (e.g., UI vs. 3D/assets after contracts are frozen), with the coordinator alone handling tracker updates and Git commits.

### Claude Code
- **Native Slash Commands & Pinned Subagents:**
  - Slash commands live in `.claude/commands/` (`/auto-queue`, `/issue-solver`, `/change-request`, `/adversarial-audit`).
  - Optional model-pinned subagents live in `.claude/agents/` (`opus-fixer.md`, `sonnet-fixer.md`, `haiku-fixer.md`).
- **Lead + Dynamic Routing:** Launch with `claude --model sonnet` (default effort `Medium`). Spawn **one sequential subagent at a time** using explicit model aliases (`"opus"`, `"sonnet"`, `"haiku"` — **never** `"inherit"`). Auto-escalate any `sonnet` cluster to `opus` (`High` effort) after 2 failed verification attempts.
- **Projects UI Threading:** Run one Coordinator thread that spawns internal `opus`/`sonnet`/`haiku` subagents to avoid multi-branch merge conflicts on trackers.
- **Permissions:** Gitignored `.claude/settings.local.json` pre-approves `npm`, `npx`, `git`, and `gh` while denying `git push --force*`, `git reset --hard*`, and `rm -rf *`.
- **Keep Machine Awake:** Local Claude Code sessions pause if Windows enters sleep mode.

---

## 4. Git Safety, Clash Recovery & Side-by-Side Comparison

1. **Never run Git commands while an agent is actively running.** Wait until it finishes its checkpoint commit.
2. **Safely merging `main` into a feature branch (prefer `merge` over `rebase` on Windows to preserve recorded commit SHAs):**
   ```powershell
   git fetch origin; git merge origin/main
   ```
   If `agent/TASKS.md` or `agent/HANDOFF.md` conflicts, keep both `origin/main`'s spec updates and the branch's `[~]` marks and row removals, remove conflict markers, then:
   ```powershell
   git add agent/TASKS.md agent/HANDOFF.md; git commit -m "chore: merge latest main"; git push -u origin HEAD
   ```
3. **Parallel Execution or Side-by-Side Comparison (`git worktree`):**
   Never `git checkout` inside the main checkout or another agent's worktree. Use a temporary worktree on a second port:
   ```powershell
   git worktree add ..\mtb-sim-compare <commit-sha-or-tag>
   cd ..\mtb-sim-compare
   npm ci; npm run dev -- --port 5174
   ```
   Clean up afterward:
   ```powershell
   git worktree remove ..\mtb-sim-compare
   ```
4. **Release Numbering, Changelog & Tagging (per [`docs/VERSIONING.md`](../docs/VERSIONING.md)):**
   - **Every change** updates `CHANGELOG.md` under `## [Unreleased]`, or under its new version section for a finished app change (with Commit-by-Commit Log rows and issue/PR links) **and** repeats those exact notes in the PR's **Changelog** section.
   - **Every bug** is logged in both GitHub Issues (`gh issue create`) and `docs/audits/ISSUE_TRACKER.md`; every bug fix updates both with the resolving SHA.
   - **Every finished app change** adds one to the last version number in its own pull request and gets a GitHub Release tagged `vX.Y.Z` on the merge commit; documents and tests alone get no version. Bump `package.json` first (`npm version <X.Y.Z> --no-git-tag-version`), move the notes to that version in `CHANGELOG.md`, add a row to `docs/VERSIONING.md`, and verify the full suite (avoid pushing standalone tags before publishing).

---

## 5. Reusable Prompt Templates

> **Tip:** Both Antigravity (`.agents/skills/`) and Claude Code (`.claude/commands/`) have native versions of Prompts A–D installed. You only need to copy-paste these when running outside a repo-aware session or customizing parameters.

### Prompt A — Universal Change Request (CR) Protocol
```markdown
Read `AGENTS.md`, `agent/TASKS.md`, and the top entry of `agent/HANDOFF.md` first. Do NOT start implementation yet.

**Local handoff files (`AGENTS.md` §8):** Claude writes `Claudehandoff.md` and reads `Geminihandoff.md`; Gemini writes `Geminihandoff.md` and reads `Claudehandoff.md`. Both are in the root of the main checkout (the parent of the folder printed by `git rev-parse --path-format=absolute --git-common-dir`). Read the other agent's `## Tasks` and newest handoff entries before each task and again before merging. Do not take a task or issue it marks `[~]`, and tell the user if its work touches your files. Write only your own file: update it when you mark work `[~]` and at every checkpoint. If the files do not exist (cloud session, CI, fresh clone), say so, carry on and do not create them.

Work in your own worktree, never in the main checkout (`AGENTS.md` §8). Run `git worktree list` and reuse yours if it holds unfinished work. Otherwise run `git fetch origin`, `git worktree add -b docs/<topic> .worktrees/<agent>-<topic> origin/main` and `npm ci`. A cloud session already has its own copy: if it is on `main`, create a `docs/<topic>` branch. If the branch tracks a remote branch, run `git pull --no-rebase`.

### Apply Change Request: <Short Title of Change>
Propagate this scope update top-down so specs, contracts, and backlogs stay in sync:

1. **Spec & Design Docs (`docs/plan/Plan.md`, `docs/plan/implementation_plan.md`, `docs/DECISIONS_AND_RISKS.md`):**
   - Update relevant sections to specify: <Describe exact behavior, parameters, UI/UX, and edge cases>.
   - Tag any empirical estimates with `[CALIBRATED ESTIMATE]` and log rationale in `docs/DECISIONS_AND_RISKS.md`.
2. **Authorized Contract Updates (Only If Required):**
   - <State "No changes to frozen contracts" OR explicitly authorize additive fields in `src/types/**` and require `npx tsc --noEmit` to pass.>
3. **Backlog & Handoff Sync (`agent/TASKS.md`, `agent/HANDOFF.md`):**
   - Update affected `[ ]` task scopes in `agent/TASKS.md` (or add new atomic task rows with `Verify Gate` commands).
   - Add an entry under `## [Unreleased]` in `CHANGELOG.md` (repeat it in the PR's **Changelog** section).
   - Prepend a concise CR summary to `agent/HANDOFF.md` (max 5 kept) and add the same entry to your local file (keep every entry).

Commit all updates cleanly (`docs(cr): <short summary>`), push to `origin`, and **STOP** with a summary of updated files.
```

### Prompt B — Auto-Queue Mode (Milestone Task Runner)
*Zero-edit prompt. Paste into a fresh Antigravity (`Orchestrator`, `Medium` effort) or Claude Code (`--model sonnet`, `Medium` effort) session.*

```markdown
Run in **Auto-Queue Mode** per `AGENTS.md` (default effort: `Medium`). Read `AGENTS.md`, `agent/TASKS.md`, and the top entry of `agent/HANDOFF.md` first (read only the sections of `docs/plan/` relevant to the active task).

**Local handoff files (`AGENTS.md` §8):** Claude writes `Claudehandoff.md` and reads `Geminihandoff.md`; Gemini writes `Geminihandoff.md` and reads `Claudehandoff.md`. Both are in the root of the main checkout (the parent of the folder printed by `git rev-parse --path-format=absolute --git-common-dir`). Read the other agent's `## Tasks` and newest handoff entries before each task and again before merging. Do not take a task or issue it marks `[~]`, and tell the user if its work touches your files. Write only your own file: update it when you mark work `[~]` and at every checkpoint. If the files do not exist (cloud session, CI, fresh clone), say so, carry on and do not create them.

### Startup & Recovery Check
1. Work in your own worktree, never in the main checkout (`AGENTS.md` §8). Run `git worktree list` and reuse yours if it holds unfinished work. Otherwise run `git fetch origin`, `git worktree add -b feat/<topic> .worktrees/<agent>-<topic> origin/main` and `npm ci`. A cloud session already has its own copy: if it is on `main`, create a `feat/<topic>` branch. If the branch tracks a remote branch, run `git pull --no-rebase`.
2. Resume only your own interrupted work: what your local file marks `[~]` (where there is no file, what is on your own branch). Leave the other agent's work alone unless the user says it has stopped and asks you to take over. Finish it against the spec, pass its `Verify Gate`, and complete its commit/push checkpoint before moving on.

### Continuous Execution Loop (Repeat Until Quota Exhausted or Hard Stop)
1. Read the other agent's local file again, then pick the next unblocked `[ ]` task in `agent/TASKS.md` in priority order (respect all blocking Verification Gates and frozen `src/types/**` boundaries).
2. Mark it `[~]` in `agent/TASKS.md` and in your local file, implement it cleanly (escalating from Standard `Sonnet`/`Neon` to Heavyweight `Opus`/`Carbon` at `High` effort after 2 failed verify attempts), and run its exact `Verify Gate` command until green (max 3 attempts).
3. Immediately checkpoint before touching the next task:
   - Commit code/tests (`feat(<TASK-ID>): <short summary>`) and capture `git rev-parse --short HEAD`.
   - Update `CHANGELOG.md` per `AGENTS.md` rules 8 and 10 (repeat the notes in the PR's **Changelog** section).
   - Delete the finished row from `agent/TASKS.md`.
   - Prepend a concise entry to `agent/HANDOFF.md` (retain only the latest 5 entries). Add the same entry to your local file, keeping every entry there, and refresh its `## Tasks`.
   - Commit tracker updates (or include cleanly) and `git push -u origin HEAD`.
4. Loop immediately to step 1 without waiting for user input.

### Hard Stop Conditions
Stop and report clearly ONLY if:
- A task requires modifying frozen contracts (`src/types/**`),
- A `Verify Gate` fails after 3 fix attempts, or
- No eligible rows are left in `agent/TASKS.md`.
```

### Prompt C — Unsupervised Issue Solver (GitHub Issues + Local Tracker)
*Run on Claude Code (`--model sonnet`, `Medium` effort) or Antigravity (`Orchestrator`, `Medium` effort).*

```markdown
You are the **Remediation Lead** running in **Unsupervised Auto-Queue Mode** per `AGENTS.md` (default effort: `Medium`) to triage, fix, verify, and close open issues across **GitHub Issues** (`gh` CLI) and `docs/audits/ISSUE_TRACKER.md`.

### Step 0: Context, Governance & Source Discovery
1. Read `AGENTS.md`, `CLAUDE.md` (if in Claude), `agent/HANDOFF.md` (top entry), and `docs/DECISIONS_AND_RISKS.md` if relevant.
   - **Local handoff files (`AGENTS.md` §8):** Claude writes `Claudehandoff.md` and reads `Geminihandoff.md`; Gemini writes `Geminihandoff.md` and reads `Claudehandoff.md`. Both are in the root of the main checkout (the parent of the folder printed by `git rev-parse --path-format=absolute --git-common-dir`). Read the other agent's `## Tasks` and newest handoff entries before each task and again before merging. Do not take a task or issue it marks `[~]`, and tell the user if its work touches your files. Write only your own file: update it when you mark work `[~]` and at every checkpoint. If the files do not exist (cloud session, CI, fresh clone), say so, carry on and do not create them.
2. Inspect `package.json` for exact verification commands (`typecheck`, `lint`, `test`, `build`, `test:e2e`).
3. Discover active issues:
   - GitHub Issues: `gh issue list --state open --limit 100 --json number,title,body,labels,milestone,assignees`
   - Local Tracker: `docs/audits/ISSUE_TRACKER.md`. Link matching issues so both stay synced.

### 1. Branch & Interrupted-Work Recovery
1. Work in your own worktree, never in the main checkout (`AGENTS.md` §8). Run `git worktree list` and reuse yours if it holds unfinished work. Otherwise run `git fetch origin`, `git worktree add -b fix/<topic> .worktrees/<agent>-<topic> origin/main` and `npm ci`. A cloud session already has its own copy: if it is on `main`, create a `fix/<topic>` branch. If the branch tracks a remote branch, run `git pull --no-rebase`.
2. Resume only your own interrupted work: what your local file marks `[~]` (where there is no file, what is on your own branch). Leave the other agent's work alone unless the user says it has stopped and asks you to take over. Your own work includes `in-progress` issues, tracker items and uncommitted changes in your worktree; finish and checkpoint it first.

### 2. Triage, Prioritization & Atomic Clustering
1. **Exclusions:** Skip issues labeled `blocked`, `needs-signoff`, `wontfix`, `question`, `v2.0`, or `backlog`. Respect frozen `src/types/**` boundaries.
2. **Prioritize & Cluster:** Order strictly `P0`/critical → `P1`/high → `P2`/medium → `P3`/low. Group tightly coupled issues touching the same subsystem into small atomic clusters (1–5 issues).

### 3. Dynamic Model Routing (Sequential Subagents)
Lead stays on Standard (`Sonnet` / `Neon`, `Medium` effort) for triage, verification, and Git/tracker updates. Delegate edits one sequential subagent at a time:
- **Heavyweight (`Opus` / `Carbon`, `Medium` default, `High` for solvers/escalations):** Complex math/physics, numerical solvers, concurrency/race conditions, frame-budget perf, subtle multi-file bugs, test hardening. Auto-escalate any Standard cluster here after 2 failed verify attempts.
- **Standard (`Sonnet` / `Neon`, `Medium`):** Standard UI/state/charts/3D/API/CI fixes and standard unit tests.
- **Lightweight (`Haiku` / `Helium`, `Medium` or `Low`):** Pure docs, README, broken links, stale SHAs, handoff cleanup, trivial metadata.

### 4. Mandatory Per-Cluster Checkpoint Loop
For each cluster in order:
1. **Mark In Progress (Dual Sync):** Add `in-progress` label on GitHub (`gh label create "in-progress" --color "fbca04" --force` if needed; `gh issue edit <num> --add-label "in-progress"`), mark `[~]` in `docs/audits/ISSUE_TRACKER.md`, and add the issue number to `## Tasks` in your local file.
2. **Implement via Routed Subagent:** Enforce the **Anti-Gaming Rule** and `[CALIBRATED ESTIMATE]` tagging.
3. **Verify (Lead Runs Directly):** Run full verification suite (`typecheck`, `lint`, `test`, `build`, E2E). Max 3 attempts (escalating to `Opus`/`Carbon` at `High` effort by attempt 3).
4. **Commit, Sync & Push:**
   - Commit code/tests (`fix(<scope>): resolve #<num> — <short summary>`) and capture `git rev-parse --short HEAD`.
   - GitHub Issues: `gh issue edit <num> --remove-label "in-progress"` and `gh issue close <num>` (no comment: report in the chat only)
   - Local Tracker & Handoff: Mark `[x]` with `Resolved in \`<sha>\``, add notes to `CHANGELOG.md` per `AGENTS.md` rules 8 and 10, prepend concise `agent/HANDOFF.md` entry (max 5 kept), add the same entry to your local file (keep every entry), commit tracker updates, and `git push -u origin HEAD`.
5. **Continue Automatically** until all eligible issues are closed or quota is exhausted.

### 5. Failure & Hard-Stop Guardrails
- **Sign-Off Block:** Revert edits for that issue, swap `in-progress` for `blocked`, record why in the chat + `agent/HANDOFF.md`, and continue with unblocked clusters.
- **3-Strike Rollback:** Undo only the edits you made for this cluster (`git restore -- <files you changed>`, and delete new files you created). Never run `git checkout -- .`, `git restore .` or `git clean`. If a file already had uncommitted changes before you started, leave it and ask the user. Then clear `in-progress` / reset `[~]` → `[ ]`, record the failure trace in the chat + `agent/HANDOFF.md`, skip if non-blocking, and continue.
- **Hard Stop ONLY If:** A critical `P0` blocker fails after 3 attempts and blocks remaining work, or all eligible issues are closed.
```

### Prompt D — Adversarial 6-Domain Audit (3-Subagent Read-Only Split)
*Run in a fresh Heavyweight (`Opus` / `Carbon`, `High` effort) session. Attach screenshots, console logs, and frame-time notes if available.*

```markdown
Act as a Principal Systems Engineer and Technical Auditor. Conduct a **comprehensive, adversarial, read-only audit** of this repository against its specifications.

**Local handoff files (`AGENTS.md` §8):** read the other agent's file (`Claudehandoff.md` or `Geminihandoff.md`) in the root of the main checkout (the parent of the folder printed by `git rev-parse --path-format=absolute --git-common-dir`) so that work it marks `[~]` is reported as in progress, not as a defect. The audit writes nothing. If the file does not exist, say so and carry on.

**Hard Constraints:**
- **Read-Only:** Do **NOT** edit source files, tests, docs, or Git history.
- **No Rubber-Stamping:** Assume subtle bugs, spec drift, performance shortcuts, or weakened test assertions exist until verified.
- **Evidence Required:** Cite exact `file:line` paths, symbol names, or command outputs. Distinguish **verified in runtime/screenshots** vs. **inferred from static code**.

### Execution Strategy: 3 Parallel Read-Only Subagents
1. **Lead (`Opus` / `Carbon`, `High` effort):** Run baseline commands (`git status -sb`, `git log --oneline -n 20`, `npm run typecheck`, `npm test`, `npm run build`), inspect attached screenshots/runtime notes, then spawn 3 read-only subagents in parallel:
   - **Subagent 1 (Heavyweight: `Opus` / `Carbon`, `High` effort):** Audit **Core Logic / Domain Engine & Test Integrity** (verify physics/kinematics math against specs; check every test for weakened tolerances, mocks, or tautologies).
   - **Subagent 2 (Standard: `Sonnet` / `Neon`, `Medium` effort):** Audit **Architecture, Runtime Performance, UI & Data Visualizations** (type safety, frozen contracts, hot-loop allocations, zero-re-render discipline, interactive controls, layout responsiveness, chart accuracy).
   - **Subagent 3 (Standard: `Sonnet` / `Neon`, `Medium` effort):** Audit **Visual/3D Assets & Repo/Doc Hygiene** (rendered geometry/rigging/disposal, file tree vs. blueprint, doc/SHA sync, `package.json`/CI/security hygiene).
2. **Bounded Returns:** Require subagents to return only structured findings (`Severity | Domain | File:Line | Expected vs. Actual | Concrete Fix`).
3. **Lead Synthesis:** Cross-check seam issues across domains, verify against screenshots, and compile the final report:
   1. **Executive Scorecard** (`Domain | Status [PASS/NEEDS FIXES/FAIL] | Confidence | Headline`)
   2. **Spec Drift & Test Integrity Verdict**
   3. **Prioritized Findings (`P0`–`P3`)**
   4. **Visual / UX Critique**
   5. **Actionable Remediation Plan** (ready to paste into `docs/audits/ISSUE_TRACKER.md` or GitHub Issues)
```

### Prompt E — Assigned Batch Dispatch (Stop-and-Wait Mode)
```markdown
Read `AGENTS.md`, `agent/TASKS.md`, and the top entry of `agent/HANDOFF.md` first (do not re-read full spec sections outside your assigned scope).

**Local handoff files (`AGENTS.md` §8):** Claude writes `Claudehandoff.md` and reads `Geminihandoff.md`; Gemini writes `Geminihandoff.md` and reads `Claudehandoff.md`. Both are in the root of the main checkout (the parent of the folder printed by `git rev-parse --path-format=absolute --git-common-dir`). Read the other agent's `## Tasks` and newest handoff entries before each task and again before merging. Do not take a task or issue it marks `[~]`, and tell the user if its work touches your files. Write only your own file: update it when you mark work `[~]` and at every checkpoint. If the files do not exist (cloud session, CI, fresh clone), say so, carry on and do not create them.

**Your Assigned Batch:** `<Task IDs, e.g., M7-01>`
**Branch:** `<branch name>` (work in `.worktrees/<agent>-<topic>`: `git worktree add -b <branch name> .worktrees/<agent>-<topic> origin/main`, then `npm ci`. A cloud session uses its own copy.)
**Allowed File Scope:** `<directory fence>, agent/TASKS.md, agent/HANDOFF.md`
**Effort Level:** `Medium` *(default unless overridden here)*

Execute ONLY the assigned Task IDs in order:
1. Mark their rows `[~]` in `agent/TASKS.md` and your local file while working and delete each row once it is done (`AGENTS.md` §5).
2. Implement cleanly against `docs/plan/` and `src/types/**`.
3. Run each task's exact verification command until green.
4. Complete the full Checkpoint & Handoff Contract in `AGENTS.md` (commit, update `agent/TASKS.md` and `CHANGELOG.md`, prepend `agent/HANDOFF.md`, add the same entry to your local file, push).
5. **STOP immediately after completing the last assigned Task ID and wait for my further instructions.**
```
