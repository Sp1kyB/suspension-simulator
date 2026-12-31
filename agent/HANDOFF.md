# Agent Handoff Log
<!-- Keep ONLY the latest 5 entries (max 10 lines each); older history lives in git log -->

## [2026-12-31] Agent: Claude (Opus 5.6) | Branch: `claude/project-thread-su6ffh`
- **Completed (`886583d`):** `M7-06` Horst bike switch, off by default. Recorded `main` (#121) as merged with `-s ours`, so the models survive later merges either way.
- **Key files:** `src/scene/rigs/HorstBike.tsx`, `FullBikeEnduroRig.tsx` (slots), `scripts/horst-cad/`, `public/models/horst-bike.glb`.
- **Verification:** typecheck, lint, 553 unit tests, build, and the 5 browser tests for the model switches. CI runs the rest.
- **Gotchas:** merge this pull request with a merge commit, not a squash, or the `main` record is lost. GLB nodes are already in their rig group's local frame; do not add offsets.
- **Next:** the owner reviews the bike in the app.

## [2026-12-31] Agent: Claude (Sonnet 5.6, sonnet subagent) | Branch: `claude/project-thread-b5n90g`
- **Completed (uncommitted):** the Capra model uses the CAD Fox 38 and fitted CAD shock. Look only, no physics change.
- **Key files:** `CapraBike.tsx`, `capraKinematics.ts`, `CadSuspensionRigs.tsx` (`forceCad`, `onCadMount`), `scripts/capra-cad/{build_capra,export_app}.py`, `capra-mx-m.glb`, `tests/capraModel.test.tsx`.
- **Verification:** typecheck, lint, 548 unit tests, build and 12 browser tests. Renders in `/mnt/project-files/m7/capra-cad-suspension/`.
- **Gotchas:** the CAD shock is mirrored across its axis (piggyback up, dials toward camera). `simple*` GLB nodes are the fallback; keep those names. Cutaway has no UI control.
- **Next:** review the renders, then commit.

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
