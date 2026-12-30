# Agent Handoff Log
<!-- Keep ONLY the latest 5 entries (max 10 lines each); older history lives in git log -->

## [2026-12-30] Agent: Antigravity (Gemini Helium) | Branch: `feat/m2-01-oem-constants`
- **Completed:** `M2-01` (`8ef41e9`) — Encoded verified OEM tables, SI conversion constants, dual `29er`/`mullet` chassis profiles, rider-weight interpolators, and exact 4-bar Horst-link coordinates with runtime-derived invariant link lengths.
- **Key Files:** `src/physics/constants/oemSpecs.ts`, `src/physics/constants/frameGeometry.ts`.
- **Verification:** `npx tsc --noEmit` passed with 0 errors.
- **Gotchas / Locked Decisions:** `src/types/**` untouched. `oemSpecs.ts` re-exports frozen `src/data/models.ts` tables so physics modules import solely from `src/physics/constants/**`. `frameGeometry.ts` derives `lCs_mm`, `lSs_mm`, `lRfRss_mm`, `lRfSu_mm`, `lShock0_mm`, `axU_mm`, `axN_mm` via `Math.hypot` and dot products at init for machine-precision closure.
- **Unblocked Next:** `M2-02` (closed-form 4-bar Horst-link solver, 512-node Hermite LUT, kinematics adapter & Gate 3b closure test).

## [2026-12-30] Agent: Antigravity (Gemini) | Branch: `main`
- **Completed:** Change Request — Added dual `[29er | Mullet]` wheel-setup selector (`WheelSetupId = '29er' | 'mullet'`) & Change Request governance protocol.
- **Key Files:** `Plan.md`, `implementation_plan.md`, `docs/DECISIONS_AND_RISKS.md`, `src/types/suspension.ts`, `src/data/models.ts`, `TASKS.md`, `AGENTS.md`, `docs/WORKFLOW.md`.
- **Verification:** OEM lookup verified (Santa Cruz Nomad V6 Size L High MX: `63.8°` HTA, `443 mm` CS, `27 mm` BB drop, `1269 mm` WB); `npx tsc --noEmit` green.
- **Gotchas / Locked Decisions:** `src/types/suspension.ts` received authorized additive `WheelSetupId` + `wheelSetup` (default `'29er'`), automatically re-exported by `contracts.ts`. Mullet offsets (`0.353 m` rear radius, `(-435, +9) mm` `P_axle0`, `5.20 kg` `m_u,r`, `0.063 m` `L_patch,r`) tagged `[CALIBRATED ESTIMATE]`.
- **Unblocked Next:** `M2-01` (OEM physics constants & dual `29er`/`mullet` frame geometry in `src/physics/constants/**`).

## [2026-12-30] Agent: Antigravity (Gemini) | Branch: `feat/m1-foundation`
- **Completed:** `M1-01` (`67beb77`) & `M1-02` (`0b36965`) — Vite 6 + React 19 + R3F v9 + uPlot + Zustand v5 + Vitest 3 scaffold and frozen shared TypeScript contracts + OEM model configs.
- **Key Files:** `package.json`, `tsconfig.json`, `vite.config.ts`, `index.html`, `src/main.tsx`, `src/App.tsx`, `src/types/{suspension,terrain,telemetry,contracts}.ts`, `src/data/models.ts`.
- **Verification:** `npm install` (0 ERESOLVE warnings), `npx tsc --noEmit`, `npm run build`, and `npm test` (`vitest run --passWithNoTests`) all green.
- **Gotchas / Locked Decisions:** `src/types/**` is now FROZEN—do not alter without user approval; `src/types/contracts.ts` re-exports all domain types plus 2-DOF/4-DOF ports and Worker RPC unions; `npm test` uses `--passWithNoTests` until Milestone 2 adds `tests/**`.
- **Unblocked Next:** `M2-01` (OEM physics constants & 29er frame geometry in `src/physics/constants/**`).

## [2026-12-30] Agent: Antigravity (Gemini) | Branch: `docs/stake-1-architecture-and-plan`
- **Completed:** Stake 1 — Reconciled specification, engineering blueprint, ADRs/risk register, and Claude + Antigravity multi-agent governance.
- **Key Files:** `Plan.md`, `implementation_plan.md`, `docs/DECISIONS_AND_RISKS.md`, `AGENTS.md`, `CLAUDE.md`, `docs/WORKFLOW.md`, `TASKS.md`, `HANDOFF.md`, `README.md`.
- **Verification:** Planning sign-off PR #1 open on `Sp1kyB/suspension-simulator` (no production code scaffolded yet).
- **Gotchas / Locked Decisions:** `1:1` vs `In-Frame` rig decoupled from 3D view (ADR-02); RS Super Deluxe RC2T uses `50 lb/in` coils, `5-pos` HSC/LSC/HBO, `20-click` LSR, hidden HSR; do NOT install `@types/uplot` (`uplot` bundles types).
- **Unblocked Next:** `M1-01` (Vite 6 + React 19 + R3F v9 + Vitest 3 scaffold) → `M1-02` (freeze `src/types/**` contracts) once PR #1 merges.
