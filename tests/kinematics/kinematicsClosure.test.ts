import { describe, expect, it } from 'vitest';
import { FRAME_GEOMETRIES, getFrameGeometry } from '../../src/physics/constants/frameGeometry';
import {
  GRAVITY_MPS2,
  M_PER_MM,
  SUSPENSION_MODELS,
  computeSprungMass_kg,
} from '../../src/physics/constants/oemSpecs';
import {
  HORST_LINK_LUTS,
  HORST_LUT_NODE_COUNT,
  getHorstLinkLut,
  measureHorstLinkClosureErrorMm,
  solveHorstLinkAtRockerAngle,
  solveHorstLinkFromStrokeExact,
} from '../../src/physics/kinematics/horstLinkSolver';
import {
  createDirectBenchKinematicsAdapter,
  createForkKinematicsAdapter,
  createKinematicsAdapter,
  createKinematicsAdapterForPlatform,
  createRearHorstLinkKinematicsAdapter,
} from '../../src/physics/kinematics/kinematicsAdapter';
import { solveStaticSag } from '../../src/physics/solvers';
import { getDefaultTuningForPlatform } from '../../src/data/models';
import type { WheelSetupId } from '../../src/types/contracts';

const WHEEL_SETUPS = Object.keys(FRAME_GEOMETRIES) as WheelSetupId[];
const SAMPLE_POINTS = 1000;
const CLOSURE_TOLERANCE_MM = 1e-6;

describe('Gate 3b — Closed-Form 4-Bar Horst-Link Kinematics & 512-Node Hermite LUT (M2-02)', () => {
  it('pre-tabulates 512-node Cubic-Hermite LUTs for every configured WheelSetupId profile', () => {
    expect(WHEEL_SETUPS).toEqual(['29er', 'mullet', '27.5']);
    for (const setup of WHEEL_SETUPS) {
      const lut = getHorstLinkLut(setup);
      expect(lut).toBe(HORST_LINK_LUTS[setup]);
      expect(lut.nodeCount).toBe(HORST_LUT_NODE_COUNT);
      expect(lut.nodeCount).toBe(512);
      expect(lut.wheelSetup).toBe(setup);
    }
  });

  it.each(WHEEL_SETUPS)(
    '[%s] achieves < 1e-6 mm pin-to-pin closure, 230.000 -> 165.000 mm eye-to-eye, and monotonic LR across 1,000 points (0-100%% travel)',
    (wheelSetup) => {
      const geom = getFrameGeometry(wheelSetup);
      const adapter = createRearHorstLinkKinematicsAdapter(wheelSetup);
      const maxStroke_mm = geom.shockMaxStroke_mm; // 65.0 mm

      // Verify unloaded BB height datum = rearWheelRadius - pAxle0.y === 344.0 mm
      expect(geom.rearWheelRadius_mm - geom.pAxle0.y).toBeCloseTo(geom.bbHeight_mm, 9);

      let maxExactPinError_mm = 0;
      let maxLutPinError_mm = 0;
      let maxLutStrokeRoundTripError_mm = 0;
      let maxLutWheelTravelClosureError_mm = 0;
      let maxEyeToEyeStrokeError_mm = 0;

      const leverageRatios: number[] = [];
      let eyeToEyeStart_mm = 0;
      let eyeToEyeEnd_mm = 0;

      for (let i = 0; i < SAMPLE_POINTS; i++) {
        const travelFrac = i / (SAMPLE_POINTS - 1); // 0.0 -> 1.0 inclusive
        const targetStroke_mm = travelFrac * maxStroke_mm;
        const targetStroke_m = targetStroke_mm * M_PER_MM;

        // 1. Exact closed-form state at targetStroke_mm
        const exact = solveHorstLinkFromStrokeExact(targetStroke_mm, geom);
        const exactPinErr = measureHorstLinkClosureErrorMm(exact.pivots_mm, geom);
        maxExactPinError_mm = Math.max(maxExactPinError_mm, exactPinErr);

        // 2. Inverse 512-node Hermite LUT (stroke -> deltaZw) + Forward 512-node Hermite LUT (deltaZw -> stroke, LR, pivots)
        const wheelTravel_m = adapter.solveWheelTravelFromStroke(targetStroke_m);
        const evalRes = adapter.solveFromWheelCompression(wheelTravel_m, 1.25, true);
        expect(evalRes.pivots2D_mm).toBeDefined();
        const pivots = evalRes.pivots2D_mm!;

        const lutPinErr = measureHorstLinkClosureErrorMm(pivots, geom);
        maxLutPinError_mm = Math.max(maxLutPinError_mm, lutPinErr);

        const recoveredStroke_mm = evalRes.stroke_m / M_PER_MM;
        const strokeRoundTripErr = Math.abs(recoveredStroke_mm - targetStroke_mm);
        maxLutStrokeRoundTripError_mm = Math.max(
          maxLutStrokeRoundTripError_mm,
          strokeRoundTripErr,
        );

        // Verify reconstructed rear axle Y matches input wheelTravel_m to < 1e-6 mm
        const reconstructedWheelTravel_mm = pivots.axle.y - geom.pAxle0.y;
        const wheelTravelErr = Math.abs(reconstructedWheelTravel_mm - wheelTravel_m / M_PER_MM);
        maxLutWheelTravelClosureError_mm = Math.max(
          maxLutWheelTravelClosureError_mm,
          wheelTravelErr,
        );

        // Verify shock eye-to-eye closure |P_su - P_sl| vs (lShock0 - stroke)
        const eyeToEye_mm = Math.hypot(
          pivots.shockUpper.x - pivots.shockLower.x,
          pivots.shockUpper.y - pivots.shockLower.y,
        );
        const expectedEyeToEye_mm = geom.derived.lShock0_mm - targetStroke_mm;
        maxEyeToEyeStrokeError_mm = Math.max(
          maxEyeToEyeStrokeError_mm,
          Math.abs(eyeToEye_mm - expectedEyeToEye_mm),
        );

        if (i === 0) {
          eyeToEyeStart_mm = eyeToEye_mm;
        }
        if (i === SAMPLE_POINTS - 1) {
          eyeToEyeEnd_mm = eyeToEye_mm;
        }

        leverageRatios.push(evalRes.motionRatio);
      }

      // Pin-to-pin rigid-body detachment & LUT round-trip tolerances (< 1e-6 mm required; actual ~1e-11..1e-13 mm)
      expect(maxExactPinError_mm).toBeLessThan(CLOSURE_TOLERANCE_MM);
      expect(maxLutPinError_mm).toBeLessThan(CLOSURE_TOLERANCE_MM);
      expect(maxLutStrokeRoundTripError_mm).toBeLessThan(CLOSURE_TOLERANCE_MM);
      expect(maxLutWheelTravelClosureError_mm).toBeLessThan(CLOSURE_TOLERANCE_MM);
      expect(maxEyeToEyeStrokeError_mm).toBeLessThan(CLOSURE_TOLERANCE_MM);

      // Eye-to-eye closure: 230.000 mm -> 165.000 mm (exact 65.000000 mm stroke compression)
      expect(eyeToEyeStart_mm).toBeCloseTo(230.0, 5);
      expect(eyeToEyeEnd_mm).toBeCloseTo(165.0, 5);
      expect(Math.abs(eyeToEyeStart_mm - eyeToEyeEnd_mm - 65.0)).toBeLessThan(
        CLOSURE_TOLERANCE_MM,
      );

      // Strictly monotonic progressive leverage ratio: 2.80 ± 0.02 -> 2.21 ± 0.02 (Gate 3b)
      const lrStart = leverageRatios[0]!;
      const lrEnd = leverageRatios[leverageRatios.length - 1]!;
      expect(Math.abs(lrStart - 2.8)).toBeLessThanOrEqual(0.02);
      expect(Math.abs(lrEnd - 2.21)).toBeLessThanOrEqual(0.02);

      for (let i = 0; i < leverageRatios.length - 1; i++) {
        expect(leverageRatios[i]!).toBeGreaterThan(leverageRatios[i + 1]!);
      }
    },
  );

  it('matches all pre-verified 29er specification checkpoints from implementation_plan.md §2.7', () => {
    const checkpoints = [
      { stroke_mm: 0.0, eye_mm: 230.0, zw_mm: 0.0, lr: 2.804 },
      { stroke_mm: 19.5, eye_mm: 210.5, zw_mm: 52.92, lr: 2.607 },
      { stroke_mm: 32.5, eye_mm: 197.5, zw_mm: 85.9, lr: 2.467 },
      { stroke_mm: 52.0, eye_mm: 178.0, zw_mm: 132.22, lr: 2.294 },
      { stroke_mm: 65.0, eye_mm: 165.0, zw_mm: 161.48, lr: 2.217 },
    ] as const;

    const lut = getHorstLinkLut('29er');

    for (const cp of checkpoints) {
      const exact = solveHorstLinkFromStrokeExact(cp.stroke_mm, '29er');
      const lutSample = lut.evaluateFromStrokeMm(cp.stroke_mm);

      expect(exact.eyeToEye_mm).toBeCloseTo(cp.eye_mm, 3);
      expect(Math.abs(exact.wheelTravel_mm - cp.zw_mm)).toBeLessThan(0.05);
      expect(Math.abs(exact.leverageRatio - cp.lr)).toBeLessThan(2e-3);

      expect(Math.abs(lutSample.wheelTravel_mm - exact.wheelTravel_mm)).toBeLessThan(
        CLOSURE_TOLERANCE_MM,
      );
      expect(Math.abs(lutSample.leverageRatio - exact.leverageRatio)).toBeLessThan(1e-7);
    }

    // Bottom-out rocker angle check: s = 65.000 mm reached at deltaTheta_r ≈ -1.00715 rad
    const bottomOut = solveHorstLinkFromStrokeExact(65.0, '29er');
    expect(bottomOut.rockerAngle_rad).toBeCloseTo(-1.00715, 4);
  });

  it('matches exact analytical 1st and 2nd derivatives against central finite differences', () => {
    const h = 1e-6;
    for (const setup of WHEEL_SETUPS) {
      for (const theta of [-0.05, -0.35, -0.7, -1.0]) {
        const mid = solveHorstLinkAtRockerAngle(theta, setup);
        const plus = solveHorstLinkAtRockerAngle(theta + h, setup);
        const minus = solveHorstLinkAtRockerAngle(theta - h, setup);

        const fdDzDtheta = (plus.wheelTravel_mm - minus.wheelTravel_mm) / (2 * h);
        const fdDsDtheta = (plus.stroke_mm - minus.stroke_mm) / (2 * h);
        const fdDlrDtheta = (plus.leverageRatio - minus.leverageRatio) / (2 * h);

        expect(mid.dWheelTravel_dTheta_mmPerRad).toBeCloseTo(fdDzDtheta, 7);
        expect(mid.dStroke_dTheta_mmPerRad).toBeCloseTo(fdDsDtheta, 7);
        expect(mid.leverageRatio).toBeCloseTo(fdDzDtheta / fdDsDtheta, 8);
        expect(mid.dLeverageRatio_dTheta_perRad).toBeCloseTo(fdDlrDtheta, 7);
      }
    }
  });
});

describe('Kinematics Adapters — 1:1 Bench, 63.9° Fork Virtual-Work & 4-Bar Rear (M2-02)', () => {
  it('1:1 Direct Bench adapter preserves identity stroke, velocity, force, and zero bushing load', () => {
    const bench = createDirectBenchKinematicsAdapter('rear', '29er');
    const res = bench.solveFromWheelCompression(0.042, -1.35);

    expect(res.stroke_m).toBe(0.042);
    expect(res.shaftVel_mps).toBe(-1.35);
    expect(res.motionRatio).toBe(1.0);
    expect(res.rockerAngle_rad).toBe(0.0);
    expect(res.pivots2D_mm).toBeUndefined();

    expect(bench.solveWheelTravelFromStroke(0.042)).toBe(0.042);
    expect(bench.projectShaftForceToWheel(850, res.motionRatio)).toBe(850);
    expect(bench.projectWheelForceToShaft(850, res.motionRatio)).toBe(850);
    expect(bench.computeBushingNormalLoad(1200, 0.05, -300)).toBe(0.0);
  });

  it('63.9° Fork adapter satisfies sin(HTA) motion ratio, virtual-work power invariance, and PTFE bushing normal load', () => {
    const fork = createForkKinematicsAdapter('29er');
    const expectedSin = Math.sin((63.9 * Math.PI) / 180);
    const expectedCos = Math.cos((63.9 * Math.PI) / 180);

    expect(fork.sinHta).toBeCloseTo(expectedSin, 12);
    expect(fork.sinHta).toBeCloseTo(0.89803, 5);

    // 170.0 mm axial fork stroke corresponds to ~152.665 mm (152.7 mm) vertical axle travel (§2.2)
    const maxVerticalTravel_m = fork.solveWheelTravelFromStroke(0.17);
    expect(maxVerticalTravel_m * 1000).toBeCloseTo(152.6647, 3);
    expect(fork.solveAxleForwardRollFromStroke(0.17) * 1000).toBeCloseTo(170 * expectedCos, 9);

    const deltaZwVel_mps = 2.4;
    const kin = fork.solveFromWheelCompression(maxVerticalTravel_m, deltaZwVel_mps);
    expect(kin.stroke_m).toBeCloseTo(0.17, 12);
    expect(kin.motionRatio).toBeCloseTo(expectedSin, 12);
    expect(kin.shaftVel_mps).toBeCloseTo(deltaZwVel_mps / expectedSin, 12);

    // Virtual-work mechanical power invariance: F_wheel * v_wheel === F_shaft * v_shaft
    const shaftForce_N = 920.0;
    const wheelForce_N = fork.projectShaftForceToWheel(shaftForce_N, kin.motionRatio);
    expect(wheelForce_N).toBeCloseTo(shaftForce_N / expectedSin, 10);
    expect(wheelForce_N * deltaZwVel_mps).toBeCloseTo(shaftForce_N * kin.shaftVel_mps, 10);

    // Static equilibrium invariance: F_shaft(s_sag, 0) = m_s,f * g_0 * sin(HTA)
    const sprungMassFront_kg = 32.81;
    const staticWheelLoad_N = sprungMassFront_kg * GRAVITY_MPS2;
    expect(fork.projectWheelForceToShaft(staticWheelLoad_N, kin.motionRatio)).toBeCloseTo(
      sprungMassFront_kg * GRAVITY_MPS2 * expectedSin,
      10,
    );

    // Cantilever on two bushings: N_bush = F_across * (1 + 2a/b), a = 0.24 at every stroke (#160), b = 0.14 (#96)
    expect(fork.computeBushingNormalLoad(1500, 0.05)).toBeCloseTo(
      1500 * expectedCos * (1 + (2 * 0.24) / 0.14),
      9,
    );
    expect(fork.computeBushingNormalLoad(0, 0.05)).toBe(0);
  });

  it('fork bushing drag at rest is 30-40 N, constant with stroke and includes the brake force (#96, #160)', () => {
    const fork = createForkKinematicsAdapter('29er');
    const { endStops } = SUSPENSION_MODELS.fox38;
    const tuning = getDefaultTuningForPlatform('fox38', 75, 'gripX2');
    const sag = solveStaticSag(tuning);
    const wheelLoad_N = computeSprungMass_kg('front', 75, '29er') * GRAVITY_MPS2 + 3.85 * GRAVITY_MPS2;
    const atRest_N =
      endStops.bushingMu * fork.computeBushingNormalLoad(wheelLoad_N, sag.staticSag_m);
    expect(atRest_N).toBeGreaterThan(30);
    expect(atRest_N).toBeLessThan(40);

    // The bushings ride in the lowers of a right-side-up fork, a fixed distance above the axle
    const atTopOut_N = fork.computeBushingNormalLoad(1000, 0);
    for (let s_m = 0; s_m <= 0.17; s_m += 0.01) {
      expect(fork.computeBushingNormalLoad(1000, s_m)).toBe(atTopOut_N);
    }

    // Braking at the patch: load across the fork plus the couple X * R_w about the lower bushing
    const across_N = 400 * fork.cosHta - 250 * fork.sinHta;
    const upper_N = (across_N * 0.24 - 250 * 0.372) / 0.14;
    expect(fork.computeBushingNormalLoad(400, 0.05, -250)).toBeCloseTo(
      Math.abs(upper_N) + Math.abs(across_N + upper_N),
      9,
    );
    expect(fork.computeBushingNormalLoad(400, 0.05, -250)).toBeGreaterThan(
      fork.computeBushingNormalLoad(400, 0.05),
    );
  });

  it('4-Bar Rear adapter satisfies virtual-work power invariance, scalar mode, platform factory, and NaN-free over-travel extrapolation', () => {
    const fox38InFrame = createKinematicsAdapterForPlatform('fox38', 'inFrame', 'mullet');
    expect(fox38InFrame.end).toBe('front');
    expect(fox38InFrame.rigMode).toBe('inFrame');

    const coilBench = createKinematicsAdapterForPlatform(
      'superDeluxeCoil',
      'directBench',
      'mullet',
    );
    expect(coilBench.rigMode).toBe('directBench');
    expect(coilBench.solveFromWheelCompression(0.03, 0.5).motionRatio).toBe(1.0);

    for (const setup of WHEEL_SETUPS) {
      const rear = createKinematicsAdapter({ end: 'rear', rigMode: 'inFrame', wheelSetup: setup });
      const deltaZwVel_mps = -1.85;
      const kinScalar = rear.solveFromWheelCompression(0.085, deltaZwVel_mps, false);
      expect(kinScalar.pivots2D_mm).toBeUndefined();

      const shaftForce_N = 2400;
      const wheelForce_N = rear.projectShaftForceToWheel(shaftForce_N, kinScalar.motionRatio);
      // Virtual-work power balance: F_wheel * deltaZwVel === F_shaft * shaftVel
      expect(wheelForce_N * deltaZwVel_mps).toBeCloseTo(
        shaftForce_N * kinScalar.shaftVel_mps,
        10,
      );
      expect(rear.computeBushingNormalLoad(3000, 0.03)).toBe(0.0);

      // Extreme RK4 trial excursion safety (top-out -40 mm and over-bottom-out +220 mm): zero NaNs
      const extremeTopOut = rear.solveFromWheelCompression(-0.04, -4.0, true);
      const extremeBottomOut = rear.solveFromWheelCompression(0.22, 8.0, true);
      expect(Number.isFinite(extremeTopOut.stroke_m)).toBe(true);
      expect(Number.isFinite(extremeTopOut.shaftVel_mps)).toBe(true);
      expect(extremeTopOut.stroke_m).toBeLessThan(0);
      expect(measureHorstLinkClosureErrorMm(extremeTopOut.pivots2D_mm!, setup)).toBeLessThan(
        CLOSURE_TOLERANCE_MM,
      );

      expect(Number.isFinite(extremeBottomOut.stroke_m)).toBe(true);
      expect(Number.isFinite(extremeBottomOut.shaftVel_mps)).toBe(true);
      expect(extremeBottomOut.stroke_m).toBeGreaterThan(0.065);
      expect(measureHorstLinkClosureErrorMm(extremeBottomOut.pivots2D_mm!, setup)).toBeLessThan(
        CLOSURE_TOLERANCE_MM,
      );
    }
  });
});
