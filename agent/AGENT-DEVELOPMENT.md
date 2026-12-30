# Agent-Assisted Development Guide

> **Scope:** How multi-agent programming works in this repository—source-of-truth hierarchy, hard execution rules, Stop-and-Wait handoff contract, model routing, parallel `git worktree` execution, and verification gates.
> **Companion Files:** [AGENTS.md](./AGENTS.md) · [WORKFLOW.md](./WORKFLOW.md) · [TASKS.md](./TASKS.md) · [HANDOFF.md](./HANDOFF.md) · [DECISIONS_AND_RISKS.md](../docs/DECISIONS_AND_RISKS.md)

---

## 1. Source-of-Truth Hierarchy

Every fresh agent session (Claude or Antigravity) reads in strict precedence order without re-reading unrelated spec sections:

1. `docs/plan/Plan.md` — Product requirements, confirmed constraints, and risk gates.
2. `docs/plan/implementation_plan.md` — Technical blueprint, equations, OEM specs, and architecture.
3. `agent/TASKS.md` — Live atomic task board (progress, verify commands, and commit hashes).
4. `agent/HANDOFF.md` — Rolling 5-entry cross-agent baton state and gotchas (top entry first).

Operating rules live in [AGENTS.md](./AGENTS.md) (imported via root pointers in `AGENTS.md` and `CLAUDE.md`).

---

## 2. Hard Execution Rules

1. **Freeze Interface Contracts First:** Shared TypeScript contracts (`src/types/suspension.ts`, `src/types/telemetry.ts`, `src/types/terrain.ts`, `src/types/contracts.ts`) are locked after `M1-02`. If a task requires changing `src/types/**`, **stop and ask the user first**.
2. **Strict Batch Scope:** Execute **only** the exact Task ID(s) assigned in the prompt. Never proactively start the next task in `TASKS.md`.
3. **Directory Fences:** Modify only files inside the assigned track scope plus `agent/TASKS.md` and `agent/HANDOFF.md`.
4. **No Spec Guessing:** Never invent OEM specs. Flag any empirical constant as `[CALIBRATED ESTIMATE]` and log it in [DECISIONS_AND_RISKS.md](../docs/DECISIONS_AND_RISKS.md).
5. **Zero-Re-Render Rule:** Playback loops (`requestAnimationFrame` / R3F `useFrame` / physics stepping) must never trigger React state commits or Zustand `setState` calls.
6. **Top-Down Change Requests:** Never apply ad-hoc scope tweaks directly in code; propagate changes through `Plan.md` → `implementation_plan.md` → `TASKS.md` → `HANDOFF.md` first (see [WORKFLOW.md](./WORKFLOW.md)).

---

## 3. Mandatory 5-Step Stop-and-Wait Handoff Contract

An agent batch is **not complete** until all five steps are finished:

1. **Verify:** Run the exact verification command listed in `TASKS.md` for each assigned task and confirm it passes.
2. **Update Board:** Mark completed tasks `[x]` in `agent/TASKS.md`, log the commit hash, and note any newly discovered subtasks.
3. **Prepend Baton:** Prepend a concise entry (max 10 lines: agent/model, branch, completed IDs, key files, test results, gotchas, next unblocked IDs) to `agent/HANDOFF.md`, keeping only the latest 5 entries.
4. **Commit Cleanly:** Commit on the active branch using conventional commits (e.g., `feat(M4-01): ...`).
5. **Stop & Wait:** Output only a concise 5-line status summary and wait for the next user instruction.

---

## 4. Model Routing & Track Fences

| Track | Directory Fence | Recommended Models |
| :--- | :--- | :--- |
| **Track A — Physics & Math** | `src/physics/**`, `src/data/**`, `tests/physics/**` | Carbon / Opus (complex math, solvers, Gate 1); Helium / Sonnet (OEM table transcription) |
| **Track B — Procedural 3D & Kinematics** | `src/scene/**`, `tests/kinematics/**` | Carbon / Opus (Full-Bike 4-bar sync); Neon / Sonnet (isolated component rigs) |
| **Track C — Worker, Charts & UI** | `src/worker/**`, `src/telemetry/**`, `src/store/**`, `src/charts/**`, `src/ui/**` | Neon / Sonnet (Worker, PlaybackController, uPlot overlays); Helium / Sonnet (dashboard UI) |

### Execution Modes (see [WORKFLOW.md](./WORKFLOW.md))
- **Relay Mode (Default):** Dispatch 1–3 atomic tasks sequentially across Claude and Antigravity, handing off strictly via `TASKS.md`, `HANDOFF.md`, and `git log`.
- **Parallel Mode (`git worktree`):** Run independent tracks simultaneously on separate branches (`../mtb-sim-physics`, `../mtb-sim-scene`, `../mtb-sim-ui`) once `src/types/**` is frozen and Gate 1 has passed.

---

## 5. Testing & Verification Gates

| Gate | Target Risk | Command | Pass Criteria | Status |
| :--- | :--- | :--- | :--- | :--- |
| **Gate 1 — Stability & Convergence** | Stiff RK4 blowup on drops/HBO/contact | `npx vitest run tests/physics tests/kinematics` | `0` `NaN`/`Infinity` across 4 models × `0%`/`100%` dial extremes × `2.0 m` drop (`54–115 kg`); bounded stroke `[-5 mm, S_max + 2 mm]`; monotonic post-impact decay; `< 1.0%` error vs. `4,000 Hz` ref | Automated tests pass (`128` at `v1.1.0`; first `37/37` in `M2-07` `43503a6`) |
| **Gate 2 — Zero-Commit 60 fps** | React/DOM frame drops, GC & tab-switch spikes | `npx vitest run tests/zeroCommitPlayback.test.tsx` | React `<Profiler>` records `0` commits over `300` steady playback frames; `< 4.0 ms` avg JS frame time; `5–10 s` tab-switch causes zero blowup | Automated test passes (`M5-02` `5ef5781`); DevTools profile, real-GPU `60 fps` and GC pauses not verified |
| **Gate 3a — Golden Physics Feel** | Uncalibrated or unconvincing tuning feel | `npx vitest run tests/physics/goldenPhysicsFeel.test.ts` | `+3` tokens matched sag (`> 35%` end-stroke force gain); closed LSR packing (`> +5%`) & open LSR pogo; HSC/LSC separation (`> 2.5×`); RC2T HBO drop protection without altering `< 75%` stroke | Automated tests pass (first in `M2-07` `43503a6`) |
| **Gate 3b — 4-Bar Linkage Closure** | Detached shock eyelets / clipping | `npx vitest run tests/kinematics/kinematicsClosure.test.ts` | `1,000`-point `0–100%` travel sweep asserts pin-to-pin drift `< 1e-6 mm` (actual: `2.3e-13 mm`), `230.000 → 165.000 mm` E2E & strictly decreasing `LR` | Automated tests pass (first in `M2-02` `1ae70c1`) |

No gate has a formal sign-off yet; see [Verification Status](../README.md#verification-status).

> **Milestone 3 coverage:** `M3-01`–`M3-04` first shipped with type and build checks only. The worker client, live session, streaming, charts and UI now have their own suites (`tests/workerClient.test.ts`, `tests/liveSessionLifecycle.test.tsx`, `tests/liveStreaming.test.tsx`, `tests/chartPlatformSwitch.test.tsx`, `tests/uiAudit.test.tsx`), plus the browser smoke tests in `e2e/`.

---

## 6. Live Control Files

- [TASKS.md](./TASKS.md) — Atomic task board (`M1-01`–`M5-03`, all done). Later work is in [GitHub Issues](https://github.com/Sp1kyB/suspension-simulator/issues).
- [HANDOFF.md](./HANDOFF.md) — Latest 5-entry cross-agent baton log.
- [AGENTS.md](./AGENTS.md) — Authoritative short-form rules loaded into agent context.
- [WORKFLOW.md](./WORKFLOW.md) — Copy-paste dispatch and change-request prompt templates.
