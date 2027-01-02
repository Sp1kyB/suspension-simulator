/**
 * EVOL Dual-Chamber Polytropic / Isothermal Air Spring + Volume Spacers (M2-03)
 * Pure TypeScript module — zero DOM, React, or Three.js imports.
 * Source of Truth: implementation_plan.md §2.5A
 */

import type { AirSpringSpec } from '../../types/contracts';
import {
  AIR_STROKE_CLAMP_FRACTION,
  ATMOSPHERIC_PRESSURE_PA,
  M2_PER_MM2,
  M3_PER_CC,
  M_PER_MM,
  PA_PER_PSI,
} from '../constants/oemSpecs';

/**
 * Half-width of the cubic smoothstep transfer-port dimple blend [m]. The blend spans
 * [s_eq, s_eq + 2 * half-width], entirely on the sealed side of the port (ISS-059). [CALIBRATED ESTIMATE]
 */
export const DIMPLE_BLEND_HALF_WIDTH_M = 0.0005;

/** Smallest chamber volume the gas law sees [m^3] = 1 cc, far below any real one (#165) [CALIBRATED ESTIMATE] */
const MIN_VOLUME_M3 = 1e-6;
const BLEND_ENERGY_INTERVALS = 16;
/** Cells of the tabulated sealed gas force: ~40 um each, so cubic interpolation errs by < 1e-11. */
const GAS_TABLE_CELLS = 4096;

export type AirGammaMode = 'static' | 'dynamic';

/**
 * Polytropic gas charge for one exponent: P * V^gamma of each connected volume.
 * `equalised` applies while the transfer port joins both chambers, `pos` / `neg` once it is sealed.
 */
interface GasCharge {
  readonly gamma: number;
  readonly equalised: number;
  readonly pos: number;
  readonly neg: number;
  /** Port-open minus sealed force at s_eq, added to the sealed branch and faded out by sag [N]. */
  readonly portGap_N: number;
  /** Constant force added to both branches; non-zero only for a sag inside the blend [N]. */
  shift_N: number;
}

export interface AirSpringModel {
  readonly spec: AirSpringSpec;
  readonly maxStroke_m: number;
  readonly maxGasStroke_m: number;
  readonly p0_Pa: number;
  readonly vPos0_m3: number;
  readonly vNeg0_m3: number;
  readonly vTot0_m3: number;
  readonly aPos_m2: number;
  readonly aNeg_m2: number;
  readonly aEff_m2: number;
  readonly sEq_m: number;
  /** Stroke at which the dynamic charge matches isothermal chamber pressures [m] (static sag). */
  readonly anchorStroke_m: number;
  /** Zero-allocation evaluation using isothermal (static) or polytropic (dynamic) exponent. */
  evaluate(stroke_m: number, gammaMode: AirGammaMode): number;
  /** Zero-allocation evaluation using an explicit thermodynamic exponent gamma. */
  evaluateWithGamma(stroke_m: number, gamma: number): number;
  /** Stored elastic potential energy relative to s = 0 [J] (for energy-conservation audits). */
  evaluatePotentialEnergy(stroke_m: number, gammaMode: AirGammaMode): number;
}

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

function smoothstep01(t: number): number {
  const x = clamp(t, 0, 1);
  return x * x * (3 - 2 * x);
}

/** V^-gamma for V > 0. Matches Math.pow to ~2e-15 relative at half the cost in the RK4 loop. */
function inversePower(volume_m3: number, gamma: number): number {
  return gamma === 1 ? 1 / volume_m3 : Math.exp(-gamma * Math.log(volume_m3));
}

/**
 * Create a precomputed, zero-allocation EVOL air spring model for RK4 stepping.
 *
 * `anchorStroke_m` is the stroke at which the gas has settled to ambient temperature (the static sag
 * stroke in a ridden bike). Each chamber's dynamic P * V^gamma is fixed there, so dynamic and
 * isothermal forces are identical at the anchor (§0.5, §2.5A). The default 0 anchors at top-out.
 */
export function createAirSpringModel(
  spec: AirSpringSpec,
  maxStroke_m: number,
  psi: number,
  volumeTokens: number,
  anchorStroke_m = 0,
): AirSpringModel {
  const clampedPsi = clamp(psi, spec.minPsi, spec.maxPsi);
  const clampedTokens = clamp(volumeTokens, spec.minTokens, spec.maxTokens);

  const p0_Pa = clampedPsi * PA_PER_PSI + ATMOSPHERIC_PRESSURE_PA;
  const vPos0_m3 = Math.max(
    MIN_VOLUME_M3,
    (spec.basePosVolume_cc - clampedTokens * spec.tokenVolume_cc) * M3_PER_CC,
  );
  const vNeg0_m3 = Math.max(MIN_VOLUME_M3, spec.initNegVolume_cc * M3_PER_CC);
  const vTot0_m3 = vPos0_m3 + vNeg0_m3;
  const aPos_m2 = spec.posArea_mm2 * M2_PER_MM2;
  const aNeg_m2 = spec.negArea_mm2 * M2_PER_MM2;
  const aEff_m2 = aPos_m2 - aNeg_m2;
  const sEq_m = spec.dimpleEqStroke_mm * M_PER_MM;
  // The gas law runs on past full stroke, where the end stops act, so its stiffness never cuts out (#165)
  const maxGasStroke_m = AIR_STROKE_CLAMP_FRACTION * maxStroke_m;
  const atmForce_N = ATMOSPHERIC_PRESSURE_PA * aEff_m2;
  // One-sided: at s_eq both branches agree and the sealed one is stiffer above it, so blending only
  // from s_eq upward keeps dF/ds > 0 across the port
  const blendLo_m = sEq_m;
  const blendHi_m = sEq_m + 2 * DIMPLE_BLEND_HALF_WIDTH_M;

  const posVolume = (s_m: number) => Math.max(MIN_VOLUME_M3, vPos0_m3 - aPos_m2 * s_m);
  const negVolume = (s_m: number) => Math.max(MIN_VOLUME_M3, vNeg0_m3 + aNeg_m2 * s_m);
  const totalVolume = (s_m: number) => Math.max(MIN_VOLUME_M3, vTot0_m3 - aEff_m2 * s_m);

  // Isothermal chamber pressures at the anchor
  const sA_m = clamp(anchorStroke_m, 0, maxGasStroke_m);
  const pEqStatic_Pa = (p0_Pa * vTot0_m3) / totalVolume(sEq_m);
  const pEqualAnchor_Pa = (p0_Pa * vTot0_m3) / totalVolume(sA_m);
  const pPosAnchor_Pa = (pEqStatic_Pa * posVolume(sEq_m)) / posVolume(sA_m);
  const pNegAnchor_Pa = (pEqStatic_Pa * negVolume(sEq_m)) / negVolume(sA_m);

  function createCharge(gamma: number): GasCharge {
    let equalised = pEqualAnchor_Pa * Math.pow(totalVolume(sA_m), gamma);
    let pos = pPosAnchor_Pa * Math.pow(posVolume(sA_m), gamma);
    let neg = pNegAnchor_Pa * Math.pow(negVolume(sA_m), gamma);
    let portGap_N = 0;
    if (sA_m <= sEq_m) {
      // Anchored with the port open: both chambers seal at the common port pressure
      const pSeal_Pa = equalised * Math.pow(totalVolume(sEq_m), -gamma);
      pos = pSeal_Pa * Math.pow(posVolume(sEq_m), gamma);
      neg = pSeal_Pa * Math.pow(negVolume(sEq_m), gamma);
    } else {
      // Anchored sealed: extending past the port mixes both chambers at constant internal energy
      const pPos_Pa = pos * Math.pow(posVolume(sEq_m), -gamma);
      const pNeg_Pa = neg * Math.pow(negVolume(sEq_m), -gamma);
      const pMix_Pa =
        (pPos_Pa * posVolume(sEq_m) + pNeg_Pa * negVolume(sEq_m)) / totalVolume(sEq_m);
      equalised = pMix_Pa * Math.pow(totalVolume(sEq_m), gamma);
      // A dynamic charge anchored at sag reaches the port colder on the sealed side, which would be a
      // downward force step (tens of newtons). The sealed branch is raised to meet the port-open one
      // at s_eq and eased back to its own law by sag. The easing slope is far below the gas
      // stiffness, so top-out force, sag force and everything beyond sag are unchanged.
      portGap_N =
        pMix_Pa * aEff_m2 - (pPos_Pa * aPos_m2 - pNeg_Pa * aNeg_m2);
    }
    return { gamma, equalised, pos, neg, portGap_N, shift_N: 0 };
  }

  function equalisedForce(s_m: number, c: GasCharge): number {
    return (
      c.equalised * inversePower(totalVolume(s_m), c.gamma) * aEff_m2 - atmForce_N + c.shift_N
    );
  }

  /** Force of both sealed chambers, without `portCorrection`. */
  function sealedGasForce(s_m: number, c: GasCharge): number {
    return (
      c.pos * inversePower(posVolume(s_m), c.gamma) * aPos_m2 -
      c.neg * inversePower(negVolume(s_m), c.gamma) * aNeg_m2 -
      atmForce_N +
      c.shift_N
    );
  }

  function sealedForce(s_m: number, c: GasCharge): number {
    return sealedGasForce(s_m, c) + portCorrection(s_m, c);
  }

  /** `portGap_N` at s_eq, falling smoothly to zero at the anchor (static sag). */
  function portCorrection(s_m: number, c: GasCharge): number {
    if (c.portGap_N === 0 || s_m >= sA_m) return 0;
    return c.portGap_N * (1 - smoothstep01((s_m - sEq_m) / (sA_m - sEq_m)));
  }

  /** Integral of `portCorrection` from blendHi_m to s_m [J]. */
  function portCorrectionEnergy(s_m: number, c: GasCharge): number {
    const end_m = Math.min(s_m, sA_m);
    if (c.portGap_N === 0 || end_m <= blendHi_m) return 0;
    const length_m = sA_m - sEq_m;
    // Antiderivative of 1 - smoothstep(t)
    const integral = (t: number) => t - t * t * t + 0.5 * t * t * t * t;
    const from = integral((blendHi_m - sEq_m) / length_m);
    return c.portGap_N * length_m * (integral((end_m - sEq_m) / length_m) - from);
  }

  /** Axial force [N] (+F resists compression); constant outside [0, maxGasStroke_m]. */
  function forceFromCharge(stroke_m: number, c: GasCharge): number {
    const sG = clamp(stroke_m, 0, maxGasStroke_m);
    if (sG <= blendLo_m) return equalisedForce(sG, c);
    if (sG >= blendHi_m) return sealedForce(sG, c);
    // Cubic smoothstep blend over [s_eq, s_eq + 1 mm] for C^1 stiffness continuity
    const w = smoothstep01((sG - blendLo_m) / (2 * DIMPLE_BLEND_HALF_WIDTH_M));
    return equalisedForce(sG, c) * (1 - w) + sealedForce(sG, c) * w;
  }

  const staticCharge = createCharge(spec.gammaStatic);

  /** A charge that reproduces the isothermal force at the anchor, even for a sag inside the blend. */
  function createAnchoredCharge(gamma: number): GasCharge {
    const charge = createCharge(gamma);
    if (sA_m > blendLo_m && sA_m < blendHi_m) {
      const error_N = forceFromCharge(sA_m, charge) - forceFromCharge(sA_m, staticCharge);
      charge.shift_N -= error_N;
    }
    return charge;
  }
  const dynamicCharge = createAnchoredCharge(spec.gammaDynamic);

  function evaluateWithGamma(stroke_m: number, gamma: number): number {
    const charge =
      gamma === spec.gammaStatic
        ? staticCharge
        : gamma === spec.gammaDynamic
          ? dynamicCharge
          : createAnchoredCharge(gamma);
    return forceFromCharge(stroke_m, charge);
  }

  // Nearly every RK4 stage lands in the sealed dynamic branch, whose two powers were the largest
  // single cost of a run (#105). It is read from a cubic Hermite table, filled on first use.
  const cell_m = (maxGasStroke_m - blendHi_m) / GAS_TABLE_CELLS;
  const cellsPerM = 1 / cell_m;
  let gasTable: Float64Array | null = null;

  /** Force [N] and its slope times the cell length [N], interleaved per node over the sealed range. */
  function tabulateSealedGasForce(c: GasCharge): Float64Array {
    const table = new Float64Array(2 * (GAS_TABLE_CELLS + 1));
    for (let i = 0; i <= GAS_TABLE_CELLS; i++) {
      const s_m = blendHi_m + i * cell_m;
      const vPos_m3 = posVolume(s_m);
      const vNeg_m3 = negVolume(s_m);
      const posStiffness = (c.pos * inversePower(vPos_m3, c.gamma) * aPos_m2 * aPos_m2) / vPos_m3;
      const negStiffness = (c.neg * inversePower(vNeg_m3, c.gamma) * aNeg_m2 * aNeg_m2) / vNeg_m3;
      table[2 * i] = sealedGasForce(s_m, c);
      table[2 * i + 1] = c.gamma * (posStiffness + negStiffness) * cell_m;
    }
    return table;
  }

  function evaluateDynamic(stroke_m: number): number {
    const sG = clamp(stroke_m, 0, maxGasStroke_m);
    if (sG < blendHi_m) return forceFromCharge(sG, dynamicCharge);
    const table = (gasTable ??= tabulateSealedGasForce(dynamicCharge));
    const x = (sG - blendHi_m) * cellsPerM;
    const cell = Math.min(GAS_TABLE_CELLS - 1, Math.floor(x));
    const t = x - cell;
    const f0 = table[2 * cell]!;
    const slope0 = table[2 * cell + 1]!;
    const slope1 = table[2 * cell + 3]!;
    const rise = table[2 * cell + 2]! - f0;
    const gas_N =
      f0 + t * (slope0 + t * (3 * rise - 2 * slope0 - slope1 + t * (slope0 + slope1 - 2 * rise)));
    return gas_N + portCorrection(sG, dynamicCharge);
  }

  function evaluate(stroke_m: number, gammaMode: AirGammaMode): number {
    return gammaMode === 'static'
      ? forceFromCharge(stroke_m, staticCharge)
      : evaluateDynamic(stroke_m);
  }

  /** Integral of c * V^-gamma dV from vFrom to vTo. */
  function polytropicWork(c: number, gamma: number, vFrom: number, vTo: number): number {
    if (gamma === 1) return c * Math.log(vTo / vFrom);
    return (c * (Math.pow(vTo, 1 - gamma) - Math.pow(vFrom, 1 - gamma))) / (1 - gamma);
  }

  /** Simpson integral of the blended force from blendLo_m to s_m. */
  function blendEnergy(s_m: number, c: GasCharge): number {
    const h = (s_m - blendLo_m) / BLEND_ENERGY_INTERVALS;
    let sum = forceFromCharge(blendLo_m, c) + forceFromCharge(s_m, c);
    for (let i = 1; i < BLEND_ENERGY_INTERVALS; i++) {
      sum += (i % 2 === 1 ? 4 : 2) * forceFromCharge(blendLo_m + i * h, c);
    }
    return (sum * h) / 3;
  }

  function evaluatePotentialEnergy(stroke_m: number, gammaMode: AirGammaMode): number {
    const c = gammaMode === 'static' ? staticCharge : dynamicCharge;
    const sG = clamp(stroke_m, 0, maxGasStroke_m);
    // Force is constant outside the gas-law stroke range
    let pe = forceFromCharge(sG, c) * (stroke_m - sG);
    const sOpen_m = Math.min(sG, blendLo_m);
    pe -= polytropicWork(c.equalised, c.gamma, totalVolume(0), totalVolume(sOpen_m));
    pe -= (atmForce_N - c.shift_N) * sOpen_m;
    if (sG > blendLo_m) {
      pe += blendEnergy(Math.min(sG, blendHi_m), c);
    }
    if (sG > blendHi_m) {
      pe -= polytropicWork(c.pos, c.gamma, posVolume(blendHi_m), posVolume(sG));
      pe -= polytropicWork(c.neg, c.gamma, negVolume(blendHi_m), negVolume(sG));
      pe -= (atmForce_N - c.shift_N) * (sG - blendHi_m);
      pe += portCorrectionEnergy(sG, c);
    }
    return pe;
  }

  return {
    spec,
    maxStroke_m,
    maxGasStroke_m,
    p0_Pa,
    vPos0_m3,
    vNeg0_m3,
    vTot0_m3,
    aPos_m2,
    aNeg_m2,
    aEff_m2,
    sEq_m,
    anchorStroke_m: sA_m,
    evaluate,
    evaluateWithGamma,
    evaluatePotentialEnergy,
  };
}

/**
 * Pure functional EVOL dual-chamber air spring evaluation [N], charged at top-out.
 * Use `createAirSpringModel` inside tight RK4 loops to avoid repeated precomputation.
 */
export function evaluateAirSpringForce(
  stroke_m: number,
  psi: number,
  volumeTokens: number,
  maxStroke_m: number,
  spec: AirSpringSpec,
  gamma: number = spec.gammaDynamic,
): number {
  const model = createAirSpringModel(spec, maxStroke_m, psi, volumeTokens);
  return model.evaluateWithGamma(stroke_m, gamma);
}
