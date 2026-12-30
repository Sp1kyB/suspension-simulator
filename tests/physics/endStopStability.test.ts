/// <reference types="vite/client" />
import { describe, expect, it } from 'vitest';
import decisionsDoc from '../../docs/DECISIONS_AND_RISKS.md?raw';
import planDoc from '../../docs/implementation_plan.md?raw';
import endStopSource from '../../src/physics/components/endStopsAndFriction.ts?raw';
import solverSource from '../../src/physics/solvers/quarterBikeSolver.ts?raw';
import {
  evaluateEndStopForce,
  evaluateEndStopPotentialEnergy,
} from '../../src/physics/components';
import {
  GRAVITY_MPS2,
  SUSPENSION_MODELS,
  getDefaultTuningForPlatform,
} from '../../src/physics/constants/oemSpecs';
import {
  BASE_PHYSICS_DT_S,
  QuarterBikeSolver,
  runTrailSimulation,
  solveUnloadedTopOutStroke,
} from '../../src/physics/solvers';
import type {
  DamperVariantId,
  HboPosition,
  SuspensionPlatformId,
  SuspensionTuningParams,
  TrailScenarioId,
} from '../../src/types/contracts';

const VARIANTS: readonly (readonly [SuspensionPlatformId, DamperVariantId])[] = [
  ['fox38', 'grip2'],
  ['fox38', 'gripX2'],
  ['floatX2', 'floatX2TwinTube'],
  ['superDeluxeCoil', 'rc2t'],
];

const DROP_HEIGHT_M = 2.0;
const T_IMPACT_S = Math.sqrt((2 * DROP_HEIGHT_M) / GRAVITY_MPS2);

interface DropResult {
  readonly minStroke_m: number;
  readonly maxStroke_m: number;
  /** Largest rise of mechanical energy above its running post-impact minimum [J]. */
  readonly maxEnergyRise_J: number;
}

function runFlatDrop(tuning: SuspensionTuningParams, duration_s: number): DropResult {
  const solver = new QuarterBikeSolver(tuning, { terrainMode: 'flatZero' });
  const topOut_m = solver.kinematics.solveWheelTravelFromStroke(solveUnloadedTopOutStroke(tuning));
  solver.setState(DROP_HEIGHT_M - topOut_m, 0, DROP_HEIGHT_M, 0, 0);

  let minStroke_m = Infinity;
  let maxStroke_m = -Infinity;
  let minEnergy_J = Infinity;
  let maxEnergyRise_J = 0;
  const steps = Math.round(duration_s / BASE_PHYSICS_DT_S);
  for (let i = 0; i < steps; i++) {
    solver.stepRK4(i * BASE_PHYSICS_DT_S, BASE_PHYSICS_DT_S);
    const st = solver.getState();
    const stroke_m = solver.kinematics.solveFromWheelCompression(
      st[2]! - st[0]!,
      0,
      false,
    ).stroke_m;
    minStroke_m = Math.min(minStroke_m, stroke_m);
    maxStroke_m = Math.max(maxStroke_m, stroke_m);
    if (solver.getTime_s() >= T_IMPACT_S - 0.002) {
      const energy_J = solver.computeMechanicalEnergy_J(0);
      maxEnergyRise_J = Math.max(maxEnergyRise_J, energy_J - minEnergy_J);
      minEnergy_J = Math.min(minEnergy_J, energy_J);
    }
  }
  return { minStroke_m, maxStroke_m, maxEnergyRise_J };
}

/** Every independent 0% / 100% combination of spring, volume and damper dials. */
function buildDialCorners(
  platformId: SuspensionPlatformId,
  damperVariantId: DamperVariantId,
): SuspensionTuningParams[] {
  const model = SUSPENSION_MODELS[platformId];
  const damper = model.dampers[damperVariantId]!;
  const spring = model.spring;
  const springs: Partial<SuspensionTuningParams>[] =
    spring.type === 'air'
      ? [spring.minPsi, spring.maxPsi].flatMap((airPsi) =>
          [spring.minTokens, spring.maxTokens].map((volumeTokens) => ({ airPsi, volumeTokens })),
        )
      : [spring.availableRates_lbIn[0]!, spring.availableRates_lbIn.at(-1)!].flatMap(
          (coilRate_lbIn) =>
            [spring.minPreloadTurns, spring.maxPreloadTurns].map((coilPreloadTurns) => ({
              coilRate_lbIn,
              coilPreloadTurns,
            })),
        );
  const lastDial: Partial<SuspensionTuningParams>[] = damper.hsr
    ? [0, damper.hsr.maxClicksOut].map((hsrClicksOut) => ({ hsrClicksOut }))
    : ([1, 5] as HboPosition[]).map((hboPosition) => ({ hboPosition }));

  const corners: SuspensionTuningParams[] = [];
  for (const riderMass_kg of [54, 75, 115]) {
    const base = getDefaultTuningForPlatform(platformId, riderMass_kg, damperVariantId);
    for (const s of springs)
      for (const lscClicksOut of [0, damper.lsc.maxClicksOut])
        for (const hscClicksOut of [0, damper.hsc.maxClicksOut])
          for (const lsrClicksOut of [0, damper.lsr.maxClicksOut])
            for (const d of lastDial)
              corners.push({ ...base, ...s, lscClicksOut, hscClicksOut, lsrClicksOut, ...d });
  }
  return corners;
}

describe('ISS-002 / ISS-003 — end-stop impacts stay finite and passive', () => {
  it('survives Fox 38 GRIP X2, 115 kg, 50 PSI, 0 tokens, LSR closed, 2.0 m drop', () => {
    const tuning: SuspensionTuningParams = {
      ...getDefaultTuningForPlatform('fox38', 115, 'gripX2'),
      airPsi: 50,
      volumeTokens: 0,
      lscClicksOut: 18,
      hscClicksOut: 8,
      lsrClicksOut: 0,
      hsrClicksOut: 8,
    };
    const r = runFlatDrop(tuning, 2.5);
    expect(r.minStroke_m).toBeGreaterThanOrEqual(-0.005);
    expect(r.maxStroke_m).toBeLessThanOrEqual(0.172);
    expect(r.maxEnergyRise_J).toBeLessThan(0.01);
  });

  for (const [platformId, variantId] of VARIANTS) {
    it(`${platformId}/${variantId}: no dial/mass corner gains energy after impact or leaves the travel envelope`, () => {
      const sMax = SUSPENSION_MODELS[platformId].maxStroke_m;
      const violations: string[] = [];
      for (const tuning of buildDialCorners(platformId, variantId)) {
        try {
          const r = runFlatDrop(tuning, 1.4);
          if (
            !(r.maxEnergyRise_J < 0.01) ||
            !(r.minStroke_m >= -0.005) ||
            !(r.maxStroke_m <= sMax + 0.002)
          ) {
            violations.push(`${JSON.stringify(tuning)} -> ${JSON.stringify(r)}`);
          }
        } catch (err) {
          violations.push(`${JSON.stringify(tuning)} -> ${String(err)}`);
        }
      }
      expect(violations).toEqual([]);
    }, 30_000);
  }
});

describe('ISS-004 — bumper, not backstop, arrests default hits', () => {
  for (const [platformId, variantId] of VARIANTS) {
    it(`${platformId}/${variantId} at 75 kg stays within S_max on every scenario`, () => {
      const tuning = getDefaultTuningForPlatform(platformId, 75, variantId);
      const sMax_mm = SUSPENSION_MODELS[platformId].maxStroke_m * 1000;
      const scenarios: TrailScenarioId[] = [
        'brakingBumps',
        'squareEdgeHits',
        'bigDrop',
        'bermsGOuts',
        'mixedEnduro',
      ];
      for (const scenarioId of scenarios) {
        const { kpis } = runTrailSimulation(tuning, { scenarioId, riderSpeed_mps: 7.5 });
        // The backstop only acts above S_max, so this means it carried no load at all.
        expect(kpis.peakTravel_mm, scenarioId).toBeLessThanOrEqual(sMax_mm);
        expect(kpis.peakChassisAccG, scenarioId).toBeLessThan(25);
      }
    });
  }
});

describe('ISS-014 — convergence across rider mass and speed', () => {
  for (const [platformId, variantId] of VARIANTS) {
    it(`${platformId}/${variantId} matches 16-32 kHz references within < 1.0%`, () => {
      const cases: readonly (readonly [TrailScenarioId, number, number, number])[] = [
        // scenario, rider kg, speed m/s, reference kHz
        ['squareEdgeHits', 54, 10, 32],
        ['squareEdgeHits', 54, 12, 32],
        ['squareEdgeHits', 75, 7.5, 32],
        ['squareEdgeHits', 95, 7.5, 32],
        ['squareEdgeHits', 95, 12, 32],
        ['squareEdgeHits', 115, 10, 32],
        ['squareEdgeHits', 115, 12, 32],
        ['bigDrop', 54, 10, 16],
        ['bigDrop', 115, 7.5, 16],
      ];
      for (const [scenarioId, mass_kg, riderSpeed_mps, ref_kHz] of cases) {
        const tuning = getDefaultTuningForPlatform(platformId, mass_kg, variantId);
        const trail = { scenarioId, riderSpeed_mps };
        const run = runTrailSimulation(tuning, trail).kpis;
        const ref = runTrailSimulation(tuning, trail, {
          baseDt_s: BASE_PHYSICS_DT_S / ref_kHz,
          disableAdaptiveSubstepping: true,
        }).kpis;
        const label = `${scenarioId} ${mass_kg} kg ${riderSpeed_mps} m/s`;
        expect(Math.abs(run.peakTravel_mm / ref.peakTravel_mm - 1), label).toBeLessThan(0.01);
        expect(Math.abs(run.rmsChassisAccG / ref.rmsChassisAccG - 1), label).toBeLessThan(0.01);
      }
    }, 30_000);
  }
});

describe('ISS-054 — backstop and substep constants are bounded, tagged and logged', () => {
  it('bounds the elastic backstop force and keeps force consistent with stored energy', () => {
    for (const [platformId] of VARIANTS) {
      const { endStops, maxStroke_m } = SUSPENSION_MODELS[platformId];
      const limit_m = maxStroke_m + 0.002;
      const backstop_N =
        evaluateEndStopForce(limit_m, 0, endStops, maxStroke_m) -
        evaluateEndStopForce(limit_m, 0, endStops);
      expect(backstop_N).toBeGreaterThan(0);
      expect(backstop_N).toBeLessThanOrEqual(40_001);

      const h = 1e-7;
      for (const s of [-0.004, -0.001, maxStroke_m - 0.002, maxStroke_m + 0.001]) {
        const slope =
          (evaluateEndStopPotentialEnergy(s + h, endStops, maxStroke_m) -
            evaluateEndStopPotentialEnergy(s - h, endStops, maxStroke_m)) /
          (2 * h);
        const force = evaluateEndStopForce(s, 0, endStops, maxStroke_m);
        expect(Math.abs(slope / force - 1)).toBeLessThan(1e-4);
      }
    }
  });

  it('tags every constant [CALIBRATED ESTIMATE] in code and records it in both docs', () => {
    const constants: readonly (readonly [string, string])[] = [
      [endStopSource, 'BACKSTOP_K_N_M2'],
      [endStopSource, 'BACKSTOP_C_NS_M2'],
      [endStopSource, 'TOP_OUT_BACKSTOP_START_M'],
      [solverSource, 'STIFF_SUBSTEPS'],
      [solverSource, 'WALL_SUBSTEPS'],
      [solverSource, 'STIFF_TYRE_BAND_M'],
      [solverSource, 'STIFF_SHAFT_VEL_BAND_MPS'],
      [solverSource, 'STIFF_STROKE_LOW_FRACTION'],
      [solverSource, 'STIFF_STROKE_HIGH_FRACTION'],
    ];
    for (const [source, name] of constants) {
      const lines = source.split('\n');
      const idx = lines.findIndex((l) => l.startsWith(`export const ${name} =`));
      expect(idx, name).toBeGreaterThan(0);
      expect(lines[idx - 1], name).toContain('[CALIBRATED ESTIMATE]');
      expect(decisionsDoc.includes(name), `decisionsDoc: ${name}`).toBe(true);
      expect(planDoc.includes(name), `planDoc: ${name}`).toBe(true);
    }
    // No numeric constant may sit in the end-stop module outside the list above.
    const declared = endStopSource.match(/^(?:export )?const [A-Z_0-9]+ =/gm) ?? [];
    expect(declared).toHaveLength(3);
  });
});
