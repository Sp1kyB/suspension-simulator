# Interactive MTB Suspension Simulator

A browser-based, physically grounded mountain bike suspension simulator built with **React 19**, **Three.js (`@react-three/fiber`)**, and **Canvas 2D (`uPlot`)**.

> **Current Status:** **Stake 1 — Planning & Architecture Sign-Off** (No production code scaffolded yet; ready for Phase 0/1 kickoff upon PR approval).

---

## Core Scope

### Supported Suspension Platforms (3 Models / 4 Configurations)
1. **Fox 38 Performance Elite (`170 mm` Air Fork)** — includes an in-view **Damper Variant toggle** to switch and A/B compare **GRIP2 (2021–2024, 16-click LSC)** vs. **GRIP X2 (2025+, 18-click LSC)** on the same NA2 EVOL air spring.
2. **Fox Float X2 (`230×65 mm` Metric Air Rear Shock, MY2021–2025)** — high-volume EVOL positive/negative air chambers, volume spacers (`0–4`), independent HSC, LSC, HSR, and LSR.
3. **RockShox Super Deluxe Coil Ultimate RC2T (`230×65 mm` Metric Coil Rear Shock, MY2023+)** — linear metric steel coil (`300–650 lbs/in` in `50 lb` OEM steps), preload (`2.0–5.0` turns), true-to-life RC2T controls (`5-pos` HSC/LSC, `20-click` LSR, hidden/fixed internal HSR shim, and `5-pos` external **Hydraulic Bottom Out** active in the final `20%` of stroke).

### Physics & Simulation Capabilities
- **Hybrid Execution Engine:**
  - **Trail Run Mode (Pre-Computed Deterministic):** `1,000 Hz` base RK4 with `4,000 Hz` adaptive stiff substepping in a dedicated Web Worker, transferring zero-copy Struct-of-Arrays (`Float32Array`) slabs for instant scrubbing, exact A/B ghost overlays, and full-run KPIs.
  - **Live Dyno / Drop Test Mode (Real-Time Interactive):** Live fixed-timestep stepping (`dt_wall <= 50 ms` tab-switch guard) with a **Drop Height trigger (`0.5–2.0 m`)**, **1:1 Dyno Shaker (`0.5–15 Hz`)**, and hot-patched tuning dials.
- **2-DOF MVP → 4-DOF Ready:** Starts with a single-end 2-DOF quarter-bike model (sprung mass + unsprung mass + non-adhesive unilateral tyre contact + external G-load channel) behind frozen 1D shaft and kinematics ports so a coupled 4-DOF half-bike (heave + pitch) plugs in without rewriting force models or 3D rigs.
- **Procedural 3D & Zero-Commit 60 fps Telemetry:** Procedural Three.js rigs (Isolated Component + articulated Full Bike with exact closed-loop 4-bar Horst-link kinematics) synchronized in lockstep with three fixed-axis Canvas 2D charts (*Travel vs. Time*, *Spring Force vs. Stroke*, *Damper Force vs. Velocity*) at **0 React commits during steady playback**.

---

## Documentation Map

| Document | Purpose |
| :--- | :--- |
| [Plan.md](./Plan.md) | Product requirements, confirmed UX/tech constraints, OEM research checklist, and required verification gates. |
| [implementation_plan.md](./implementation_plan.md) | Full 5-section engineering blueprint: dependency matrix, complete mathematical specification, 4-bar kinematics, system architecture, ASCII wireframe, and phased roadmap with `[Carbon]` / `[Neon]` / `[Helium]` delegation tags. |
| [docs/DECISIONS_AND_RISKS.md](./docs/DECISIONS_AND_RISKS.md) | Consolidated Architectural Decision Record (ADR) log (including rejected alternatives), Risk Register & Pass/Fail Verification Gates, `[CALIBRATED ESTIMATE]` ledger, and Antigravity multi-agent governance. |
| [AGENTS.md](./AGENTS.md) / [CLAUDE.md](./CLAUDE.md) | Provider-neutral agent operating rules and 5-step Stop-and-Wait Handoff Contract (`CLAUDE.md` imports `@AGENTS.md`). |
| [TASKS.md](./TASKS.md) | Live atomic task board (`M1-01` → `M5-03`) with file fences, verify gates, and model recommendations. |
| [HANDOFF.md](./HANDOFF.md) | Rolling 5-entry cross-agent baton log between Claude and Antigravity sessions. |
| [docs/WORKFLOW.md](./docs/WORKFLOW.md) | Operator playbook for Relay vs. Parallel `git worktree` execution, Track A/B/C directory fences, and Universal Dispatch Batch Prompt. |

---

## Next Milestone
Once **Stake 1** is reviewed and merged:
- **Phase 0:** Scaffold Vite 6 + React 19 + TypeScript 5.7 + Vitest 3 workspace and freeze `src/types/contracts.ts`.
- **Phase 1:** Implement headless physics engine + 4-bar Horst-link solver and pass **Verification Gate 1** (extreme stability, `< 1%` RK4 convergence, `< 1e-6 mm` linkage closure, and golden physics feel tests) before fanning out parallel Phase 2 sub-agents.
