# Suspension simulator: physics and maths review

> [!WARNING]
> **SUPERSEDED (2027-01-01):** This `v1.1.0` (`v1.0.13` split tag, commit `8c960b7`) audit is kept for historical reference only. It has been superseded by [**Physics, Mathematics & Data Provenance Review (`v2.2.6`)**](../audits/physics-review-v2.2.6.md).
> Many findings here were fixed in `v2.0.0`–`v2.2.1` (full-bike solver, sprung rider, rigid-wheel terrain, air exponent, gas force, bushing cantilever), while independent recheck revealed new critical RK4 instabilities (`N-01`, `N-02`), formulation bugs (`F-01`–`F-05`), and OEM data errors (Super Deluxe Coil shaft Ø `12.7 mm` vs. `10.0 mm`, Float X2 click range `≥ 18` vs. `16`). Do **not** use this document as an active calibration baseline.

Dec 30, 2026 · `v1.1.0` (commit `8c960b7`) · Findings are tracked in GitHub Issues; statuses live there, not here.

## Verdict

The equations and their numerical solution are correct for what they describe: one wheel, one spring and damper, and one rigid mass above it. That is a sound tool for showing how one fork or shock responds to its dials. It is not yet a model of a whole bike, and its impact results should not be read as real-bike predictions.

Three gaps matter most. Only the selected end is simulated, the rider is a solid block bolted to the frame, and the rear linkage does not match the bikes it is named after.

| ID | Finding | Severity | New? | GitHub issue |
| --- | --- | --- | --- | --- |
| PHY-01 | The unselected fork or shock is not simulated; it is drawn frozen at sag | Critical | Designed limit (ADR-P2, #83). Its effect is newly measured | [#88](https://github.com/Sp1kyB/suspension-simulator/issues/88) |
| PHY-02 | The rider is a rigid part of the frame, so impacts very likely use too much suspension travel | Critical | New | [#89](https://github.com/Sp1kyB/suspension-simulator/issues/89) |
| PHY-03 | Rear leverage is lower than published figures for the named reference bikes | High | New | [#90](https://github.com/Sp1kyB/suspension-simulator/issues/90) |
| PHY-04 | Pedalling and braking forces never reach the suspension | High | New | [#91](https://github.com/Sp1kyB/suspension-simulator/issues/91) |
| PHY-05 | The square-edge input is about half as abrupt as a rigid wheel meeting a real step | Medium | New; follows from the fix for ISS-036 | [#92](https://github.com/Sp1kyB/suspension-simulator/issues/92) |
| PHY-06 | The air spring uses an exponent of 1.2 at all speeds; fast hits should be nearer 1.4 | Medium | New evidence | [#93](https://github.com/Sp1kyB/suspension-simulator/issues/93) |
| PHY-07 | The coil shock omits the push from its gas reservoir, worth about 3 points of sag | Medium | New | [#94](https://github.com/Sp1kyB/suspension-simulator/issues/94) |
| PHY-08 | Some values marked as verified manufacturer data do not match the manufacturer | Medium | New | [#95](https://github.com/Sp1kyB/suspension-simulator/issues/95) (rest in [#87](https://github.com/Sp1kyB/suspension-simulator/issues/87)) |
| PHY-09 | Fork bushing friction is probably several times too low under load | Low | New | [#96](https://github.com/Sp1kyB/suspension-simulator/issues/96) |
| PHY-10 | Five fork spacers leave only 5 cc of air at full travel | Low | New | [#97](https://github.com/Sp1kyB/suspension-simulator/issues/97) |
| PHY-11 | Closing low-speed compression barely changes berm dive | Not a solver fault | Explains open issue ISS-038 (#47) | [#47](https://github.com/Sp1kyB/suspension-simulator/issues/47) |

## Why the other end goes rigid (PHY-01)

Selecting a fork or shock changes the physics, not just the graphs. The app sends the solver one component’s settings, and the solver has only four states: height and speed of one body mass and one wheel.

- **Solver:** `QuarterBikeSolver` in `quarterBikeSolver.ts` creates a single spring and damper, for the selected platform.
- **Request:** the `PRECOMPUTE_RUN` message in `contracts.ts` carries one `tuning` object. Live mode works the same way.
- **Display:** `updateBikePose` in `playbackController.ts` sets the other end to `passiveEndSag_m`, a constant. Pitch is then worked out from geometry so both tyres touch the ground.

The frozen end does not corrupt the selected end’s numbers. The solver behaves as if the two ends were fully independent, which is exact only for one special mass distribution. Real bikes do not have it.

### What a full-bike model needs

1. One solver holding the fork and the rear shock together, with body height, body pitch and two wheels.
2. A rider mass that can move relative to the frame through legs and arms (PHY-02).
3. Terrain that reaches the rear wheel later than the front, by wheelbase ÷ speed (0.17 s at 7.5 m/s).
4. A request that carries fork settings, shock settings and which shock is fitted.
5. Results for both ends in every run, so the selector only chooses which end the graphs and cards show.
6. Pitch taken from the solver, not from the drawing geometry.

The spring, damper, tyre and linkage code can be reused as it is: the reference model in this review does so. The shared types in `src/types` must change, which the project rules reserve for the owner’s approval.

## Foundational approach

The starting maths is right. A quarter model with a tyre spring, an unsprung mass and a sprung mass is the standard first step, and a [2023 mountain bike fork study](https://www.academia.edu/143218990/Identification_and_Modeling_of_a_Mountain_Bike_Front_Suspension_Subsystem_Equipped_with_a_Telescopic_Fork_and_Tire_Damping) used the same two-mass structure and compared it with sled drop tests.

| Check | Result |
| --- | --- |
| Fork angle: wheel force = fork force ÷ sin(63.9°) | Correct for a vertical ground load |
| Rear shock: wheel force = shock force ÷ leverage ratio | Correct; no term is missing for a massless linkage |
| Leverage from the pivot geometry, re-derived numerically | Matches to 3 decimals across the full stroke, both wheel setups |
| Energy with all damping and friction removed, 8 s | Drifts by at most 0.0005 J |
| Separate solver at a fixed 8,000 steps per second | Fork stroke agrees within 0.012% of travel on all four courses checked |
| Project test suite | 239 of 239 pass |

The weak point is the step from one wheel to a bike. The app gives each end a fixed share of total mass (39% front, 61% rear, less wheel mass). That is right for sag but wrong for impacts, for two reasons:

- **Pitch:** a hit at one wheel partly rotates the bike instead of lifting it. With an estimated pitch inertia of 0.35 of the “independent ends” value, a fork hit meets about 15 kg of resistance, not 33 kg.
- **The rider is not rigid (PHY-02):** about 78 of the 85 kg of sprung mass is rider and gear, carried on bent legs and arms. [Standing-body tests](https://eprints.soton.ac.uk/164393/1/PhDthesis_ym_1999_unprotected1.pdf) put the main vertical resonance near 5.5 Hz upright and 2–3 Hz with legs bent. Above that range the frame moves largely without the rider.

## Isolated components

Each component law has the right shape and responds to its adjusters in the right direction. The main uncertainty is in the constants.

| Component | Assessment | Evidence |
| --- | --- | --- |
| Air spring | Correct gas law and negative chamber. Exponent too low for fast hits | See PHY-06 |
| Volume spacers | Correct effect. The 5-spacer fork reaches a 26:1 compression ratio because only 5 cc remains | See PHY-10 |
| Coil spring | Correct. 5-turn preload limit matches the [RockShox manual](https://www.sram.com/globalassets/document-hierarchy/service-manuals/rockshox/rear-suspension/2023-super-deluxe-coil-service-manual.pdf). Gas force missing | See PHY-07 |
| Dampers | Right shape and direction. Force levels are estimates | No public force curves found |
| Hydraulic bottom-out | Acts over the last 20%, five positions, as [published](https://sram.com/en/rockshox/models/rs-sdlc-ult-b1). Force levels are estimates | Peaks of 0.4, 2.7 and 7.6 kN at positions 1, 3 and 5 on the Big Drop |
| Bump stops | Numerically stable, but they do much of the work on big landings | Coil spring plus bump stop peaks at 16–18 kN |
| Tyre | Correct one-way contact. 85 and 95 N/mm sits above one published figure | [Dressel and Sadauckas](https://mdpi.com/2076-3417/10/9/3156) found about 60 N/mm at nominal pressures. Using 60 changes peak travel by 3 points or less |
| Seal and bushing friction | Seal level plausible, load-dependent part too low | See PHY-09 |

### PHY-06: air spring exponent

The app uses 1.2 for all movement. [Redfield’s air shock model](https://www.sciencedirect.com/science/article/pii/S1877705810002961) gives settling times of about 3 s for the main chamber and 0.3 s for the negative chamber, with little heat lost per cycle at 2.5 m/s. Hits last around 0.1 s, so 1.3–1.4 suits them better; slow berms sit lower. Moving from 1.2 to 1.4 cuts peak berm travel by about 4 points and removes the Float X2’s bottom-out on the Big Drop.

### PHY-07: gas force in the coil shock

RockShox specifies [200 psi in the reservoir](https://www.sram.com/globalassets/document-hierarchy/service-manuals/rockshox/rear-suspension/2023-super-deluxe-coil-service-manual.pdf). On an assumed 10 mm shaft that pushes the shock open with about 108 N. Adding it lowers coil sag from 30.3% to about 27.6%.

### PHY-08: values marked as verified

| Value for a 75 kg rider | App | Fox publishes |
| --- | --- | --- |
| Fork pressure | 89 psi | [89 psi](https://tech.ridefox.com/bike/owners-manuals/2830/fork--2023-36mm-or-38mm) |
| Fork GRIP2 rebound, low / high speed | 8 / 6 clicks out | [6 / 5](https://tech.ridefox.com/bike/owners-manuals/2830/fork--2023-36mm-or-38mm) |
| Float X2 pressure | 185 psi | [Body weight in lb](https://tech.ridefox.com/bike/owners-manuals/1148/shock--2022-float-x2), about 165 psi, then adjust to sag |
| Float X2 low-speed rebound | 9 clicks out | 6–8 at 200 psi, 10–12 at 150 psi |

185 psi is a reasonable result of setting sag, but it is not a Fox figure for this rider.

### PHY-09: fork bushing friction

The app uses the sideways wheel load once, giving about 8 N at rest. In a real fork that load acts well below the bushings, so they push back several times harder. With an estimated 300–350 mm overhang and 130–150 mm bushing spacing, the same friction coefficient gives 40–50 N.

## Frame effects on the suspension

### PHY-03: leverage does not match the named bikes

The 29er setup is labelled Specialized Enduro S4 / Santa Cruz Megatower V2, and the mullet Santa Cruz Nomad V6. Head angle and wheelbase follow those bikes, but the linkage is an original four-bar design. Both Santa Cruz bikes use a different linkage type (VPP).

| Bike | Leverage, start to end | Change | Rear travel | Shock |
| --- | --- | --- | --- | --- |
| App, 29er | 2.80 to 2.22 | 21% | 161 mm | 230×65 |
| [Specialized Enduro 2020](https://linkagedesign.blogspot.com/2019/12/specialized-enduro-2020.html) | 3.3 to 2.4 | 27% | 170 mm | [205×60](https://www.pinkbike.com/buysell/2698482/) (seller listing) |
| [Santa Cruz Nomad 6](https://linkagedesign.blogspot.com/search/label/Santa%20Cruz) | 3.05 to 2.25 | 26% | 170 mm (approximate, not checked) | 230×65 |
| [Santa Cruz Megatower, first version](https://www.pinkbike.com/news/behind-the-numbers-santa-cruz-megatower-suspension-analysis.html) | Average 2.78 to 2.85 | 27–32% | 160–164 mm | 57.5 mm stroke |

These published curves come from independent analysts, not the manufacturers. Assuming a straight-line leverage change, 30% sag for this 75 kg rider needs about 353 lb/in on the app’s bike, 381 on a Nomad 6 and 441 on an Enduro. Spring advice from the app should not be carried to those frames.

### PHY-04: pedalling and braking are missing

The linkage geometry already implies these effects, but the solver never uses them.

- **Pedalling:** I estimate about 105% anti-squat at sag on the 29er setup with a 32/21 gear and a 1,100 mm centre of mass, falling to 15% at full travel. The published range for the Nomad 6 is 110–140%. The app cannot show pedal bob.
- **Rear braking:** the geometry gives roughly 33% anti-rise at sag. The app applies a fixed load change instead, whatever the frame.
- **Front braking:** brake force pushes back along the slanted fork as well as shifting weight. At 350 N of braking that adds about 150 N along the fork, half its static load. This matters for Braking Bumps.

The rear axle path is realistic: about 3 mm rearward near sag, then forward. The Megatower analysis reports about 2 mm.

## Whole-bike behaviour

### Effect of simulating both ends and a moving rider

The reference model indicates that the app overstates suspension travel on impacts by a wide margin, and is close on slow loads such as berms. The reference model uses the app’s own springs, dampers, tyres and linkage, so the differences come only from how the bike and rider are represented.

| Course at 7.5 m/s | App, fork / shock | Both ends, rigid rider | Both ends, rider on legs and arms |
| --- | --- | --- | --- |
| Braking Bumps | 44% / 52% | 45% / 51% | 33% / 46% |
| Square-Edge Hits | 71% / 84% | 60% / 73% | 35% / 53% |
| Big Drop | 98% / 99% | 96% / 99% | 71% / 79% |
| Berms | 51% / 66% | 49% / 66% | 50% / 67% |

Peak travel, Fox 38 GRIP X2 with Float X2, stock 75 kg settings. The reference model is itself an estimate and has not been checked against a real bike. Changing rider stiffness from 1.5 to 5.5 Hz moves the square-edge fork result between 35% and 44%, and the Big Drop shock result between 74% and 90%. The direction is reliable; the exact figures are not.

- **Peak g:** the app shows 13–15 g on the Big Drop. That treats rider and frame as one block. In the reference model the rider sees 3–4 g and the light frame sees far more. The card should say which it means.
- **Coupling between ends:** closing fork compression damping changed shock stroke by up to 2 points on Square-Edge Hits. Closing shock rebound changed fork stroke by a similar amount.

### Speeds against recorded riding

Peak speeds are realistic, so the damper is working in the right range.

| Shaft speed | App | Recorded |
| --- | --- | --- |
| Fork, peak compression | 1.8–5.6 m/s | 2–8 m/s, usually 3–5 ([suspension tuner](https://www.vitalmtb.com/forums/hub/suspension-data-acquisition)) |
| Fork, peak rebound | 0.9–2.5 m/s | 1.5–2.5 m/s (same tuner) |
| Shock, peak rebound | 0.4–1.0 m/s | 1.0–1.8 m/s (same tuner) |
| Fork, fastest 5% of compression | 892% of stroke/s | 568% ([BYB, one descent](https://bybtech.it/learn/compression-and-rebound-high-and-low-speed)) |
| Shock, fastest 5% of compression | 1,096% of stroke/s | 741% (same descent) |

The first three rows cover the impact courses; the last two are Mixed Enduro between 1 and 10 s. Course differences alone could explain much of that gap.

### PHY-05: terrain input

- **Square edges:** the app rounds each edge so that fork speeds land in a target range. A rigid 29-inch wheel meeting the same true steps rises at 7.2 m/s, against 3.8 m/s in the app. With the true step, peak travel rises from 71% to 78% at the fork and from 84% to 91% at the shock. This partly offsets PHY-02, so the two should be fixed together.
- **Braking bumps:** the wheel cannot reach the bottom of the gaps, so its real path is 31 mm high, not 38 mm. The effect is small, at 3 points of fork travel.

### PHY-11: low-speed compression in berms

Closing it changes berm dive by 1 point on the fork and 0.3 on the Float X2. This is expected physics. The berm loads the bike over 1.4 s, far slower than its 2 Hz bounce, so the spring carries almost all of it. A sharper compression, lasting 0.2–0.4 s, would show the dial’s real effect. I recommend changing the test in #47 rather than adding damping.

## What cannot be validated from public data

I found no usable public measurements for these, so the app’s values remain estimates:

- Force against speed for the GRIP2, GRIP X2, Float X2 or Super Deluxe Coil, at any click setting.
- Hydraulic bottom-out force at each of the five positions.
- Internal air volumes of the Fox 38 and Float X2. Matching sag alone does not prove them.
- Bump stop stiffness, and seal or bushing friction for these models.
- Tyre damping for the simulated tyres. A [published impact study](https://www.academia.edu/122905439/Radial_Stiffness_and_Damping_of_Mountain_Bike_Tires_Subject_to_Impact_Determined_Using_the_Coefficient_of_Restitution) gives 2–5% of critical. The app’s front value is about 5% on the same kind of basis, so it is plausible.
- Exact pivot positions for the named frames.

The best way to settle most of these is a dyno sheet for each damper and one logged descent with fork and shock sensors.

## Recommended order of work

1. **Build the full-bike solver (PHY-01, PHY-02).** Do both together. Both ends without a moving rider would remove the frozen end but still overstate impacts.
2. **Match a real frame (PHY-03).** Either fit pivots to one bike’s published curve, or rename the current linkage as a generic design.
3. **Correct the inputs (PHY-05, PHY-06, PHY-07, PHY-08).** These are small changes, but the damper and bottom-out settings will need retuning after step 1.
4. **Add braking and pedalling forces (PHY-04).** This needs the full-bike solver first.
5. **Tidy the remainder (PHY-09, PHY-10, PHY-11).**

Until step 1 is done, the app is best described as a single-end tuning demonstrator. Comparisons between two settings are more trustworthy than absolute travel, g or bottom-out counts.

## Method and limits

I read the specification, physics code and earlier audit, then ran the app’s physics directly outside the browser. No simulator code was changed. The check scripts are in [physics-review-scripts](./physics-review-scripts/README.md).

The reference model has six motions: frame height and pitch, rider height and pitch, and two wheels. With the rider fixed and the mass set so the ends are independent, it reproduces the app. Its rider values are my estimates: 74 kg on legs and arms at 2.75 Hz with 35% damping, 8 kg·m² rider pitch inertia and 0.9 kg·m² frame pitch inertia. It uses small angles and leaves out steering, braking and pedalling forces.

I read some sources only through an automated page reader, including the Fox manuals, so check click and pressure values against the originals before changing code. Two relevant papers, Wang and Hull’s rider model and Redfield’s large-motion model, could not be opened and are not relied on.
