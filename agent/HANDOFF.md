# Agent Handoff Log
<!-- Keep ONLY the latest 5 entries (max 10 lines each); older history lives in git log -->

## [2026-12-31] Agent: Claude (Sonnet 5.6, sonnet subagent) | Branch: `feat/m7-realistic-models`
- **Completed (`fb597da`):** merged `main`; `M7-05` Capra model switch, off by default, version `2.2.1-alpha.1` (not tagged or released).
- **Key files:** `scripts/capra-cad/export_app.py`, `src/scene/rigs/CapraBike.tsx`, `capraKinematics.ts`, `capraPoses.ts` (generated), `public/models/capra-mx-m.glb`.
- **Verification:** typecheck, lint, 539 unit tests, build and 12 browser tests.
- **Gotchas:** visual only, with its own linkage driven by shock stroke. Rider and terrain still use the simulated bike. No chain in the model.
- **Next:** the owner reviews the model in the app.

## [2026-12-31] Agent: Claude (Opus 5.6) | Branch: `claude/project-thread-su6ffh`
- **Completed (`66f2331`):** merged `main` into M7; Float X2, coil and fork CAD models rebuilt; dials turn on all three (#116); coil culling fix (#117); CAD bike (`M7-02`) removed on the owner's order, do not bring it back.
- **Key files:** `scripts/convert-cad/build_suspension_glbs.py`, `public/models/*.glb`, `src/scene/rigs/CadSuspensionRigs.tsx`, `tests/cadHybridRigs.test.tsx`.
- **`M7-04` (`0b4d17f`):** "Realistic models (experimental)" switch, off by default (`realisticModels` in `useSimConfigStore`). Off requests no CAD file.
- **Verification:** lint, typecheck, 528 unit tests, build and 11 browser tests.
- **Gotchas:** the `bpy` pip package has no Draco encoder; compress its output with `gltf-transform draco`. Scale CAD parts evenly, never stretch them. Dials turn about their node's local Y.
- **Next:** the owner reviews and merges the pull request, then publishes `v2.2.0-alpha.1` as a pre-release on the merge commit.

## [2026-12-31] Agent: Claude (Sonnet 5.6) | Branch: `claude/project-thread-9k8vf9`
- **Completed:** real ride data review, documentation only. Logged #112, #113, #114 (PHY-11 to PHY-13).
- **Key files:** `docs/audits/telemetry-review-v2.1.1.md`, `docs/audits/ISSUE_TRACKER.md`.
- **Verification:** no code changed, so tests were not run.
- **Gotchas:** S2 data has no licence, do not commit it. Scaled rebound values are untested against the suite.
- **Next:** owner decides whether to start the rebound retune (plan phase 2).

## [2026-12-31] Agent: Antigravity (Neon/Carbon, Medium) | Branch: `feat/m7-cad-rigs`
- **Completed:** `M7-01` (`d261d9e`) & `M7-02` (this commit, local-only, not pushed). Isolated worktree: `C:\Users\spiky\.gemini\antigravity\brain\d5f2f6be-e2e9-43bf-82b7-a808cd976990\scratch\m7-cad-rigs`. `main` untouched.
- **Assets (`330.4 KB` total):** `fox-fork.glb` (`54.7 KB`), `float-x2.glb` (`45.9 KB`), `super-deluxe-coil.glb` (`61.8 KB`) = `162.4 KB` (< `600 KB`); `bike-4bar-{front-triangle,chainstay,seatstay,rocker}.glb` + `bike-wheel.glb` (`0.372 m` exact) = `168.0 KB` (< `1.5 MB`). Local `/draco/` decoders included.
- **Key files:** `scripts/convert-cad/*`, `src/scene/rigs/CadSuspensionRigs.tsx`, `src/scene/rigs/CadBikeParts.tsx`, `src/scene/rigs/FullBikeEnduroRig.tsx`, `src/scene/SimViewportCanvas.tsx`, `tests/cadHybridRigs.test.tsx`, `e2e/smoke.spec.ts`.
- **Fixes applied:** `MeshLambertMaterial` on `ground-datum-plane`, `<Environment resolution={64}>`, preserved `fox38-procedural-rig`/`fox38-lowers` names, flipped `bike-4bar-chainstay.glb` 180° about X, batch-joined all 8 `.glb`s by material, filtered `physics.worker` in `e2e/smoke.spec.ts:60`.
- **Verification:** `typecheck`, `lint`, `469/469` unit tests (`32` files), and `vite build` (all chunks < 500 kB) passed on final `330.4 KB` `.glb`s. Real-Chrome E2E: `6/8` passed (`Trail Run` `0.84 ms/frame` JS CPU, `0` commits); `Live Drop` & `Live Dyno` timed out under SwiftShader before batch-joining — stopped per owner.
- **Next:** Re-run `npm test && npm run build && npm run test:e2e` on `feat/m7-cad-rigs` (verify `Live Drop`/`Live Dyno` + flipped chainstay visually), then merge when ready. `M7-03` remains blocked on `src/types/**` owner approval.

## [2026-12-31] Agent: Claude (Opus 5.6, Sonnet 5.6 for M6-07/08) | Branch: `claude/project-thread-vg9vq5`
- **Completed:** M6-04 `33a987b`, M6-05 `ba518bc`, M6-06 `de1f9ef`, M6-07 and M6-08 `be66786`, M6-09 `5bf9a07`. Review fix `3e3bd09`: the rider figure pitched about the wrong point. Version `2.0.0`, not published.
- **Key files:** `src/worker/**`, `src/telemetry/playbackController.ts`, `src/store/bikeSetup.ts`, `src/scene/TerrainFloor.tsx`, `src/scene/rigs/RiderFigure.tsx`, `tests/physics/goldenFullBike.test.ts`, `tests/fullBikeEdgeCases.test.ts`.
- **Verification:** lint, `tsc`, 464 unit + 8 browser tests and build pass. Matches `half.mjs` within `0.02` points on all five courses.
- **Not met:** Gate 4 solve time. `125 ms` in Node, `135 ms` in Chromium, target `100 ms`. `fade3e5` is just as slow on this machine, so it is not a regression.
- **Gotchas:** no estimate was retuned. Stock bikes no longer bottom out, and the coil's HBO dial changes Big Drop travel by only `0.3` points.
- **Next:** owner's review and the `v2.0.0` release; whether to recalibrate HBO; Milestone 7.
