# Agent Operating Rules — MTB Suspension Simulator

## 1. Source of Truth Hierarchy
Read in this exact precedence order (do not re-read full spec sections outside your assigned scope):
1. `docs/plan/Plan.md` — Product requirements, confirmed constraints, and risk gates.
2. `docs/plan/implementation_plan.md` — Technical blueprint, equations, OEM specs, and architecture.
3. `agent/TASKS.md` — Live atomic task board (source of truth for progress and verify gates).
4. `agent/HANDOFF.md` — Latest cross-agent baton state and gotchas (top entry first).

## 2. Hard Execution Rules (Mandatory)
1. **Freeze Interface Contracts First (`M1-01` / `M1-02`):** Shared TypeScript contracts (`src/types/suspension.ts`, `src/types/telemetry.ts`, `src/types/terrain.ts`, `src/types/contracts.ts`) must be locked before parallelising work across tracks.
2. **Strict Batch Scope:** ONLY execute the exact Task ID(s) assigned in the user's prompt. Never proactively start the next task in `agent/TASKS.md`.
3. **Directory Fence:** Only modify files inside your assigned track/scope plus `agent/TASKS.md` and `agent/HANDOFF.md`. If a task requires changing `src/types/**`, **STOP and ask the user first**.
4. **No Spec Guessing:** Never invent OEM specs. Flag any empirical constant as `[CALIBRATED ESTIMATE]` and log it in `docs/DECISIONS_AND_RISKS.md`.
5. **Zero-Re-Render Rule:** Playback loops (`requestAnimationFrame` / R3F `useFrame` / physics stepping) must never trigger React state commits or Zustand `setState` calls.
- **Change Requests:** Never apply ad-hoc scope tweaks directly in code; propagate all mid-build changes top-down through `docs/plan/Plan.md` -> `docs/plan/implementation_plan.md` -> `agent/TASKS.md` -> `agent/HANDOFF.md` first (see `agent/WORKFLOW.md`).

## 3. Mandatory 5-Step Stop-and-Wait Handoff Contract
You are NOT done until all 5 steps are complete:
1. Run the exact verification command listed in `agent/TASKS.md` for each assigned task and confirm it passes.
2. Update `agent/TASKS.md` (mark completed tasks `[x]`, log commit hash, note any newly discovered subtasks).
3. Prepend a concise entry to `agent/HANDOFF.md` (max 10 lines: agent/model, branch, completed IDs, key files, test results, gotchas, next unblocked IDs; trim entries older than the latest 5).
4. Commit cleanly on the active branch using conventional commits (e.g., `feat(M1-02): ...`).
5. **STOP immediately and wait for user instructions**, outputting only a 5-line status summary.
