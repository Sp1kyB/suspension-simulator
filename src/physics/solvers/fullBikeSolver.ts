/**
 * 6-DOF Coupled Full-Bike Dynamics Solver with Sprung Rider & Predictive Substepped RK4 (M6-02, M6-03)
 * Pure TypeScript module — zero DOM, React, or Three.js imports.
 * Source of Truth: docs/plan/full-bike-rider-terrain.md §2, §3, §4, §7, §9; half.mjs
 */

import {
  CHASSIS_CHANNEL_COUNT,
  type BikeSetupTuning,
  type ChassisDynamicsSolver,
  type ChassisSampleCursor,
  type ChassisSlab,
  type EndRunResult,
  type RiderKpiSummary,
  type StaticSagResult,
  type SuspensionEnd,
  type SuspensionTuningParams,
  type TelemetrySampleCursor,
  type TelemetrySlab,
  type TrailRunConfig,
  type WheelSetupId,
} from '../../types/contracts';
import {
  TOP_OUT_BACKSTOP_START_M,
  type ExtendedSuspensionShaftPort,
  type RiderBodyParams,
  computeRiderBodyParams,
  computeUnloadedRiderPose,
  createMutableRiderForces,
  createMutableShaftForceBreakdown,
  createSuspensionShaftPort,
  evaluateRiderForcesInto,
  evaluateRiderPotentialEnergy,
  evaluateTyreForce,
  evaluateTyrePotentialEnergy,
} from '../components';
import { getFrameGeometry } from '../constants/frameGeometry';
import {
  BRAKE_FRONT_SHARE,
  CHAINRING_TEETH,
  COMBINED_CG_HEIGHT_M,
  GLOBAL_CHASSIS_SPEC,
  GRAVITY_MPS2,
  MAX_SHAFT_SPEED_MPS,
  M_PER_MM,
  REAR_COG_TEETH,
  SUSPENSION_MODELS,
  TRAIL_SCENARIOS,
  TYRE_GRIP_COEFFICIENT,
  WHEEL_SETUP_CHASSIS_PROFILES,
  computeSprungMass_kg,
  getUnsprungMass_kg,
} from '../constants/oemSpecs';
import {
  type HorstLinkHermiteLut,
  type KinematicsAdapter,
  createKinematicsAdapterForPlatform,
  createKinematicsScratch,
  getHorstLinkLut,
} from '../kinematics';
import { type ChassisAccelerationStats, computeRunKpis } from '../kpi/computeKpis';
import {
  evaluateBrakingDecel_g,
  getScenarioHitWindows,
  sampleTerrainInto,
} from '../tracks/scenarios';
import {
  BASE_PHYSICS_DT_S,
  OUTPUT_SAMPLE_RATE_HZ,
  STIFF_SHAFT_VEL_BAND_MPS,
  STIFF_STROKE_HIGH_FRACTION,
  STIFF_STROKE_LOW_FRACTION,
  STIFF_SUBSTEPS,
  STIFF_TYRE_BAND_M,
  WALL_SUBSTEPS,
  allocateTelemetrySlab,
} from './quarterBikeSolver';
import {
  computeStaticCurves,
  solveStaticSag,
  solveUnloadedTopOutStroke,
} from './staticSagSolver';

const STATE_LENGTH = 12;
const DOF_COUNT = 6;
const ACC_FRONT_IDX = 0;
const ACC_REAR_IDX = 1;
const ACC_FRAME_IDX = 2;
const ACC_RIDER_IDX = 3;
/** Front-fork shaft-speed core (~2x v_fric) where I_b = 0.9 kg*m^2 Stribeck slope requires 8 kHz substeps [m/s] [CALIBRATED ESTIMATE] */
const STRIBECK_WALL_VEL_BAND_MPS = 0.006;

/** Allocate a contiguous single-ArrayBuffer SoA ChassisSlab (7 Float32 channels). */
export function allocateChassisSlab(
  sampleCount: number,
  sampleRate_Hz: number,
  duration_s: number,
): ChassisSlab {
  const bytesPerChannel = sampleCount * Float32Array.BYTES_PER_ELEMENT;
  const buffer = new ArrayBuffer(CHASSIS_CHANNEL_COUNT * bytesPerChannel);
  const view = (idx: number) => new Float32Array(buffer, idx * bytesPerChannel, sampleCount);

  return {
    buffer,
    sampleCount,
    sampleRate_Hz,
    duration_s,
    time_s: view(0),
    frameHeave_m: view(1),
    framePitch_rad: view(2),
    riderHeave_m: view(3),
    riderPitch_rad: view(4),
    frameAccG: view(5),
    riderAccG: view(6),
  };
}

function validateBikeSetup(setup: BikeSetupTuning): void {
  const frontModel = SUSPENSION_MODELS[setup.front.platformId];
  const rearModel = SUSPENSION_MODELS[setup.rear.platformId];
  if (frontModel.end !== 'front') {
    throw new Error(`Expected front platform in setup.front, got "${setup.front.platformId}"`);
  }
  if (rearModel.end !== 'rear') {
    throw new Error(`Expected rear platform in setup.rear, got "${setup.rear.platformId}"`);
  }
  if (setup.front.wheelSetup !== setup.rear.wheelSetup) {
    throw new Error(
      `Mismatched wheelSetup between front ("${setup.front.wheelSetup}") and rear ("${setup.rear.wheelSetup}")`,
    );
  }
  if (setup.front.rigMode !== setup.rear.rigMode) {
    throw new Error(
      `Mismatched rigMode between front ("${setup.front.rigMode}") and rear ("${setup.rear.rigMode}")`,
    );
  }
  if (Math.abs(setup.front.riderMass_kg - setup.rear.riderMass_kg) > 1e-9) {
    throw new Error(
      `Mismatched riderMass_kg between front (${setup.front.riderMass_kg}) and rear (${setup.rear.riderMass_kg})`,
    );
  }
}

function clampShaftSpeed(shaftVel_mps: number): number {
  return shaftVel_mps > MAX_SHAFT_SPEED_MPS
    ? MAX_SHAFT_SPEED_MPS
    : shaftVel_mps < -MAX_SHAFT_SPEED_MPS
      ? -MAX_SHAFT_SPEED_MPS
      : shaftVel_mps;
}

/**
 * Predictive substep selector for a single suspension end, identical to QuarterBikeSolver (§2.8).
 * Returns ticks of dt_s / WALL_SUBSTEPS (1, WALL_SUBSTEPS / STIFF_SUBSTEPS, or WALL_SUBSTEPS).
 */
function selectEndSubstepTicks(
  evalScratch: Float64Array,
  maxStroke_m: number,
  dt_s: number,
  useWallForStribeckCore: boolean,
): number {
  const s = evalScratch[0]!;
  const v = evalScratch[1]!;
  const shaftAcc_mps2 = evalScratch[2]!;
  const tyreDefl_m = evalScratch[3]!;
  const velEnd_mps = v + shaftAcc_mps2 * dt_s;
  const inReversalBand =
    Math.max(v, velEnd_mps) > -STIFF_SHAFT_VEL_BAND_MPS &&
    Math.min(v, velEnd_mps) < STIFF_SHAFT_VEL_BAND_MPS;

  // Solid backstops, plus tight front-fork Stribeck core when separated frame inertia (I_b = 0.9 kg*m^2)
  // raises the tanh(v_s / v_fric) eigenvalue above the 4 kHz RK4 stability bound:
  const stiffDt_s = dt_s / STIFF_SUBSTEPS;
  const stiffReach_m = v * stiffDt_s;
  const stiffVelEnd_mps = v + shaftAcc_mps2 * stiffDt_s;
  const inStribeckWallCore =
    useWallForStribeckCore &&
    Math.max(v, stiffVelEnd_mps) > -STRIBECK_WALL_VEL_BAND_MPS &&
    Math.min(v, stiffVelEnd_mps) < STRIBECK_WALL_VEL_BAND_MPS;
  if (
    Math.max(s, s + stiffReach_m) > maxStroke_m ||
    Math.min(s, s + stiffReach_m) < TOP_OUT_BACKSTOP_START_M ||
    inStribeckWallCore
  ) {
    return 1;
  }

  // Bumpers, HBO, tyre contact transition, shaft reversal: would the next base step reach one?
  const strokeEnd_m = s + v * dt_s;
  const tyreEnd_m = tyreDefl_m + evalScratch[4]! * dt_s;
  if (
    Math.max(s, strokeEnd_m) > STIFF_STROKE_HIGH_FRACTION * maxStroke_m ||
    Math.min(s, strokeEnd_m) < STIFF_STROKE_LOW_FRACTION * maxStroke_m ||
    (Math.max(tyreDefl_m, tyreEnd_m) > -STIFF_TYRE_BAND_M &&
      Math.min(tyreDefl_m, tyreEnd_m) < STIFF_TYRE_BAND_M) ||
    inReversalBand
  ) {
    return WALL_SUBSTEPS / STIFF_SUBSTEPS;
  }
  return WALL_SUBSTEPS;
}

export interface FullBikeSolverOptions {
  /** Enable sprung rider body on legs and arms (defaults to true in M6-03; false locks rider to frame). */
  readonly riderEnabled?: boolean;
  /** Pitch inertia dynamic index I_b / (M * |a_f * a_r|) when rider is locked (default 1.0). */
  readonly dynamicIndex?: number;
  /** Sample rear terrain at t instead of max(0, t - L_wb / v). */
  readonly disableRearDelay?: boolean;
  readonly disableAdaptiveSubstepping?: boolean;
  /** Optional custom terrain mode; defaults to 'trail' when trailConfig is provided, else 'flatZero'. */
  readonly terrainMode?: 'trail' | 'flatZero';
  readonly trailConfig?: TrailRunConfig;
  /**
   * Brake with the single-end model's fixed G-load instead of forces at the contact patches, for
   * comparison with models that have no frame geometry.
   */
  readonly singleEndBrakingLoad?: boolean;
  /** Pedal steadily from t = 0. No course is pedalled, so the app never sets this (#91). */
  readonly pedalling?: PedallingInput;
}

export interface PedallingInput {
  /** Crank torque averaged over a turn [N*m]; it swings from 0 to twice this, twice per turn. */
  readonly meanCrankTorque_Nm: number;
  readonly cadence_rpm: number;
}

/**
 * Coupled 6-DOF Full-Bike dynamics solver implementing ChassisDynamicsSolver.
 * Pre-allocated 12-element state vector:
 *   y = [z_b, theta_b, z_uf, z_ur, z_d, phi_d, v_b, omega_b, v_uf, v_ur, v_d, omega_d]
 * where z_b, theta_b are frame heave [m] and pitch [rad] (+ nose-up) relative to static sag,
 * z_uf, z_ur are front and rear wheel vertical world elevations [m], and z_d, phi_d are rider
 * heave [m] and pitch [rad] relative to static sag (locked at 0 when riderEnabled is false).
 */
export class FullBikeSolver implements ChassisDynamicsSolver {
  public readonly dof = 6 as const;
  public readonly riderEnabled: boolean;
  public riderBodyParams: RiderBodyParams | null = null;
  public wheelSetup: WheelSetupId;
  public frontMaxStroke_m: number;
  public rearMaxStroke_m: number;
  public readonly frontShaftPort: ExtendedSuspensionShaftPort;
  public readonly rearShaftPort: ExtendedSuspensionShaftPort;
  public frontKinematics: KinematicsAdapter;
  public rearKinematics: KinematicsAdapter;

  public frontSprungMass_kg = 0;
  public rearSprungMass_kg = 0;
  public frontUnsprungMass_kg = 0;
  public rearUnsprungMass_kg = 0;
  public totalSprungMass_kg = 0;
  public frameMass_kg = 0;
  public frameInertia_kgm2 = 0;

  public wheelbase_m = 0;
  public frontAxleX_m = 0;
  public rearAxleX_m = 0;
  public sprungCgX_m = 0;
  public frontCgLever_m = 0;
  public rearCgLever_m = 0;
  public frontFrameLever_m = 0;
  public rearFrameLever_m = 0;

  public frontKTyre_N_m = 0;
  public frontCTyre_Ns_m = 0;
  public rearKTyre_N_m = 0;
  public rearCTyre_Ns_m = 0;

  private frontTuning: SuspensionTuningParams;
  private rearTuning: SuspensionTuningParams;
  private readonly dynamicIndex: number;
  private readonly disableRearDelay: boolean;
  private readonly disableAdaptiveSubstepping: boolean;
  private readonly terrainMode: 'trail' | 'flatZero';
  private readonly trailConfig: TrailRunConfig | null;

  private readonly singleEndBrakingLoad: boolean;
  private readonly pedalling: PedallingInput | null;

  private totalMass_kg = 0;
  /** Forward travel of the front contact patch per metre of fork-side wheel compression [-] */
  private frontPatchSlope = 0;
  /** Null on the 1:1 bench, which has no linkage */
  private rearLut: HorstLinkHermiteLut | null = null;
  private rearWheelRadius_m = 0;
  /** Total braking force asked for at the instant of the front terrain sample [N] */
  private brakeDemand_N = 0;

  private offFront_m = 0;
  private offRear_m = 0;

  // [z_b, theta_b, z_uf, z_ur, z_d, phi_d, v_b, omega_b, v_uf, v_ur, v_d, omega_d]
  private readonly state = new Float64Array(STATE_LENGTH);
  private readonly yTmp = new Float64Array(STATE_LENGTH);
  private readonly k1 = new Float64Array(STATE_LENGTH);
  private readonly k2 = new Float64Array(STATE_LENGTH);
  private readonly k3 = new Float64Array(STATE_LENGTH);
  private readonly k4 = new Float64Array(STATE_LENGTH);

  private readonly frontForceScratch = createMutableShaftForceBreakdown();
  private readonly rearForceScratch = createMutableShaftForceBreakdown();
  private readonly riderForceScratch = createMutableRiderForces();
  private readonly frontKinScratch = createKinematicsScratch();
  private readonly rearKinScratch = createKinematicsScratch();

  private readonly frontTerrainScratch = { elevation_m: 0, velocity_mps: 0, externalG: 0 };
  private readonly rearTerrainScratch = { elevation_m: 0, velocity_mps: 0, externalG: 0 };
  private frontTerrainScratchTime_s = Number.NaN;
  private rearTerrainScratchTime_s = Number.NaN;

  // [stroke_m, shaftVel_mps, shaftAcc_mps2, tyreDefl_m, tyreDeflVel_mps]
  private readonly frontEvalScratch = new Float64Array(5);
  private readonly rearEvalScratch = new Float64Array(5);

  // Latest telemetry snapshot scalars populated by evaluateTelemetrySnapshot()
  private snapFrontSprungZ_m = 0;
  private snapRearSprungZ_m = 0;
  private snapFrontDeltaZw_m = 0;
  private snapRearDeltaZw_m = 0;
  private snapFrontTyreForce_N = 0;
  private snapRearTyreForce_N = 0;
  private snapFrameAcc_mps2 = 0;
  private snapFrameAlpha_radps2 = 0;
  private snapRiderAcc_mps2 = 0;
  private snapshotValid = false;

  private currentTime_s = 0;

  // Full-rate time-weighted |acc| and RMS stats across [frontAxle, rearAxle, frameCG, riderCG]
  private readonly accPeakAbsG = new Float64Array(4);
  private readonly accSquareIntegral = new Float64Array(4);
  private readonly accPrevSquare = new Float64Array(4);
  private accPrevTime_s = 0;
  private accStartTime_s = 0;
  private accHasSample = false;

  constructor(setup: BikeSetupTuning, options: FullBikeSolverOptions = {}) {
    validateBikeSetup(setup);
    const dynamicIndex = options.dynamicIndex ?? 1.0;
    if (!(dynamicIndex > 0 && Number.isFinite(dynamicIndex))) {
      throw new Error(`Invalid dynamicIndex: ${String(dynamicIndex)}`);
    }

    this.frontTuning = setup.front;
    this.rearTuning = setup.rear;
    this.wheelSetup = setup.front.wheelSetup;
    this.riderEnabled = options.riderEnabled ?? true;
    this.dynamicIndex = dynamicIndex;
    this.disableRearDelay = options.disableRearDelay ?? false;
    this.disableAdaptiveSubstepping = options.disableAdaptiveSubstepping ?? false;
    this.terrainMode = options.terrainMode ?? (options.trailConfig ? 'trail' : 'flatZero');
    this.trailConfig = options.trailConfig ?? null;
    this.singleEndBrakingLoad = options.singleEndBrakingLoad ?? false;
    this.pedalling = options.pedalling ?? null;

    this.frontMaxStroke_m = SUSPENSION_MODELS[setup.front.platformId].maxStroke_m;
    this.rearMaxStroke_m = SUSPENSION_MODELS[setup.rear.platformId].maxStroke_m;
    this.frontKinematics = createKinematicsAdapterForPlatform(
      setup.front.platformId,
      setup.front.rigMode,
      setup.front.wheelSetup,
    );
    this.rearKinematics = createKinematicsAdapterForPlatform(
      setup.rear.platformId,
      setup.rear.rigMode,
      setup.rear.wheelSetup,
    );
    this.frontShaftPort = createSuspensionShaftPort(setup.front, 'dynamic');
    this.rearShaftPort = createSuspensionShaftPort(setup.rear, 'dynamic');

    this.updateChassisParameters(setup);

    const frontSag = solveStaticSag(setup.front);
    const rearSag = solveStaticSag(setup.rear);
    this.initializeAtStaticEquilibrium(frontSag, rearSag, 0);
  }

  private updateChassisParameters(setup: BikeSetupTuning): void {
    const wheelSetup = setup.front.wheelSetup;
    const riderMass_kg = setup.front.riderMass_kg;
    const chassis = WHEEL_SETUP_CHASSIS_PROFILES[wheelSetup];
    const geom = getFrameGeometry(wheelSetup);

    this.wheelSetup = wheelSetup;
    this.frontMaxStroke_m = SUSPENSION_MODELS[setup.front.platformId].maxStroke_m;
    this.rearMaxStroke_m = SUSPENSION_MODELS[setup.rear.platformId].maxStroke_m;

    this.rearAxleX_m = geom.pAxle0.x * M_PER_MM;
    this.wheelbase_m = geom.wheelbase_mm * M_PER_MM;
    this.frontAxleX_m = (geom.pAxle0.x + geom.wheelbase_mm) * M_PER_MM;

    this.frontSprungMass_kg = computeSprungMass_kg('front', riderMass_kg, wheelSetup);
    this.rearSprungMass_kg = computeSprungMass_kg('rear', riderMass_kg, wheelSetup);
    this.frontUnsprungMass_kg = getUnsprungMass_kg('front', wheelSetup);
    this.rearUnsprungMass_kg = getUnsprungMass_kg('rear', wheelSetup);

    const M = this.frontSprungMass_kg + this.rearSprungMass_kg;
    const xC =
      (this.frontSprungMass_kg * this.frontAxleX_m +
        this.rearSprungMass_kg * this.rearAxleX_m) /
      M;
    const aF = this.frontAxleX_m - xC;
    const aR = this.rearAxleX_m - xC;

    this.totalSprungMass_kg = M;
    this.totalMass_kg = M + this.frontUnsprungMass_kg + this.rearUnsprungMass_kg;
    const inFrame = setup.front.rigMode === 'inFrame';
    // The fork carries its wheel back as it carries it up, and the brake locks wheel to fork
    this.frontPatchSlope = inFrame ? -1 / Math.tan(geom.hta_rad) : 0;
    this.rearLut = inFrame ? getHorstLinkLut(wheelSetup) : null;
    this.rearWheelRadius_m = geom.rearWheelRadius_mm * M_PER_MM;
    this.sprungCgX_m = xC;
    this.frontCgLever_m = aF;
    this.rearCgLever_m = aR;

    if (this.riderEnabled) {
      const rp = computeRiderBodyParams(M, xC, riderMass_kg, GLOBAL_CHASSIS_SPEC.gearMass_kg);
      this.riderBodyParams = rp;
      this.frameMass_kg = rp.mB_kg;
      this.frameInertia_kgm2 = rp.iB_kgm2;
      this.frontFrameLever_m = this.frontAxleX_m - rp.xB_m;
      this.rearFrameLever_m = this.rearAxleX_m - rp.xB_m;
    } else {
      // Rider locked to frame (M6-02): m_b = M, I_b = dynamicIndex * M * |a_f * a_r|, l_i = a_i
      this.riderBodyParams = null;
      this.frameMass_kg = M;
      this.frameInertia_kgm2 = this.dynamicIndex * M * Math.abs(aF * aR);
      this.frontFrameLever_m = aF;
      this.rearFrameLever_m = aR;
    }

    this.frontKTyre_N_m = chassis.tyreStiffnessFront_N_m;
    this.frontCTyre_Ns_m = chassis.tyreDampingFront_Ns_m;
    this.rearKTyre_N_m = chassis.tyreStiffnessRear_N_m;
    this.rearCTyre_Ns_m = chassis.tyreDampingRear_Ns_m;
  }

  /** Read raw 12-element state vector. Returns internal buffer — do not mutate externally. */
  public getState(): Readonly<Float64Array> {
    return this.state;
  }

  public getTime_s(): number {
    return this.currentTime_s;
  }

  /** Rear terrain time lag tau = L_wb / v [s] (0 when rear delay is disabled or not on a trail). */
  public getRearDelay_s(): number {
    if (this.disableRearDelay || this.terrainMode !== 'trail' || !this.trailConfig) {
      return 0;
    }
    const v = this.trailConfig.riderSpeed_mps;
    return v > 0 ? this.wheelbase_m / v : 0;
  }

  private resetAccelerationStats(): void {
    this.accPeakAbsG.fill(0);
    this.accSquareIntegral.fill(0);
    this.accPrevSquare.fill(0);
    this.accPrevTime_s = 0;
    this.accStartTime_s = 0;
    this.accHasSample = false;
  }

  /** Set the 12-element state vector explicitly and reset simulation clock & acceleration stats. */
  public setState(nextState: ArrayLike<number>, t_s = 0): void {
    if (nextState.length !== STATE_LENGTH) {
      throw new RangeError(
        `FullBikeSolver.setState expects ${STATE_LENGTH} elements, got ${nextState.length}`,
      );
    }
    for (let i = 0; i < STATE_LENGTH; i++) {
      this.state[i] = nextState[i]!;
    }
    this.currentTime_s = t_s;
    this.snapshotValid = false;
    this.resetAccelerationStats();
  }

  /**
   * Initialize resting at isothermal static sag on a given starting terrain elevation z0 [m].
   * Matches half.mjs: y[0] = 0, y[1] = 0, y[2] = z0 + eqUnsprungZ_f, y[3] = z0 + eqUnsprungZ_r,
   * off_f = z0 + eqSprungZ_f, off_r = z0 + eqSprungZ_r, and rider states = 0.
   */
  public initializeAtStaticEquilibrium(
    frontSag: StaticSagResult,
    rearSag: StaticSagResult,
    initialTerrainZ_m = 0,
  ): void {
    this.offFront_m = initialTerrainZ_m + frontSag.eqSprungZ_m;
    this.offRear_m = initialTerrainZ_m + rearSag.eqSprungZ_m;

    this.state.fill(0);
    this.state[2] = initialTerrainZ_m + frontSag.eqUnsprungZ_m;
    this.state[3] = initialTerrainZ_m + rearSag.eqUnsprungZ_m;

    this.currentTime_s = 0;
    this.snapshotValid = false;
    this.resetAccelerationStats();
  }

  /**
   * Initialize airborne at height `dropHeight_m` above `terrainZ_m` with both tyres at `dropHeight_m`
   * (simultaneous landing) and both suspension ends at unloaded top-out equilibrium.
   */
  public initializeForDrop(dropHeight_m: number, terrainZ_m = 0): void {
    const frontSag = solveStaticSag(this.frontTuning);
    const rearSag = solveStaticSag(this.rearTuning);
    this.offFront_m = terrainZ_m + frontSag.eqSprungZ_m;
    this.offRear_m = terrainZ_m + rearSag.eqSprungZ_m;

    const frontTopOutTravel_m = this.frontKinematics.solveWheelTravelFromStroke(
      solveUnloadedTopOutStroke(this.frontTuning),
    );
    const rearTopOutTravel_m = this.rearKinematics.solveWheelTravelFromStroke(
      solveUnloadedTopOutStroke(this.rearTuning),
    );

    const zSf = dropHeight_m - frontTopOutTravel_m;
    const zSr = dropHeight_m - rearTopOutTravel_m;
    const dZf = zSf - this.offFront_m;
    const dZr = zSr - this.offRear_m;
    const thetaB = (dZf - dZr) / this.wheelbase_m;
    const zB = dZf - this.frontFrameLever_m * thetaB;

    this.state.fill(0);
    this.state[0] = zB;
    this.state[1] = thetaB;
    this.state[2] = dropHeight_m;
    this.state[3] = dropHeight_m;
    if (this.riderEnabled && this.riderBodyParams !== null) {
      const riderPose = computeUnloadedRiderPose(this.riderBodyParams, zB, thetaB);
      this.state[4] = riderPose.zD_m;
      this.state[5] = riderPose.phiD_rad;
    }

    this.currentTime_s = 0;
    this.snapshotValid = false;
    this.resetAccelerationStats();
  }

  /**
   * Hot-patch full-bike setup coefficients in-place (for Live Drop dial/shock changes)
   * without resetting state vector y. Frame heave and pitch keep the static sag of the last
   * initialization as their zero: only absolute positions enter the forces, so the bike still settles
   * on the new sag, and neither the springs nor the rider's joints jump.
   */
  public patchSetup(setup: BikeSetupTuning): void {
    validateBikeSetup(setup);
    this.frontTuning = setup.front;
    this.rearTuning = setup.rear;

    // The axle path follows wheelSetup, so invalidate cached terrain instants
    this.frontTerrainScratchTime_s = Number.NaN;
    this.rearTerrainScratchTime_s = Number.NaN;
    this.snapshotValid = false;

    this.updateChassisParameters(setup);
    this.frontKinematics = createKinematicsAdapterForPlatform(
      setup.front.platformId,
      setup.front.rigMode,
      setup.front.wheelSetup,
    );
    this.rearKinematics = createKinematicsAdapterForPlatform(
      setup.rear.platformId,
      setup.rear.rigMode,
      setup.rear.wheelSetup,
    );
    this.frontShaftPort.patchTuning(setup.front);
    this.rearShaftPort.patchTuning(setup.rear);
  }

  /** Braking Bumps is the only course ridden on the brakes. */
  private brakesAtContactPatches(): boolean {
    return this.trailConfig?.scenarioId === 'brakingBumps' && !this.singleEndBrakingLoad;
  }

  /**
   * Horizontal ground force on the front contact patch, + forward [N]. A tyre cannot push harder
   * than its grip allows, so the brake lets go when the wheel leaves the ground.
   */
  private frontGroundForce(tyreForce_N: number): number {
    if (this.brakeDemand_N === 0) return 0;
    return -Math.min(BRAKE_FRONT_SHARE * this.brakeDemand_N, TYRE_GRIP_COEFFICIENT * tyreForce_N);
  }

  private rearBrakeForce(tyreForce_N: number): number {
    if (this.brakeDemand_N === 0) return 0;
    return -Math.min(
      (1 - BRAKE_FRONT_SHARE) * this.brakeDemand_N,
      TYRE_GRIP_COEFFICIENT * tyreForce_N,
    );
  }

  /** Ground force from the chain driving the rear wheel [N]. */
  private rearDriveForce(t_s: number, tyreForce_N: number): number {
    if (this.pedalling === null) return 0;
    const crankAngle_rad = (this.pedalling.cadence_rpm * 2 * Math.PI * t_s) / 60;
    const crankTorque_Nm =
      this.pedalling.meanCrankTorque_Nm * (1 - Math.cos(2 * crankAngle_rad));
    return Math.min(
      (crankTorque_Nm * REAR_COG_TEETH) / (CHAINRING_TEETH * this.rearWheelRadius_m),
      TYRE_GRIP_COEFFICIENT * tyreForce_N,
    );
  }

  /** Force with which the rear linkage turns ground forces into suspension compression [N]. */
  private rearLinkageCompression(brake_N: number, drive_N: number, deltaZw_m: number): number {
    if (this.rearLut === null) return 0;
    const deltaZw_mm = deltaZw_m / M_PER_MM;
    let force_N = 0;
    if (brake_N !== 0) force_N += brake_N * this.rearLut.evaluateBrakePatchSlope(deltaZw_mm);
    if (drive_N !== 0) force_N += drive_N * this.rearLut.evaluateDrivePatchSlope(deltaZw_mm);
    return force_N;
  }

  private sampleFrontTerrainAt(t_s: number): void {
    const clampedT = Math.max(0, t_s);
    if (clampedT === this.frontTerrainScratchTime_s) return;
    this.frontTerrainScratchTime_s = clampedT;
    if (this.terrainMode === 'trail' && this.trailConfig) {
      sampleTerrainInto(
        this.trailConfig.scenarioId,
        clampedT,
        this.trailConfig.riderSpeed_mps,
        'front',
        this.wheelSetup,
        this.frontTerrainScratch,
      );
      if (this.brakesAtContactPatches()) {
        this.frontTerrainScratch.externalG = 0;
        this.brakeDemand_N =
          this.totalMass_kg *
          GRAVITY_MPS2 *
          evaluateBrakingDecel_g(
            this.trailConfig.scenarioId,
            this.trailConfig.riderSpeed_mps * clampedT,
          );
      }
      return;
    }
    this.frontTerrainScratch.elevation_m = 0;
    this.frontTerrainScratch.velocity_mps = 0;
    this.frontTerrainScratch.externalG = 0;
  }

  private sampleRearTerrainAt(t_s: number): void {
    const tau_s = this.getRearDelay_s();
    const delayedT = this.disableRearDelay ? Math.max(0, t_s) : Math.max(0, t_s - tau_s);
    if (delayedT === this.rearTerrainScratchTime_s) return;
    this.rearTerrainScratchTime_s = delayedT;
    if (this.terrainMode === 'trail' && this.trailConfig) {
      sampleTerrainInto(
        this.trailConfig.scenarioId,
        delayedT,
        this.trailConfig.riderSpeed_mps,
        'rear',
        this.wheelSetup,
        this.rearTerrainScratch,
      );
      if (this.brakesAtContactPatches()) this.rearTerrainScratch.externalG = 0;
      return;
    }
    this.rearTerrainScratch.elevation_m = 0;
    this.rearTerrainScratch.velocity_mps = 0;
    this.rearTerrainScratch.externalG = 0;
  }

  /**
   * Evaluate 12-state ODE derivatives dy/dt into `out` with zero heap allocations.
   */
  private evalDerivatives(y: Float64Array, t_s: number, out: Float64Array): void {
    const zB = y[0]!;
    const thetaB = y[1]!;
    const zUf = y[2]!;
    const zUr = y[3]!;
    const vB = y[6]!;
    const omegaB = y[7]!;
    const vUf = y[8]!;
    const vUr = y[9]!;

    out[0] = vB;
    out[1] = omegaB;
    out[2] = vUf;
    out[3] = vUr;
    out[4] = this.riderEnabled ? y[10]! : 0;
    out[5] = this.riderEnabled ? y[11]! : 0;

    this.sampleFrontTerrainAt(t_s);
    this.sampleRearTerrainAt(t_s);

    const lF = this.frontFrameLever_m;
    const lR = this.rearFrameLever_m;

    // Front end tyre, kinematics & 1D shaft port
    const zSf = this.offFront_m + zB + lF * thetaB;
    const vSf = vB + lF * omegaB;
    const deltaTf = this.frontTerrainScratch.elevation_m - zUf;
    const deltaTDotF = this.frontTerrainScratch.velocity_mps - vUf;
    const fTyreF = evaluateTyreForce(deltaTf, deltaTDotF, this.frontKTyre_N_m, this.frontCTyre_Ns_m);

    const frontKin = this.frontKinScratch;
    this.frontKinematics.solveFromWheelCompressionInto(zUf - zSf, vUf - vSf, frontKin);
    const groundF_N = this.frontGroundForce(fTyreF);
    this.frontShaftPort.evaluateInto(
      frontKin.stroke_m,
      clampShaftSpeed(frontKin.shaftVel_mps),
      this.frontKinematics.computeBushingNormalLoad(fTyreF, frontKin.stroke_m, groundF_N),
      this.frontForceScratch,
    );
    // Net vertical force between wheel and frame: the shaft's, less the share the ground force takes
    const fWheelF =
      this.frontKinematics.projectShaftForceToWheel(
        this.frontForceScratch.total_N,
        frontKin.motionRatio,
      ) - groundF_N * this.frontPatchSlope;
    const aUf = (fTyreF - fWheelF) / this.frontUnsprungMass_kg - GRAVITY_MPS2;

    // Rear end tyre, kinematics & 1D shaft port
    const zSr = this.offRear_m + zB + lR * thetaB;
    const vSr = vB + lR * omegaB;
    const deltaTr = this.rearTerrainScratch.elevation_m - zUr;
    const deltaTDotR = this.rearTerrainScratch.velocity_mps - vUr;
    const fTyreR = evaluateTyreForce(deltaTr, deltaTDotR, this.rearKTyre_N_m, this.rearCTyre_Ns_m);

    const rearKin = this.rearKinScratch;
    this.rearKinematics.solveFromWheelCompressionInto(zUr - zSr, vUr - vSr, rearKin);
    this.rearShaftPort.evaluateInto(
      rearKin.stroke_m,
      clampShaftSpeed(rearKin.shaftVel_mps),
      this.rearKinematics.computeBushingNormalLoad(fTyreR, rearKin.stroke_m),
      this.rearForceScratch,
    );
    const brakeR_N = this.rearBrakeForce(fTyreR);
    const driveR_N = this.rearDriveForce(t_s, fTyreR);
    const fWheelR =
      this.rearKinematics.projectShaftForceToWheel(
        this.rearForceScratch.total_N,
        rearKin.motionRatio,
      ) - this.rearLinkageCompression(brakeR_N, driveR_N, zUr - zSr);
    const aUr = (fTyreR - fWheelR) / this.rearUnsprungMass_kg - GRAVITY_MPS2;

    // External braking / cornering G-loads per end (plan §3)
    const fGf = this.frontSprungMass_kg * GRAVITY_MPS2 * this.frontTerrainScratch.externalG;
    const fGr = this.rearSprungMass_kg * GRAVITY_MPS2 * this.rearTerrainScratch.externalG;
    // Ground forces act a centre-of-mass height below the body's inertia (weight transfer)
    const mG =
      this.frontCgLever_m * fGf +
      this.rearCgLever_m * fGr -
      (groundF_N + brakeR_N + driveR_N) * COMBINED_CG_HEIGHT_M;

    let aB: number;
    let alphaB: number;
    let aD = 0;
    let alphaD = 0;

    if (this.riderEnabled && this.riderBodyParams !== null) {
      const rp = this.riderBodyParams;
      evaluateRiderForcesInto(
        rp,
        zB,
        thetaB,
        vB,
        omegaB,
        y[4]!,
        y[5]!,
        y[10]!,
        y[11]!,
        this.riderForceScratch,
      );
      const fLeg = this.riderForceScratch.fLeg_N;
      const fArm = this.riderForceScratch.fArm_N;
      const gTotal = fGf + fGr;
      const riderShare = rp.riderShare;

      aB =
        (fWheelF +
          fWheelR -
          fLeg -
          fArm -
          rp.mB_kg * GRAVITY_MPS2 -
          gTotal * (1 - riderShare)) /
        rp.mB_kg;
      alphaB =
        (lF * fWheelF + lR * fWheelR - rp.aLeg_m * fLeg - rp.aArm_m * fArm - mG) / rp.iB_kgm2;
      aD = (fLeg + fArm - rp.mD_kg * GRAVITY_MPS2 - gTotal * riderShare) / rp.mD_kg;
      alphaD = (rp.bLeg_m * fLeg + rp.bArm_m * fArm) / rp.iD_kgm2;
    } else {
      aB =
        (fWheelF + fWheelR - this.frameMass_kg * GRAVITY_MPS2 - (fGf + fGr)) / this.frameMass_kg;
      alphaB = (lF * fWheelF + lR * fWheelR - mG) / this.frameInertia_kgm2;
    }

    if (
      !Number.isFinite(aB) ||
      !Number.isFinite(alphaB) ||
      !Number.isFinite(aUf) ||
      !Number.isFinite(aUr) ||
      !Number.isFinite(aD) ||
      !Number.isFinite(alphaD)
    ) {
      throw new Error(`Non-finite acceleration in FullBikeSolver at t=${t_s.toFixed(6)}s`);
    }

    out[6] = aB;
    out[7] = alphaB;
    out[8] = aUf;
    out[9] = aUr;
    out[10] = aD;
    out[11] = alphaD;

    const aSf = aB + lF * alphaB;
    const aSr = aB + lR * alphaB;

    this.frontEvalScratch[0] = frontKin.stroke_m;
    this.frontEvalScratch[1] = frontKin.shaftVel_mps;
    this.frontEvalScratch[2] = (aUf - aSf) / frontKin.motionRatio;
    this.frontEvalScratch[3] = deltaTf;
    this.frontEvalScratch[4] = deltaTDotF;

    this.rearEvalScratch[0] = rearKin.stroke_m;
    this.rearEvalScratch[1] = rearKin.shaftVel_mps;
    this.rearEvalScratch[2] = (aUr - aSr) / rearKin.motionRatio;
    this.rearEvalScratch[3] = deltaTr;
    this.rearEvalScratch[4] = deltaTDotR;
  }

  /** Accumulate time-weighted acceleration statistics from stage-1 derivatives `k1` at `t_s`. */
  private recordAccelerations(t_s: number): void {
    const aB = this.k1[6]!;
    const alphaB = this.k1[7]!;
    const invG = 1 / GRAVITY_MPS2;

    const frontG = (aB + this.frontFrameLever_m * alphaB) * invG;
    const rearG = (aB + this.rearFrameLever_m * alphaB) * invG;
    const frameG = aB * invG;
    const riderG = this.riderEnabled ? this.k1[10]! * invG : frameG;

    const sq0 = frontG * frontG;
    const sq1 = rearG * rearG;
    const sq2 = frameG * frameG;
    const sq3 = riderG * riderG;

    const abs0 = Math.abs(frontG);
    const abs1 = Math.abs(rearG);
    const abs2 = Math.abs(frameG);
    const abs3 = Math.abs(riderG);

    if (abs0 > this.accPeakAbsG[ACC_FRONT_IDX]!) this.accPeakAbsG[ACC_FRONT_IDX] = abs0;
    if (abs1 > this.accPeakAbsG[ACC_REAR_IDX]!) this.accPeakAbsG[ACC_REAR_IDX] = abs1;
    if (abs2 > this.accPeakAbsG[ACC_FRAME_IDX]!) this.accPeakAbsG[ACC_FRAME_IDX] = abs2;
    if (abs3 > this.accPeakAbsG[ACC_RIDER_IDX]!) this.accPeakAbsG[ACC_RIDER_IDX] = abs3;

    if (this.accHasSample) {
      const halfDt = 0.5 * (t_s - this.accPrevTime_s);
      this.accSquareIntegral[ACC_FRONT_IDX]! += (this.accPrevSquare[ACC_FRONT_IDX]! + sq0) * halfDt;
      this.accSquareIntegral[ACC_REAR_IDX]! += (this.accPrevSquare[ACC_REAR_IDX]! + sq1) * halfDt;
      this.accSquareIntegral[ACC_FRAME_IDX]! += (this.accPrevSquare[ACC_FRAME_IDX]! + sq2) * halfDt;
      this.accSquareIntegral[ACC_RIDER_IDX]! += (this.accPrevSquare[ACC_RIDER_IDX]! + sq3) * halfDt;
    } else {
      this.accStartTime_s = t_s;
      this.accHasSample = true;
    }

    this.accPrevSquare[ACC_FRONT_IDX] = sq0;
    this.accPrevSquare[ACC_REAR_IDX] = sq1;
    this.accPrevSquare[ACC_FRAME_IDX] = sq2;
    this.accPrevSquare[ACC_RIDER_IDX] = sq3;
    this.accPrevTime_s = t_s;
  }

  private readChannelAccelerationStats(channelIdx: number): ChassisAccelerationStats {
    this.evalDerivatives(this.state, this.currentTime_s, this.k1);
    this.recordAccelerations(this.currentTime_s);
    const elapsed_s = this.currentTime_s - this.accStartTime_s;
    const peakAbsG = this.accPeakAbsG[channelIdx]!;
    return {
      peakAbsG,
      rmsG: elapsed_s > 0 ? Math.sqrt(this.accSquareIntegral[channelIdx]! / elapsed_s) : peakAbsG,
    };
  }

  /** Full-rate time-weighted sprung acceleration stats at the front or rear axle station [g]. */
  public getEndAccelerationStats(end: SuspensionEnd): ChassisAccelerationStats {
    return this.readChannelAccelerationStats(end === 'front' ? ACC_FRONT_IDX : ACC_REAR_IDX);
  }

  /** Full-rate time-weighted vertical acceleration stats at the frame CG [g]. */
  public getFrameAccelerationStats(): ChassisAccelerationStats {
    return this.readChannelAccelerationStats(ACC_FRAME_IDX);
  }

  /** Full-rate time-weighted vertical acceleration stats at the rider CG (= frame CG when locked) [g]. */
  public getRiderAccelerationStats(): ChassisAccelerationStats {
    return this.readChannelAccelerationStats(ACC_RIDER_IDX);
  }

  private finishRk4Substep(t_s: number, h_s: number, tEnd_s: number): void {
    const y = this.state;
    const yt = this.yTmp;
    const k1 = this.k1;
    const k2 = this.k2;
    const k3 = this.k3;
    const k4 = this.k4;
    const halfH = 0.5 * h_s;

    for (let i = 0; i < STATE_LENGTH; i++) yt[i] = y[i]! + halfH * k1[i]!;
    this.evalDerivatives(yt, t_s + halfH, k2);

    for (let i = 0; i < STATE_LENGTH; i++) yt[i] = y[i]! + halfH * k2[i]!;
    this.evalDerivatives(yt, t_s + halfH, k3);

    for (let i = 0; i < STATE_LENGTH; i++) yt[i] = y[i]! + h_s * k3[i]!;
    this.evalDerivatives(yt, tEnd_s, k4);

    const h6 = h_s / 6;
    for (let i = 0; i < STATE_LENGTH; i++) {
      y[i] = y[i]! + h6 * (k1[i]! + 2 * k2[i]! + 2 * k3[i]! + k4[i]!);
    }
    if (!this.riderEnabled) {
      y[4] = 0;
      y[5] = 0;
      y[10] = 0;
      y[11] = 0;
    }
  }

  /**
   * Advance 12-state vector by dt_s using RK4 with predictive substepping;
   * the stiffer of the front and rear ends governs the whole bike (plan §8 M6-02).
   */
  public stepRK4(t_s: number, dt_s: number): void {
    this.snapshotValid = false;
    if (this.disableAdaptiveSubstepping) {
      this.evalDerivatives(this.state, t_s, this.k1);
      this.recordAccelerations(t_s);
      this.finishRk4Substep(t_s, dt_s, t_s + dt_s);
    } else {
      const tick_s = dt_s / WALL_SUBSTEPS;
      let done = 0;
      while (done < WALL_SUBSTEPS) {
        const t = t_s + done * tick_s;
        this.evalDerivatives(this.state, t, this.k1);
        this.recordAccelerations(t);
        const frontTicks = selectEndSubstepTicks(
          this.frontEvalScratch,
          this.frontMaxStroke_m,
          dt_s,
          this.riderEnabled,
        );
        const rearTicks = selectEndSubstepTicks(
          this.rearEvalScratch,
          this.rearMaxStroke_m,
          dt_s,
          false,
        );
        const ticks = Math.min(frontTicks, rearTicks, WALL_SUBSTEPS - done);
        done += ticks;
        this.finishRk4Substep(t, ticks * tick_s, t_s + done * tick_s);
      }
    }
    this.currentTime_s = t_s + dt_s;
  }

  /**
   * Evaluate coupled telemetry forces & accelerations at (state, currentTime_s) once per sample,
   * asserting every state variable and derived force/deflection is finite (ISS-039).
   */
  private evaluateTelemetrySnapshot(): void {
    if (this.snapshotValid) return;

    const y = this.state;
    for (let i = 0; i < STATE_LENGTH; i++) {
      if (!Number.isFinite(y[i]!)) {
        throw new Error(
          `Non-finite telemetry in FullBikeSolver at t=${this.currentTime_s.toFixed(6)}s`,
        );
      }
    }

    const zB = y[0]!;
    const thetaB = y[1]!;
    const zUf = y[2]!;
    const zUr = y[3]!;
    const vB = y[6]!;
    const omegaB = y[7]!;
    const vUf = y[8]!;
    const vUr = y[9]!;

    this.sampleFrontTerrainAt(this.currentTime_s);
    this.sampleRearTerrainAt(this.currentTime_s);

    const lF = this.frontFrameLever_m;
    const lR = this.rearFrameLever_m;

    const zSf = this.offFront_m + zB + lF * thetaB;
    const vSf = vB + lF * omegaB;
    const deltaTf = this.frontTerrainScratch.elevation_m - zUf;
    const deltaTDotF = this.frontTerrainScratch.velocity_mps - vUf;
    const fTyreF = evaluateTyreForce(deltaTf, deltaTDotF, this.frontKTyre_N_m, this.frontCTyre_Ns_m);

    const groundF_N = this.frontGroundForce(fTyreF);
    const deltaZwF = zUf - zSf;
    this.frontKinematics.solveFromWheelCompressionInto(deltaZwF, vUf - vSf, this.frontKinScratch);
    this.frontShaftPort.evaluateInto(
      this.frontKinScratch.stroke_m,
      this.frontKinScratch.shaftVel_mps,
      this.frontKinematics.computeBushingNormalLoad(fTyreF, this.frontKinScratch.stroke_m, groundF_N),
      this.frontForceScratch,
    );
    // Net vertical force between wheel and frame: the shaft's, less the share the ground force takes
    const fWheelF =
      this.frontKinematics.projectShaftForceToWheel(
        this.frontForceScratch.total_N,
        this.frontKinScratch.motionRatio,
      ) - groundF_N * this.frontPatchSlope;

    const zSr = this.offRear_m + zB + lR * thetaB;
    const vSr = vB + lR * omegaB;
    const deltaTr = this.rearTerrainScratch.elevation_m - zUr;
    const deltaTDotR = this.rearTerrainScratch.velocity_mps - vUr;
    const fTyreR = evaluateTyreForce(deltaTr, deltaTDotR, this.rearKTyre_N_m, this.rearCTyre_Ns_m);

    const deltaZwR = zUr - zSr;
    this.rearKinematics.solveFromWheelCompressionInto(deltaZwR, vUr - vSr, this.rearKinScratch);
    this.rearShaftPort.evaluateInto(
      this.rearKinScratch.stroke_m,
      this.rearKinScratch.shaftVel_mps,
      this.rearKinematics.computeBushingNormalLoad(fTyreR, this.rearKinScratch.stroke_m),
      this.rearForceScratch,
    );
    const brakeR_N = this.rearBrakeForce(fTyreR);
    const driveR_N = this.rearDriveForce(this.currentTime_s, fTyreR);
    const fWheelR =
      this.rearKinematics.projectShaftForceToWheel(
        this.rearForceScratch.total_N,
        this.rearKinScratch.motionRatio,
      ) - this.rearLinkageCompression(brakeR_N, driveR_N, deltaZwR);

    const fGf = this.frontSprungMass_kg * GRAVITY_MPS2 * this.frontTerrainScratch.externalG;
    const fGr = this.rearSprungMass_kg * GRAVITY_MPS2 * this.rearTerrainScratch.externalG;
    // Ground forces act a centre-of-mass height below the body's inertia (weight transfer)
    const mG =
      this.frontCgLever_m * fGf +
      this.rearCgLever_m * fGr -
      (groundF_N + brakeR_N + driveR_N) * COMBINED_CG_HEIGHT_M;

    let aB: number;
    let alphaB: number;
    let aD: number;
    let alphaD = 0;

    if (this.riderEnabled && this.riderBodyParams !== null) {
      const rp = this.riderBodyParams;
      evaluateRiderForcesInto(
        rp,
        zB,
        thetaB,
        vB,
        omegaB,
        y[4]!,
        y[5]!,
        y[10]!,
        y[11]!,
        this.riderForceScratch,
      );
      const fLeg = this.riderForceScratch.fLeg_N;
      const fArm = this.riderForceScratch.fArm_N;
      const gTotal = fGf + fGr;
      const riderShare = rp.riderShare;

      aB =
        (fWheelF +
          fWheelR -
          fLeg -
          fArm -
          rp.mB_kg * GRAVITY_MPS2 -
          gTotal * (1 - riderShare)) /
        rp.mB_kg;
      alphaB =
        (lF * fWheelF + lR * fWheelR - rp.aLeg_m * fLeg - rp.aArm_m * fArm - mG) / rp.iB_kgm2;
      aD = (fLeg + fArm - rp.mD_kg * GRAVITY_MPS2 - gTotal * riderShare) / rp.mD_kg;
      alphaD = (rp.bLeg_m * fLeg + rp.bArm_m * fArm) / rp.iD_kgm2;
    } else {
      aB =
        (fWheelF + fWheelR - this.frameMass_kg * GRAVITY_MPS2 - (fGf + fGr)) / this.frameMass_kg;
      alphaB = (lF * fWheelF + lR * fWheelR - mG) / this.frameInertia_kgm2;
      aD = aB;
    }

    if (
      !Number.isFinite(aB) ||
      !Number.isFinite(alphaB) ||
      !Number.isFinite(aD) ||
      !Number.isFinite(alphaD) ||
      !Number.isFinite(deltaTf) ||
      !Number.isFinite(deltaTDotF) ||
      !Number.isFinite(deltaTr) ||
      !Number.isFinite(deltaTDotR)
    ) {
      throw new Error(
        `Non-finite telemetry in FullBikeSolver at t=${this.currentTime_s.toFixed(6)}s`,
      );
    }

    this.snapFrontSprungZ_m = zSf;
    this.snapRearSprungZ_m = zSr;
    this.snapFrontDeltaZw_m = deltaZwF;
    this.snapRearDeltaZw_m = deltaZwR;
    this.snapFrontTyreForce_N = fTyreF;
    this.snapRearTyreForce_N = fTyreR;
    this.snapFrameAcc_mps2 = aB;
    this.snapFrameAlpha_radps2 = alphaB;
    this.snapRiderAcc_mps2 = this.riderEnabled ? aD : aB;
    this.snapshotValid = true;
  }

  /** Populate a reusable TelemetrySampleCursor for either suspension end (zero allocation). */
  public writeEndTelemetrySample(end: SuspensionEnd, out: TelemetrySampleCursor): void {
    this.evaluateTelemetrySnapshot();
    const isFront = end === 'front';
    const kin = isFront ? this.frontKinScratch : this.rearKinScratch;
    const forces = isFront ? this.frontForceScratch : this.rearForceScratch;
    const maxStroke_m = isFront ? this.frontMaxStroke_m : this.rearMaxStroke_m;
    const fTyre = isFront ? this.snapFrontTyreForce_N : this.snapRearTyreForce_N;
    const lever_m = isFront ? this.frontFrameLever_m : this.rearFrameLever_m;
    const aSprung_mps2 = this.snapFrameAcc_mps2 + lever_m * this.snapFrameAlpha_radps2;

    out.time_s = this.currentTime_s;
    out.stroke_m = kin.stroke_m;
    out.strokePct = (kin.stroke_m / maxStroke_m) * 100;
    out.shaftVel_mps = kin.shaftVel_mps;
    out.wheelTravel_m = isFront ? this.snapFrontDeltaZw_m : this.snapRearDeltaZw_m;
    out.terrainZ_m = isFront
      ? this.frontTerrainScratch.elevation_m
      : this.rearTerrainScratch.elevation_m;
    out.sprungZ_m = isFront ? this.snapFrontSprungZ_m : this.snapRearSprungZ_m;
    out.unsprungZ_m = isFront ? this.state[2]! : this.state[3]!;
    out.sprungAccG = aSprung_mps2 / GRAVITY_MPS2;
    out.springForce_N = forces.spring_N + forces.endStopElastic_N;
    out.dampingForce_N = forces.damper_N;
    out.hboForce_N = forces.hbo_N;
    out.tyreForce_N = fTyre;
    out.rockerAngle_rad = kin.rockerAngle_rad;
    out.bottomOutActive = kin.stroke_m >= 0.98 * maxStroke_m;
    out.airborne = fTyre <= 1e-3;
  }

  /** Write either suspension end's current state directly into index `idx` of a TelemetrySlab. */
  public writeEndIntoSlab(end: SuspensionEnd, slab: TelemetrySlab, idx: number): void {
    this.evaluateTelemetrySnapshot();
    const isFront = end === 'front';
    const kin = isFront ? this.frontKinScratch : this.rearKinScratch;
    const forces = isFront ? this.frontForceScratch : this.rearForceScratch;
    const maxStroke_m = isFront ? this.frontMaxStroke_m : this.rearMaxStroke_m;
    const fTyre = isFront ? this.snapFrontTyreForce_N : this.snapRearTyreForce_N;
    const lever_m = isFront ? this.frontFrameLever_m : this.rearFrameLever_m;
    const aSprung_mps2 = this.snapFrameAcc_mps2 + lever_m * this.snapFrameAlpha_radps2;

    slab.time_s[idx] = this.currentTime_s;
    slab.stroke_m[idx] = kin.stroke_m;
    slab.strokePct[idx] = (kin.stroke_m / maxStroke_m) * 100;
    slab.shaftVel_mps[idx] = kin.shaftVel_mps;
    slab.wheelTravel_m[idx] = isFront ? this.snapFrontDeltaZw_m : this.snapRearDeltaZw_m;
    slab.terrainZ_m[idx] = isFront
      ? this.frontTerrainScratch.elevation_m
      : this.rearTerrainScratch.elevation_m;
    slab.sprungZ_m[idx] = isFront ? this.snapFrontSprungZ_m : this.snapRearSprungZ_m;
    slab.unsprungZ_m[idx] = isFront ? this.state[2]! : this.state[3]!;
    slab.sprungAccG[idx] = aSprung_mps2 / GRAVITY_MPS2;
    slab.springForce_N[idx] = forces.spring_N + forces.endStopElastic_N;
    slab.dampingForce_N[idx] = forces.damper_N;
    slab.hboForce_N[idx] = forces.hbo_N;
    slab.tyreForce_N[idx] = fTyre;
    slab.rockerAngle_rad[idx] = kin.rockerAngle_rad;
  }

  /** Populate a reusable ChassisSampleCursor with frame and rider kinematics (zero allocation). */
  public writeChassisSample(out: ChassisSampleCursor): void {
    this.evaluateTelemetrySnapshot();
    const invG = 1 / GRAVITY_MPS2;
    out.time_s = this.currentTime_s;
    out.frameHeave_m = this.state[0]!;
    out.framePitch_rad = this.state[1]!;
    out.riderHeave_m = this.state[4]!;
    out.riderPitch_rad = this.state[5]!;
    out.frameAccG = this.snapFrameAcc_mps2 * invG;
    out.riderAccG = this.snapRiderAcc_mps2 * invG;
  }

  /** Write frame and rider kinematics directly into index `idx` of a pre-allocated ChassisSlab. */
  public writeChassisIntoSlab(slab: ChassisSlab, idx: number): void {
    this.evaluateTelemetrySnapshot();
    const invG = 1 / GRAVITY_MPS2;
    slab.time_s[idx] = this.currentTime_s;
    slab.frameHeave_m[idx] = this.state[0]!;
    slab.framePitch_rad[idx] = this.state[1]!;
    slab.riderHeave_m[idx] = this.state[4]!;
    slab.riderPitch_rad[idx] = this.state[5]!;
    slab.frameAccG[idx] = this.snapFrameAcc_mps2 * invG;
    slab.riderAccG[idx] = this.snapRiderAcc_mps2 * invG;
  }

  /** ChassisDynamicsSolver default telemetry writer (populates front-end sample). */
  public writeTelemetrySample(out: TelemetrySampleCursor): void {
    this.writeEndTelemetrySample('front', out);
  }

  /**
   * Compute total coupled mechanical energy (kinetic + gravitational + front/rear springs/MCUs + tyres) [J]
   * for Gate 1 / Gate 4 post-landing energy decay checks.
   */
  public computeMechanicalEnergy_J(
    frontTerrainZ_m = 0,
    rearTerrainZ_m = frontTerrainZ_m,
  ): number {
    const zB = this.state[0]!;
    const thetaB = this.state[1]!;
    const zUf = this.state[2]!;
    const zUr = this.state[3]!;
    const vB = this.state[6]!;
    const omegaB = this.state[7]!;
    const vUf = this.state[8]!;
    const vUr = this.state[9]!;

    const zSf = this.offFront_m + zB + this.frontFrameLever_m * thetaB;
    const vSf = vB + this.frontFrameLever_m * omegaB;
    const zSr = this.offRear_m + zB + this.rearFrameLever_m * thetaB;
    const vSr = vB + this.rearFrameLever_m * omegaB;

    this.frontKinematics.solveFromWheelCompressionInto(zUf - zSf, vUf - vSf, this.frontKinScratch);
    this.rearKinematics.solveFromWheelCompressionInto(zUr - zSr, vUr - vSr, this.rearKinScratch);

    let ke =
      0.5 * this.frameMass_kg * vB * vB +
      0.5 * this.frameInertia_kgm2 * omegaB * omegaB +
      0.5 * this.frontUnsprungMass_kg * vUf * vUf +
      0.5 * this.rearUnsprungMass_kg * vUr * vUr;

    let peGrav =
      this.frameMass_kg * GRAVITY_MPS2 * zB +
      this.frontUnsprungMass_kg * GRAVITY_MPS2 * zUf +
      this.rearUnsprungMass_kg * GRAVITY_MPS2 * zUr;

    let peRider = 0;
    if (this.riderEnabled && this.riderBodyParams !== null) {
      const rp = this.riderBodyParams;
      const zD = this.state[4]!;
      const phiD = this.state[5]!;
      const vD = this.state[10]!;
      const omegaD = this.state[11]!;
      ke += 0.5 * rp.mD_kg * vD * vD + 0.5 * rp.iD_kgm2 * omegaD * omegaD;
      peGrav += rp.mD_kg * GRAVITY_MPS2 * zD;
      peRider = evaluateRiderPotentialEnergy(rp, zB, thetaB, zD, phiD);
    }

    const peSusp =
      this.frontShaftPort.evaluatePotentialEnergy(this.frontKinScratch.stroke_m, 'dynamic') +
      this.rearShaftPort.evaluatePotentialEnergy(this.rearKinScratch.stroke_m, 'dynamic');

    const peTyre =
      evaluateTyrePotentialEnergy(frontTerrainZ_m - zUf, this.frontKTyre_N_m) +
      evaluateTyrePotentialEnergy(rearTerrainZ_m - zUr, this.rearKTyre_N_m);

    // Suppress unused constant lint while documenting 6-DOF block split
    void DOF_COUNT;
    return ke + peGrav + peRider + peSusp + peTyre;
  }
}

export interface RunFullBikeTrailSimulationOptions {
  /** Base integration step [s] (default 0.001 = 1000 Hz). */
  readonly baseDt_s?: number;
  /** Disable adaptive substepping (used for uniform high-rate convergence references). */
  readonly disableAdaptiveSubstepping?: boolean;
  /** Output TelemetrySlab & ChassisSlab sample rate [Hz] (default 500 Hz). */
  readonly sampleRate_Hz?: number;
  /** Enable sprung rider body on legs and arms (defaults to true in M6-03; false locks rider to frame). */
  readonly riderEnabled?: boolean;
  /** Pitch inertia dynamic index I_b / (M * |a_f * a_r|) when rider is locked (default 1.0). */
  readonly dynamicIndex?: number;
  /** Sample rear terrain at t instead of max(0, t - L_wb / v). */
  readonly disableRearDelay?: boolean;
  /** Brake with the single-end model's fixed G-load, for comparison with models without geometry. */
  readonly singleEndBrakingLoad?: boolean;
}

export interface FullBikeTrailSimulationResult {
  readonly ends: Readonly<Record<SuspensionEnd, EndRunResult>>;
  readonly chassis: ChassisSlab;
  readonly riderKpis: RiderKpiSummary;
  readonly computeTime_ms: number;
}

/**
 * Run a complete deterministic coupled Full-Bike Trail Run simulation and pack both ends'
 * TelemetrySlabs plus the shared 500 Hz ChassisSlab.
 */
export function runFullBikeTrailSimulation(
  setup: BikeSetupTuning,
  trailConfig: TrailRunConfig,
  options: RunFullBikeTrailSimulationOptions = {},
): FullBikeTrailSimulationResult {
  validateBikeSetup(setup);
  const t0 = typeof performance !== 'undefined' ? performance.now() : Date.now();
  const meta = TRAIL_SCENARIOS[trailConfig.scenarioId];
  const frontModel = SUSPENSION_MODELS[setup.front.platformId];
  const rearModel = SUSPENSION_MODELS[setup.rear.platformId];

  const baseDt_s = options.baseDt_s ?? BASE_PHYSICS_DT_S;
  const sampleRate_Hz = options.sampleRate_Hz ?? OUTPUT_SAMPLE_RATE_HZ;
  const duration_s = meta.duration_s;

  const stepsPerSample = Math.max(1, Math.round(1 / (sampleRate_Hz * baseDt_s)));
  const totalSamples = Math.floor(duration_s * sampleRate_Hz) + 1;

  const frontSag = solveStaticSag(setup.front);
  const rearSag = solveStaticSag(setup.rear);
  const frontCurves = computeStaticCurves(setup.front);
  const rearCurves = computeStaticCurves(setup.rear);

  const solver = new FullBikeSolver(setup, {
    terrainMode: 'trail',
    trailConfig,
    riderEnabled: options.riderEnabled,
    dynamicIndex: options.dynamicIndex,
    disableRearDelay: options.disableRearDelay,
    singleEndBrakingLoad: options.singleEndBrakingLoad,
    disableAdaptiveSubstepping: options.disableAdaptiveSubstepping,
  });

  const startTerrain = { elevation_m: 0, velocity_mps: 0, externalG: 0 };
  sampleTerrainInto(
    trailConfig.scenarioId,
    0,
    trailConfig.riderSpeed_mps,
    'front',
    setup.front.wheelSetup,
    startTerrain,
  );
  solver.initializeAtStaticEquilibrium(frontSag, rearSag, startTerrain.elevation_m);

  const frontSlab = allocateTelemetrySlab(totalSamples, sampleRate_Hz, duration_s);
  const rearSlab = allocateTelemetrySlab(totalSamples, sampleRate_Hz, duration_s);
  const chassisSlab = allocateChassisSlab(totalSamples, sampleRate_Hz, duration_s);

  solver.writeEndIntoSlab('front', frontSlab, 0);
  solver.writeEndIntoSlab('rear', rearSlab, 0);
  solver.writeChassisIntoSlab(chassisSlab, 0);

  let simTime_s = 0;
  for (let sampleIdx = 1; sampleIdx < totalSamples; sampleIdx++) {
    for (let k = 0; k < stepsPerSample; k++) {
      solver.stepRK4(simTime_s, baseDt_s);
      simTime_s += baseDt_s;
    }
    solver.writeEndIntoSlab('front', frontSlab, sampleIdx);
    solver.writeEndIntoSlab('rear', rearSlab, sampleIdx);
    solver.writeChassisIntoSlab(chassisSlab, sampleIdx);
  }

  const frontHitWindows = getScenarioHitWindows(
    trailConfig.scenarioId,
    trailConfig.riderSpeed_mps,
  );
  const rearDelay_s = solver.getRearDelay_s();
  const rearHitWindows =
    rearDelay_s > 0
      ? frontHitWindows.map(([w0, w1]) => [w0 + rearDelay_s, w1 + rearDelay_s] as const)
      : frontHitWindows;

  const frontKpis = computeRunKpis(
    frontSlab,
    frontSag,
    frontModel.maxStroke_m,
    frontHitWindows,
    solver.getEndAccelerationStats('front'),
  );
  const rearKpis = computeRunKpis(
    rearSlab,
    rearSag,
    rearModel.maxStroke_m,
    rearHitWindows,
    solver.getEndAccelerationStats('rear'),
  );

  const riderAccStats = solver.getRiderAccelerationStats();
  const riderKpis: RiderKpiSummary = {
    peakRiderAccG: riderAccStats.peakAbsG,
    rmsRiderAccG: riderAccStats.rmsG,
  };

  const t1 = typeof performance !== 'undefined' ? performance.now() : Date.now();

  return {
    ends: {
      front: {
        staticSag: frontSag,
        kpis: frontKpis,
        curves: frontCurves,
        slab: frontSlab,
      },
      rear: {
        staticSag: rearSag,
        kpis: rearKpis,
        curves: rearCurves,
        slab: rearSlab,
      },
    },
    chassis: chassisSlab,
    riderKpis,
    computeTime_ms: t1 - t0,
  };
}
