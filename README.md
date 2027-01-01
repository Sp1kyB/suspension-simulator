# Interactive MTB Suspension Simulator

> **A browser-based, deterministic physics simulator for mountain bike suspension dynamics—built with React 19, Three.js (`@react-three/fiber`), Web Workers, and HTML5 Canvas 2D (`uPlot`).**

**Current Status:** `v2.1.5 — Coil Spring Fix; Experimental Models on Their Own Branch. Verification gates are not yet formally signed off; see [Verification Status](#verification-status).`

---

## Overview

Mountain bike suspension tuning is deeply non-linear and coupled: adding volume tokens ramps up end-stroke progression without ruining small-bump compliance; closing low-speed rebound (LSR) causes **packing down** across stutter bumps; opening rebound too far causes **pogoing** after drops; and low- vs. high-speed compression (LSC vs. HSC) govern completely different shaft velocity regimes (berm G-outs vs. square-edge root hits).

This simulator models those physical interdependencies from first principles—pairing an adaptive **1,000–8,000 Hz deterministic RK4 physics engine** running in a Web Worker with **real-time shock-dyno telemetry**, **A/B ghost comparison**, and a **procedural 3D component & articulated 4-bar bike viewport** designed to render at `60 fps` with no React commits during playback (real-GPU frame rate is not yet verified).

---

## Supported Hardware

The physics engine and UI adapt dynamically to three flagship reference platforms (four damper configurations) plus two wheel-setup profiles:

| Platform | Stroke / Sizing | Spring Architecture | Damper Adjusters (Clicks Out from Closed) |
| :--- | :--- | :--- | :--- |
| **Fox 38 Factory — GRIP2** *(2021–2024)* | `170 mm` fork (`63.9°` HTA) | Float NA2 EVOL Air (`50–140 PSI`, `0–5 × 10 cc` tokens) | `8` HSC · `16` LSC · `8` HSR · `16` LSR |
| **Fox 38 Factory — GRIP X2** *(2025+)* | `170 mm` fork (`63.9°` HTA) | Float NA2 EVOL Air (in-view damper variant toggle) | `8` HSC · `18` LSC · `8` HSR · `16` LSR |
| **Fox Float X2** *(MY2021–2025)* | `230×65 mm` rear shock | Twin-Tube EVOL Air (`100–300 PSI`, `0–4 × 0.25 in³` spacers) | `8` HSC · `16` LSC · `8` HSR · `16` LSR |
| **RockShox Super Deluxe Coil Ultimate RC2T** *(MY2023+)* | `230×65 mm` rear shock | Steel Coil (`300–650 lbs/in` in `50 lb` steps, `2–5` preload turns) | `5-pos` HSC & LSC · `20` LSR · fixed HSR · `5-pos` HBO |

The Float X2's `16`-click LSC and LSR ranges are reported by reviews; Fox states no total. Its `185 PSI` default is a calibrated estimate.

**Wheel Setups:** Toggle directly between **Full 29er** (`29" F / 29" R`, default) and **Mullet / MX** (`29" F / 27.5" R`), updating rear chassis geometry, unsprung mass, and how the wheel rolls over bumps while preserving pinned A/B ghost baselines.

---

## Physics Summary

- **Hybrid Simulation Modes:** Pre-computed deterministic **Trail Runs** (solved in about `0.1–0.2 s` inside a Web Worker for instant scrubbing and exact A/B overlays) alongside an interactive **Live Dyno / Drop Test** mode with a manual drop trigger (`0.5–2.0 m`) and direct bench shaker (`0.5–15 Hz`).
- **Full Bike With a Moving Rider:** Trail Runs and Drop Tests solve the fork, the fitted shock, the frame and a rider on springy legs and arms together, and the rear wheel meets each bump `0.17 s` after the front at `7.5 m/s`. Choosing a component changes only the graphs, dials and cards. Full Bike view rides on a floor with the same shape as the terrain graph. The rider values are estimates, so compare setups rather than trusting absolute travel.
- **Single-End Bench:** Live Dyno and the `1:1` bench test one component on its own with a 2-DOF model.
- **Adaptive Substepped RK4:** Integrates at `1,000 Hz` base resolution and automatically subdivides to `4,000 Hz` across tyre contact transitions, stiction bands, and top-out/bottom-out regions, and to `8,000 Hz` when an extreme hit reaches a solid backstop.
- **Realistic Air & Coil Springs:** Dual-chamber EVOL air springs solve static sag isothermally and cycle dynamically using polytropic compression across a transfer-port dimple with volume-token progression. Coil shocks combine linear Hooke's law, preload and a constant reservoir gas force with a velocity- and position-sensitive 5-position Hydraulic Bottom Out (HBO) circuit.
- **Smooth Dual-Slope Damping & Friction:** Separates low- and high-speed compression/rebound with damper-specific bleed cross-talk, Stribeck seal stiction, fork stanchion bushing drag under braking/impact shear, and polyurethane top-out/bottom-out bumpers.
- **Closed-Loop 4-Bar Rear Kinematics & Unilateral Tyre Contact:** Drives rear shocks through an exact analytical Horst-link linkage (`230 → 165 mm` eye-to-eye, progressive `2.805 → 2.217:1` leverage ratio) with non-adhesive tyre contact and an external vertical G-load channel for sustained berms and G-outs.

For full governing equations, numerical tolerances, kinematic tables, and OEM/calibrated parameters, see [docs/PHYSICS-SYSTEM.md](./docs/PHYSICS-SYSTEM.md).

---

## Repository Structure

```text
suspension-simulator/
├── src/
│   ├── types/          # Frozen shared TypeScript contracts & 2-DOF/4-DOF ports
│   ├── data/           # Model metadata & UI preset definitions
│   ├── physics/        # Pure deterministic solver, springs, dampers, 4-bar kinematics & KPIs
│   ├── worker/         # Dedicated ES-module Web Worker & coalesced RPC client
│   ├── telemetry/      # Zero-commit PlaybackController singleton & A/B ghost storage
│   ├── store/          # Low-frequency Zustand v5 UI configuration store
│   ├── charts/         # Fixed-axis uPlot charts + 60 fps Canvas 2D operating-dot overlays
│   ├── ui/             # Desktop engineering dashboard, tuning controls & KPI strip
│   └── scene/          # Procedural Three.js / R3F rigs, full-bike Enduro rig & viewport
├── tests/              # Vitest physics, kinematics, worker, UI & scene suites
├── e2e/                # Playwright smoke tests against the production build
├── docs/               # Physics reference, roadmap, ADRs, specs & audits
├── .github/workflows/  # CI: lint, typecheck, tests, build & smoke tests
└── agent/              # Multi-agent workflow, operating rules, task board & handoff log
```

---

## Quick Start

Requires Node `22.12+` (or `24`, `26+`; see `engines` in `package.json`).

```bash
npm install
npm run dev      # Start local Vite dev server
npm run lint     # ESLint
npm test         # Run headless Vitest test suites
npx playwright install chromium  # Once per machine, before the smoke tests
npm run test:e2e # Run Playwright smoke tests (headless, software WebGL)
npm run build    # Typecheck (tsc --noEmit) and build production bundle
```

---

## Verification Status

What is verified today, and what is not:

- **`npm test`:** `520` Vitest tests in `34` files pass. This suite covers Gate 1 (stability and convergence, `tests/physics/stabilityAndConvergence.test.ts`) and the physics, kinematics, and UI test files. Gate 1 coverage is in place; a formal Gate 1 pass is not yet recorded.
- **`npm run test:e2e`:** `8` Playwright smoke tests pass under headless software WebGL. They assert average main-thread JS time below `4 ms` per frame; measured about `1–2 ms`.
- **Gate 4 (full bike):** every item is tested and met except the solve time below.
- **Trail solve time:** the Gate 4 target is under `100 ms` for a `12 s` full-bike run. On the 4-core test machine a warm run now takes about `85 ms` (air shock) or `78 ms` (coil) in Node, but the first run after loading takes about `145 ms` with the air shock. Not yet measured on real hardware.
- **Not verified:** `60 fps` on real GPU hardware, GC pause behaviour, and the Gate 2 DevTools profile.
- **Gate 3 (golden feel and kinematics):** the Gate 3 test files are part of the Vitest suite, but Gates 1–3 are not declared passed.
- **CI:** a GitHub Actions workflow exists (`.github/workflows/ci.yml`) but it is currently disabled, so pull requests get no automatic checks. Run the checks above locally.

Gate definitions and pass criteria are in [docs/DECISIONS_AND_RISKS.md](./docs/DECISIONS_AND_RISKS.md) §2. Bugs are tracked in [GitHub Issues](https://github.com/Sp1kyB/suspension-simulator/issues) and other remaining work in [agent/TASKS.md](./agent/TASKS.md).

---

## Documentation

- [Physics System Reference](./docs/PHYSICS-SYSTEM.md) — Governing ODEs, RK4 stability, EVOL/coil/HBO laws, 4-bar kinematics, trail scenarios, KPIs, and OEM parameters.
- [Development Plan & Architecture (archived)](./docs/archive/DEVELOPMENT-PLAN.md) — Product goals, tech stack, zero-commit 60 fps architecture, M1–M5 (`18/18` tasks complete), the M6 full-bike model (complete), the experimental M7 CAD models, and post-MVP extensions.
- [Agent-Assisted Development Guide](./agent/AGENT-DEVELOPMENT.md) — How programming with agents works in this repo, directory fences, handoff contract, and verification gates.
- [Changelog](./CHANGELOG.md) — Release notes and version history.
- [Versioning Policy](./docs/VERSIONING.md) — Semantic versioning rules and how releases are published.
- [Decisions & Risk Register](./docs/DECISIONS_AND_RISKS.md) — ADRs, gate pass criteria, and the calibrated-parameter ledger.
- [Product Requirements](./docs/plan/Plan.md) and [Implementation Blueprint](./docs/plan/implementation_plan.md) — Original specification and engineering design.
- [Full-Bike, Rider & Terrain Plan](./docs/plan/full-bike-rider-terrain.md) — Milestone 6: specification and Gate 4 results.
- [CAD Models & Linkage Toggle Plan](./docs/plan/hybrid-cad-rigs-and-linkage.md) — Milestone 7. The CAD fork, shocks and bike models are behind experimental switches; the linkage toggle is not built.
- [Audits](./docs/audits/README.md) — Every audit report, its evidence and the matching GitHub Issues.

## Licence

All rights reserved. No open-source licence is granted; see [LICENSE](./LICENSE).
