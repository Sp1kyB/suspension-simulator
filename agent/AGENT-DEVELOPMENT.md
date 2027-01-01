# Agent-Assisted Development Guide

> **Scope:** Human-readable overview of how multi-agent development is structured in this repository—control files, track fences, model/effort tiers, and verification gates.
> **Authoritative Rules:** [`AGENTS.md`](../AGENTS.md) · [`CLAUDE.md`](../CLAUDE.md) · [`WORKFLOW.md`](./WORKFLOW.md) · [`TASKS.md`](./TASKS.md) · [`HANDOFF.md`](./HANDOFF.md) · [`DECISIONS_AND_RISKS.md`](../docs/DECISIONS_AND_RISKS.md)

---

## 1. Governance Architecture (Single Source of Truth)

To keep **Antigravity (Gemini)** and **Claude Code** strictly in sync with zero rule duplication:

| File / Folder | Purpose | Loaded Automatically By |
| :--- | :--- | :--- |
| [`AGENTS.md`](../AGENTS.md) | Shared engineering guardrails, cross-tool model/effort tiers, execution modes, checkpoint contract, and hard stops. | Antigravity (auto-discovered at root); Claude (via `@AGENTS.md` in `CLAUDE.md`). |
| [`CLAUDE.md`](../CLAUDE.md) | Thin Claude Code entrypoint (`@AGENTS.md`) + sequential subagent routing & `gh` CLI notes. | Claude Code. |
| [`.agents/skills/`](../.agents/skills/) | On-demand Antigravity skills (`auto-queue`, `issue-solver`, `change-request`, `adversarial-audit`). | Antigravity (progressive disclosure). |
| [`.claude/commands/`](../.claude/commands/) & [`.claude/agents/`](../.claude/agents/) | Slash commands mirroring the skills + pinned `opus-fixer`, `sonnet-fixer`, `haiku-fixer` subagents. | Claude Code. |
| [`agent/WORKFLOW.md`](./WORKFLOW.md) | Full human operator playbook, copy-paste prompt templates, tool tips, and Git clash recovery. | Read on demand. |
| [`agent/TASKS.md`](./TASKS.md) | Actions list: remaining non-bug work. Rows are marked `[~]` while in progress and deleted when done. | Read on demand. |
| [`docs/audits/ISSUE_TRACKER.md`](../docs/audits/ISSUE_TRACKER.md) + GitHub Issues | Bug backlog (dual-synced). | Read on demand. |
| [`agent/HANDOFF.md`](./HANDOFF.md) | Rolling 5-entry cross-agent baton log (top entry first). | Read on demand. |
| `Claudehandoff.md` / `Geminihandoff.md` (main checkout, gitignored) | Each agent's live task copy and full handoff history, read by the other ([`AGENTS.md`](../AGENTS.md) §8). | Read before each task and before merging. |

All engineering guardrails (frozen `src/types/**`, Anti-Gaming Rule, `[CALIBRATED ESTIMATE]` tagging, Zero-Re-Render rule, top-down Change Requests, and Checkpoint-Per-Task) are defined once in [`AGENTS.md`](../AGENTS.md).

---

## 2. Track Fences & Cross-Tool Model Routing

**Default effort level is `Medium` unless specified otherwise.**

| Track | Directory Fence | Recommended Tier (Claude / Antigravity) | Effort |
| :--- | :--- | :--- | :--- |
| **Track A — Physics & Math** | `src/physics/**`, `src/data/**`, `tests/physics/**` | Heavyweight (`Opus` / `Carbon`) for solvers & gates; Lightweight (`Haiku` / `Helium`) for static OEM tables/docs | `Medium` (`High` for solver bugs & audits) |
| **Track B — Procedural 3D & Kinematics** | `src/scene/**`, `tests/kinematics/**` | Heavyweight (`Opus` / `Carbon`) for 4-bar/6-bar sync; Standard (`Sonnet` / `Neon`) for isolated & CAD rigs | `Medium` |
| **Track C — Worker, Charts & UI** | `src/worker/**`, `src/telemetry/**`, `src/store/**`, `src/charts/**`, `src/ui/**` | Standard (`Sonnet` / `Neon`) for Worker, `PlaybackController`, uPlot, and dashboard UI | `Medium` |

See [`WORKFLOW.md`](./WORKFLOW.md) for **Assigned Batch (Relay)**, **Auto-Queue**, **Issue Solver**, **Adversarial Audit**, and **Parallel (`git worktree`)** execution modes. Claude and Gemini each work in their own worktree under `.worktrees/`.

---

## 3. Verification Gates

| Gate | Target Risk | Command | Pass Criteria | Status |
| :--- | :--- | :--- | :--- | :--- |
| **Gate 1 — Stability & Convergence** | Stiff RK4 blowup on drops/HBO/contact | `npx vitest run tests/physics tests/kinematics` | `0` `NaN`/`Infinity` across 4 models × `0%`/`100%` dial extremes × `2.0 m` drop (`54–115 kg`); bounded stroke `[-5 mm, S_max + 2 mm]`; monotonic post-impact decay; `< 1.0%` error vs. `4,000 Hz` ref | Passing; signed off by the owner 2027-01-01 |
| **Gate 2 — Zero-Commit 60 fps** | React/DOM frame drops, GC & tab-switch spikes | `npx vitest run tests/zeroCommitPlayback.test.tsx` | React `<Profiler>` records `0` commits over `300` steady playback frames; `< 4.0 ms` avg JS frame time; `5–10 s` tab-switch causes zero blowup | Passing; signed off by the owner 2027-01-01 (GC pauses and a DevTools profile not recorded) |
| **Gate 3a — Golden Physics Feel** | Uncalibrated or unconvincing tuning feel | `npx vitest run tests/physics/goldenPhysicsFeel.test.ts` | `+3` tokens matched sag (`> 35%` end-stroke force gain); closed LSR packing & open LSR pogo; HSC/LSC separation (`> 2.5×`); RC2T HBO drop protection without altering `< 75%` stroke | Passing; signed off by the owner 2027-01-01 |
| **Gate 3b — 4-Bar Linkage Closure** | Detached shock eyelets / clipping | `npx vitest run tests/kinematics/kinematicsClosure.test.ts` | `1,000`-point `0–100%` travel sweep asserts pin-to-pin drift `< 1e-6 mm`, `230.000 → 165.000 mm` E2E & strictly decreasing `LR` | Passing; signed off by the owner 2027-01-01 |
| **Gate 4 — Full-Bike & Rider** | Coupled pitch/heave/rider & terrain accuracy | `npx vitest run tests/physics/fullBikeSolver.test.ts tests/physics/riderModel.test.ts tests/fullBikeWorker.test.ts tests/selectionOnlyChangesGraphs.test.tsx tests/terrainFloor.test.tsx tests/riderFigure.test.tsx` | Matches reference model within `0.02` pts across 5 courses; rider hands/feet within `1 mm`; solve time target `≤ 100 ms` | Automated tests pass; first-run solve time is still over target (follow-up dropped by the owner 2027-01-01) |
| **Gate 5 — Hybrid CAD & 6-Bar** | GLB rig integrity, fallback safety & 6-bar closure | `npm run typecheck && npx vitest run && npm run build` | Draco GLB rigs load with procedural `<Suspense>` fallbacks; dual `29er`/`mullet` flush on `Y = 0`; 6-bar closure `< 1e-6 mm` | CAD rigs built (`M7-01`); 6-bar (`M7-03`) open; `M7-02` dropped |

Gates 4 and 5 have no owner sign-off; see [Verification Status](../README.md#verification-status).
