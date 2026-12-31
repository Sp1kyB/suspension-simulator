# Actions List — MTB Suspension Simulator

All remaining work that is **not a bug**: features, improvements, checks, research and decisions. Bugs live in [GitHub Issues](https://github.com/Sp1kyB/suspension-simulator/issues) and the [issue tracker](../docs/audits/ISSUE_TRACKER.md).

**How to use it** (full rule: [AGENTS.md](../AGENTS.md) §5):
1. Before building a feature, find its row here. If there is none, add one first.
2. Mark it `[~]` with your branch name when you start.
3. When it is finished and verified, **delete the row** in the same pull request and record it in [CHANGELOG.md](../CHANGELOG.md).

Status: `[ ]` to do · `[~]` in progress · `[!]` waiting (see "Needs"). Priority `P1` highest. `T-` numbers are never reused. "Full suite" means `npm run typecheck && npm run lint && npm test && npm run build && npm run test:e2e`.

## Ready now

| ID | P | Task | Source | Verify gate | Model | Status |
| :--- | :---: | :--- | :--- | :--- | :--- | :---: |
| `T-01` | P2 | Sag O-rings on fork and shock: push to maximum travel, stay there, reset on each new run. Add one to the shock (the coil rig has none). Zero React commits during playback. | [#127](https://github.com/Sp1kyB/suspension-simulator/issues/127) | Full suite | Sonnet | `[ ]` |
| `T-02` | P2 | Draw the floor as a mesh grid so obstacles are easier to see (`src/scene/TerrainFloor.tsx`). | [#132](https://github.com/Sp1kyB/suspension-simulator/issues/132) | Full suite | Sonnet | `[ ]` |
| `T-03` | P2 | Re-run the real ride data comparison after the `2.1.5` rebound retune and record the new figures. Helps [#138](https://github.com/Sp1kyB/suspension-simulator/issues/138). | [telemetry review](../docs/audits/telemetry-review-v2.1.1.md) fix plan, phase 5 | New figures in the review | Opus | `[ ]` |
| `T-04` | P3 | Lower the saddle on the bike model (`FullBikeEnduroRig.tsx`; also `scripts/capra-cad/build_capra.py`). | [#128](https://github.com/Sp1kyB/suspension-simulator/issues/128) | Full suite | Sonnet | `[ ]` |
| `T-05` | P3 | Add a toggle for realistic ground, alongside the plain floor. | [#133](https://github.com/Sp1kyB/suspension-simulator/issues/133) | Full suite | Sonnet | `[ ]` |
| `T-06` | P3 | Add an X-ray / cutaway view toggle. The rigs already take a `cutaway` prop that nothing sets. | [development plan](../docs/plan/DEVELOPMENT-PLAN.md#5-post-mvp-extensions) | Full suite | Sonnet | `[ ]` |
| `T-07` | P3 | Firm up the ride data: ask the S2 author for permission to reuse it, read [Zenodo 15882317](https://zenodo.org/records/15882317), and look for enduro or downhill rear shock data. Helps [#114](https://github.com/Sp1kyB/suspension-simulator/issues/114). | [telemetry review](../docs/audits/telemetry-review-v2.1.1.md) fix plan, phase 1 | Findings recorded | Opus | `[ ]` |
| `T-08` | P3 | Check tyre stiffness `85/95 N/mm` (tagged `[VERIFIED]`) against the published figure of about 60, then justify or re-tag it. | [physics review](../docs/audits/physics-review-v1.1.0.md) | Source cited; `npm test` | Opus | `[ ]` |
| `T-26` | P3 | Archive finished and superseded audits and plans (branch `claude/project-thread-sd56ee`). | Owner request | Links resolve; full unit suite | Haiku | `[~]` |

## Needs the owner's sign-off to change `src/types/**`

One approval can cover all of these.

| ID | P | Task | Source | Needs | Verify gate | Model | Status |
| :--- | :---: | :--- | :--- | :--- | :--- | :--- | :---: |
| `T-09` | P2 | More terrain: 3D bumps, rocks, more preset trail runs and jump lines. | [#134](https://github.com/Sp1kyB/suspension-simulator/issues/134) | New `TrailScenarioId` values | Full suite | Opus | `[!]` |
| `T-10` | P3 | Model wheel rotation so the simulator can show wheelspin. | [#125](https://github.com/Sp1kyB/suspension-simulator/issues/125) | New contract fields. Related to [#91](https://github.com/Sp1kyB/suspension-simulator/issues/91) | Full suite | Opus | `[!]` |
| `T-11` | P3 | Physics for other wheel sizes (for example 27.5 front and rear). Shares wheel inertia with `T-10`. | [#131](https://github.com/Sp1kyB/suspension-simulator/issues/131) | New `WheelSetupId` values | Full suite | Opus | `[!]` |
| `T-12` | P3 | RockShox climb lever (open / threshold) on the coil shock. | [development plan](../docs/plan/DEVELOPMENT-PLAN.md#5-post-mvp-extensions) | New tuning field | Full suite | Opus | `[!]` |
| `T-13` | P3 | Use the branded SI unit types declared in `suspension.ts`, or remove them. | [#82](https://github.com/Sp1kyB/suspension-simulator/issues/82) (ISS-073) | Contract edit | Full suite | Sonnet | `[!]` |
| `M7-03` | P3 | `[4-Bar Horst \| 6-Bar Enduro]` linkage toggle with a 6-bar solver, ending in Gate 5. | [hybrid CAD plan](../docs/plan/hybrid-cad-rigs-and-linkage.md) | `LinkageArchitectureId` and pose fields | Full suite, Gate 5 | Opus | `[!]` |

## Waiting on the owner, their computer or outside data

| ID | P | Task | Source | Needs | Status |
| :--- | :---: | :--- | :--- | :--- | :---: |
| `T-14` | P2 | Keep the GitHub Actions checks on and fast. Parallel jobs and the Playwright cache are done (`75af837`); the e2e job is still red. | ISS-056 | [#135](https://github.com/Sp1kyB/suspension-simulator/issues/135) fixed (e2e green on CI and `main`), then the owner's go-ahead | `[!]` |
| `T-15` | P3 | Check `60 fps` in Full Bike view on a real graphics card, including Mixed Enduro and Big Drop. Also record the Gate 2 DevTools profile and GC pauses. | [#106](https://github.com/Sp1kyB/suspension-simulator/issues/106) | Owner's computer | `[!]` |
| `T-16` | P3 | Get the first (cold) `12 s` trail solve consistently under `100 ms`. On the owner's machine (Node `v26.14.0`): warm median is `52.4–55.3 ms` air / `58.9 ms` coil; cold is `88.2 ms` coil, `84.2 ms` brakingBumps, and `92.6–109.9 ms` air (median `96.8 ms`, borderline due to V8 JIT on first call). | [#105](https://github.com/Sp1kyB/suspension-simulator/issues/105) | Decision on whether cold V8 JIT warmup matters | `[!]` |
| `T-17` | P3 | Get a dyno sheet for each damper and one logged descent with fork and shock sensors, to replace estimated damping, HBO, air volume, friction and rider values. Would unblock [#103](https://github.com/Sp1kyB/suspension-simulator/issues/103), [#104](https://github.com/Sp1kyB/suspension-simulator/issues/104) and [#114](https://github.com/Sp1kyB/suspension-simulator/issues/114). | [physics review](../docs/audits/physics-review-v1.1.0.md) | Real measurements | `[!]` |
| `T-18` | P3 | Formal sign-off of Gates 1 to 3 (the tests pass; no pass is recorded). | [README](../README.md#verification-status) | Owner, after `T-15` | `[!]` |
| `T-19` | P3 | Decide whether pull requests must be squash or fast-forward merged. | [v1.0.0 triage](../docs/audits/v1.0.0-triage-and-strategy.md) | Owner decision | `[!]` |
| `T-21` | P3 | Decide whether to keep a range test for the square-edge fix. | [#92](https://github.com/Sp1kyB/suspension-simulator/issues/92) follow-up | Owner decision | `[!]` |
| `T-22` | P2 | Decide what to do about third-party CAD files in a public repository; a licence warning was raised and never answered. | Project threads (CAD work) | Owner decision | `[!]` |
| `T-23` | P3 | Decide whether to delete the old comments on [#103](https://github.com/Sp1kyB/suspension-simulator/issues/103), [#104](https://github.com/Sp1kyB/suspension-simulator/issues/104) and [#114](https://github.com/Sp1kyB/suspension-simulator/issues/114), and whether `issue-solver` should report only in chat. | Project threads (issue solver) | Owner decision | `[!]` |

## Experimental bike models (behind switches, off by default)

The experimental models are on `main` since `2.2.0`, each behind a switch that is off by default. Their bugs are [#124](https://github.com/Sp1kyB/suspension-simulator/issues/124), [#130](https://github.com/Sp1kyB/suspension-simulator/issues/130) and [#136](https://github.com/Sp1kyB/suspension-simulator/issues/136).

| ID | P | Task | Source | Needs | Status |
| :--- | :---: | :--- | :--- | :--- | :---: |
| `T-20` | P3 | Fine-tune the 3D bike model. | [#126](https://github.com/Sp1kyB/suspension-simulator/issues/126) | Owner's list of changes | `[!]` |
| `M7-02` | P3 | CAD bike chassis and wheels. The first one was rejected and removed. | [hybrid CAD plan](../docs/plan/hybrid-cad-rigs-and-linkage.md) | A new conversion, another model, or drop it | `[!]` |
| `T-24` | P3 | Check the Capra model's dials and preload by eye. | Project threads (CAD work) | Nothing | `[ ]` |
| `T-25` | P3 | Horst bike model: add pedals and run the skipped licence check. | Project threads (CAD work) | Nothing | `[ ]` |

## Finished work

Milestones 1 to 6, `M7-01` and `M7-04` to `M7-06` are done. See [CHANGELOG.md](../CHANGELOG.md) for what shipped. The old task tables, with commit SHAs and verify commands, are in this file's git history (`git log -p -- agent/TASKS.md`).
