# Plan: Physics Overhaul

> **Status:** planned, nothing built. The owner deferred [#103](https://github.com/Sp1kyB/suspension-simulator/issues/103) and [#114](https://github.com/Sp1kyB/suspension-simulator/issues/114) to this plan, approved the `src/types/**` changes below and asked for this audit trail (decisions of 2027-01-01). **On 2027-01-01 the owner said to wait:** no stage starts until they say go.

## Decisions so far

| Date | Decision | Applies to |
| :--- | :--- | :--- |
| 2027-01-01 | Contract changes approved (#82, #91, #125, #131, #134, climb lever, 6-bar linkage), with a detailed audit trail | All stages |
| 2027-01-01 | Do not change Big Drop height or rider constants on their own; settle them here | #103 |
| 2027-01-01 | Wait: do not start the overhaul yet | All stages |
| 2027-01-01 | Use the telemetry author's real data (the owner states they have permission); settle #114 here | Stages 1 and 5 |

## Where things stand (audit baseline)

Measured figures come from the [real ride data review](../audits/telemetry-review-v2.1.1.md) (re-check after `#138`) and `tests/physics/goldenFullBike.test.ts`. Setup: 75 kg rider, stock dials, 7.5 m/s.

| Topic | Today | Evidence | Gap |
| :--- | :--- | :--- | :--- |
| Travel use (#103) | Big Drop peaks: fork 67%, Float X2 77%, coil 87%. No course bottoms out. Fork travel p95 38% | Golden test pins; review | Enduro data (S1) has fork p95 57%, max 86% |
| Rear compression (#114) | Shock p99.9 2035 to 2042 mm/s | Review | S1 1053 to 1170 mm/s. Most of the tail is two flat landings (1.35 m Big Drop, 1.2 m Mixed Enduro) |
| Rider | `RIDER_NATURAL_FREQ_HZ = 2.75`, `RIDER_DAMPING_RATIO = 0.35`, both estimates | `src/physics/constants/oemSpecs.ts` | Never fitted to ride data |
| Courses | Five synthetic height profiles; `BIG_DROP_HEIGHT_M = 1.35` drop to flat | `src/physics/tracks/scenarios.ts` | Real riders' speed, weight and setup are unknown |
| Pedalling (#91) | Solver accepts `PedallingInput` (torque, cadence) but no run sets it | `fullBikeSolver.ts` | Pedal bob cannot be shown; anti-squat about 105% at sag is unused |
| Wheels (#125) | No rotation, inertia or slip; ground forces capped at grip times tyre load | `fullBikeSolver.ts` | No wheelspin or lock-up |
| Wheel sizes (#131) | `29er` and `mullet` only | `WheelSetupId` | No 27.5 front and rear |
| Damper and spring values | Damping, HBO, air volume and friction are `[CALIBRATED ESTIMATE]` | `src/data/models.ts` | No dyno sheets |

### Data limits

- **S2** (`colinpate/magnetic-suspension-telemetry`), the set needing permission, is **fork only**. It helps fork travel and speed, not the rear shock.
- The only like-for-like rear shock data is **S1** (`sghctoma/sst`, MIT, one 65 mm shock). #114 therefore still rests on one dataset.
- No rider speed, weight, springs or clicks are recorded with either set, so match distributions, not single events.

## Approved contract changes

| Item | File | Change |
| :--- | :--- | :--- |
| #91 pedalling | `terrain.ts` or `contracts.ts` | A pedalling setting on the run (torque, cadence) |
| #125 / `T-10` wheel rotation | `telemetry.ts` | Wheel angular speed and slip channels |
| #131 / `T-11` wheel sizes | `suspension.ts` | New `WheelSetupId` values |
| #134 / `T-09` terrain | `terrain.ts` | New `TrailScenarioId` values |
| `T-12` climb lever | `suspension.ts` | An open / threshold field on the coil shock tune |
| `M7-03` 6-bar linkage | `suspension.ts`, `telemetry.ts` | `LinkageArchitectureId`, extra pivot points |
| #82 / `T-13` unit types | `suspension.ts` | Proposed: remove the unused branded types |

Field names are proposals; the pull request that adds each one records the final shape here.

## Stages

Each stage is one or more pull requests. Every one re-runs the ride data comparison and adds a before and after row to the log below.

1. **Baseline.** Commit a repeatable comparison script (none is committed today) and the permitted data's source, commit and licence note. No physics change.
2. **Contracts.** One pull request with the type changes above, no behaviour change.
3. **Forces and wheels.** #91 pedalling course, then `T-10` wheel rotation, then `T-11` wheel sizes.
4. **Travel use (#103).** Fit rider constants and courses against the fork data. Record each constant changed, its old and new value and why.
5. **Rear compression (#114).** Check high-speed compression damping, leverage curve and rear terrain input against the flat landings.
6. **Separate from the physics:** `T-09` terrain, `T-12` climb lever, `T-13` unit types, `M7-03` linkage.

## Rules

- No test limit or pinned value moves without the old and new figure listed in the pull request and the owner's approval.
- New constants keep the `[CALIBRATED ESTIMATE]` tag and get an entry in [DECISIONS_AND_RISKS.md](../DECISIONS_AND_RISKS.md).

## Change log

| Date | Stage | Constant or contract | Old | New | Comparison result | PR |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
