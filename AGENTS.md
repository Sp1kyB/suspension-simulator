# Agent Operating Rules — MTB Suspension Simulator

Single source of truth for **Antigravity (Gemini)** and **Claude Code**. Loaded automatically by Antigravity from repo root and imported by Claude via `@AGENTS.md` in [`CLAUDE.md`](./CLAUDE.md).

---

## 1. Source of Truth Hierarchy

Read in this exact precedence order (read only spec sections relevant to your active task or cluster):
1. `docs/plan/Plan.md` — Product requirements, confirmed constraints, and risk gates.
2. `docs/plan/implementation_plan.md` (and milestone specs in `docs/plan/`) — Technical blueprint, equations, OEM specs, and architecture.
3. `agent/TASKS.md` — Live milestone task board (progress, verify gates, and commit SHAs).
4. `docs/audits/ISSUE_TRACKER.md` + GitHub Issues (`gh issue list`) — Active bug/audit backlog (dual-synced).
5. `agent/HANDOFF.md` — Rolling cross-agent baton state and gotchas (top entry first; max 5 entries kept).

---

## 2. Non-Negotiable Engineering Guardrails

1. **Frozen Contract Protection:** Shared TypeScript contracts (`src/types/suspension.ts`, `src/types/telemetry.ts`, `src/types/terrain.ts`, `src/types/contracts.ts`) are locked. Never modify `src/types/**` without explicit user sign-off or an approved Change Request (CR).
2. **Directory Fence & Batch Scope:** Stay strictly inside your assigned track/task scope plus tracker/handoff files (`agent/TASKS.md`, `docs/audits/ISSUE_TRACKER.md`, `agent/HANDOFF.md`).
3. **Spec Honesty & Calibration Tagging:** Never invent OEM specs or magic numbers. Tag any empirical or calibrated constant with `[CALIBRATED ESTIMATE]` and log its rationale in `docs/DECISIONS_AND_RISKS.md`.
4. **Anti-Gaming Rule:** Never weaken test tolerances, skip failing assertions, or hardcode mock outputs to force a green gate. Every bug fix must add or tighten a regression test covering the exact failure mode.
5. **Zero-Re-Render Rule:** Playback loops (`requestAnimationFrame`, R3F `useFrame`, physics stepping) must never trigger React state commits or Zustand `setState` calls.
6. **Top-Down Change Control:** Never apply ad-hoc scope tweaks directly in code. Propagate mid-build changes top-down: `docs/plan/Plan.md` → `docs/plan/implementation_plan.md` → `agent/TASKS.md` / `docs/audits/ISSUE_TRACKER.md` → `agent/HANDOFF.md` → code.
7. **Baked-In Verification Gates:** Every task/cluster must pass its exact `Verify Gate` (`typecheck`, targeted/full `test`, `lint`, `build`) before committing. Major milestone risk gates block downstream workstreams until `[x]`.

---

## 3. Cross-Tool Model Tiers & Effort Levels

Use equivalent model tiers across **Claude** and **Antigravity (Gemini)**. **Default effort level is `Medium` unless explicitly specified otherwise.**

| Tier | Claude Model | Antigravity (Gemini) Model | Default Effort | Typical Scope |
| :--- | :--- | :--- | :--- | :--- |
| **Heavyweight** | `Opus` | `Carbon` | `Medium` (`High` for complex physics/solvers, adversarial audits, or 3rd-attempt escalations) | Complex math/physics, numerical solvers, 4-bar/6-bar kinematics, concurrency/race conditions, frame-budget perf, subtle multi-file bugs, test hardening |
| **Standard (Lead)** | `Sonnet` | `Neon` *(or `Orchestrator` for fresh-quota Auto-Queue)* | `Medium` | Lead orchestration, UI/React/store logic, charts/canvas, isolated 3D rigs, Worker/API/CI wiring, standard unit/integration tests |
| **Lightweight** | `Haiku` | `Helium` | `Medium` (`Low` for trivial doc/metadata edits) | Pure documentation, README updates, broken links, stale SHAs, `HANDOFF.md` cleanup, trivial `package.json` metadata |

- **2-Strike Escalation:** If a Standard (`Sonnet` / `Neon`) attempt fails verification twice, escalate the 3rd attempt to Heavyweight (`Opus` / `Carbon`) at `High` effort before triggering a Hard Stop.

---

## 4. Execution Modes

- **Assigned Batch Mode (Default when Task/Issue IDs are specified):** Execute *only* the exact IDs assigned in the user's prompt. Complete the checkpoint contract below, output a concise 5-line status summary, and **STOP immediately and wait for user instructions**.
- **Auto-Queue Mode (When explicitly invoked):** Continuously pull the next unblocked `[ ]` task in `agent/TASKS.md` or prioritized issue cluster in GitHub Issues / `docs/audits/ISSUE_TRACKER.md` until quota is exhausted, a Hard Stop condition is hit, or all eligible work is `[x]`.

---

## 5. Mandatory Checkpoint-Per-Task & Handoff Contract

Never batch multiple tasks into one uncommitted session. Checkpoint **after every single task or atomic issue cluster** so quota cutoffs lose zero work:

1. **Mark In Progress:** Mark `[~]` in `agent/TASKS.md` / `docs/audits/ISSUE_TRACKER.md` (and add the `in-progress` label on GitHub Issues when applicable).
2. **Implement & Verify:** Implement cleanly and run the exact `Verify Gate` command until green (max **3 fix attempts**, escalating to `Opus` / `Carbon` by attempt 3).
3. **Commit Code/Tests:** Commit cleanly on the active branch using conventional commits (e.g., `feat(M7-01): ...` or `fix(<scope>): resolve #<num>`), then capture the short SHA (`git rev-parse --short HEAD`).
4. **Update Trackers & Handoff:**
   - Mark completed items `[x]` with the short commit SHA in `agent/TASKS.md` and/or `docs/audits/ISSUE_TRACKER.md` (and remove `in-progress` / close GitHub Issues with the SHA comment).
   - Prepend a concise entry to `agent/HANDOFF.md` (max 10 lines: agent/model/effort, branch, completed IDs, key files, test results, gotchas, next unblocked IDs; **retain only the latest 5 entries**).
   - Commit tracker/handoff updates (or include cleanly with the task commit) and push (`git push -u origin HEAD`).
5. **Stop or Loop:**
   - In **Assigned Batch Mode**: **STOP** and wait for user instructions with a 5-line summary.
   - In **Auto-Queue Mode**: loop immediately to the next unblocked item without pausing.

---

## 6. Hard Stop Conditions

Pause and ask the user **only** if:
- A task requires modifying frozen contracts (`src/types/**`) or an unresolved product/branding decision.
- A `Verify Gate` or critical `P0` blocker still fails after **3 fix attempts** (including `Opus` / `Carbon` escalation).
- All eligible tasks or issues are `[x]`.

---

## 7. Playbooks & Native Workflows

Full prompt templates, tool-specific tips, and Git clash recovery live in [`agent/WORKFLOW.md`](./agent/WORKFLOW.md). Reusable on-demand procedures are also installed natively as:
- **Antigravity Skills:** `.agents/skills/` (`auto-queue`, `issue-solver`, `change-request`, `adversarial-audit`)
- **Claude Code Commands & Subagents:** `.claude/commands/` and `.claude/agents/` (`opus-fixer`, `sonnet-fixer`, `haiku-fixer`)
