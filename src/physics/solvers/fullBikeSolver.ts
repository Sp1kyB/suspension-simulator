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
  BRAKE_LOCKUP_DEMAND_FACTOR,
  CASSETTE_COG_TEETH,
  CHAINRING_TEETH,
  COMBINED_CG_HEIGHT_M,
  FREEHUB_ENGAGE_BAND_RADPS,
  GLOBAL_CHASSIS_SPEC,
  GRAVITY_MPS2,
  MAX_SHAFT_SPEED_MPS,
  M_PER_MM,
  PEDAL_DRIVE_COG_TEETH,
  REAR_COG_TEETH,
  RIDER_TORSO_CG_HEIGHT_ABOVE_CONTACTS_M,
  STANDALONE_PEDAL_SPEED_RATIO,
  SUSPENSION_MODELS,
  TRAIL_SCENARIOS,
  TYRE_GRIP_COEFFICIENT,
  TYRE_LONGITUDINAL_STIFFNESS_FACTOR,
  WHEEL_SETUP_CHASSIS_PROFILES,
  WHEEL_SLIP_REG_SPEED_MPS,
  computeSprungMass_kg,
  getUnsprungMass_kg,
} from '../constants/oemSpecs';
import {
  type ForkKinematicsAdapter,
  type HorstLinkHermiteLut,
  type KinematicsAdapter,
  createKinematicsAdapterForPlatform,
  createKinematicsScratch,
  createPitchedForkScratch,
  computeForkLean_rad,
  getHorstLinkLut,
  isForkKinematicsAdapter,
} from '../kinematics';
import {
  type ChassisAccelerationStats,
  RunExtremesTracker,
  computeRunKpis,
} from '../kpi/computeKpis';
import {
  evaluateBrakingDecel_g,
  evaluateExternalG,
  getScenarioHitWindows,
  sampleTerrainInto,
} from '../tracks/scenarios';
import {
  BASE_PHYSICS_DT_S,
  OUTPUT_SAMPLE_RATE_HZ,
  allocateTelemetrySlab,
} from './quarterBikeSolver';
import {
  computeStaticCurves,
  solveStaticSag,
  solveUnloadedTopOutStroke,
} from './staticSagSolver';
import {
  EIGENVALUE_STEP_LIMIT,
  type EndMotion,
  MAX_SUBSTEPS,
  boundWheelDamping_Ns_m,
  createEndMotion,
  selectZoneTicks,
} from './substepControl';

const STATE_LENGTH = 14;
const LEGACY_STATE_LENGTH = 12;
const DOF_COUNT = 8;
const IDX_OMEGA_F = 12;
const IDX_OMEGA_R = 13;
const ACC_FRONT_IDX = 0;
const ACC_REAR_IDX = 1;
const ACC_FRAME_IDX = 2;
const ACC_RIDER_IDX = 3;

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

function clampMagnitude(value: number, limit: number): number {
  return value > limit ? limit : value < -limit ? -limit : value;
}

/** Forces and motion of one suspension end at the last evaluated state. */
interface EndEvaluation extends EndMotion {
  /** World elevation of the frame end [m] */
  sprungZ_m: number;
  /** Wheel compression relative to the frame [m] */
  deltaZw_m: number;
  tyreForce_N: number;
  /** Horizontal ground force on the contact patch, + forward [N] */
  groundForce_N: number;
  /** Net vertical force between wheel and frame [N] */
  wheelForce_N: number;
  /** Wheel angular velocity [rad/s] (+ forward rolling) (T-10) */
  wheelOmega_radps: number;
  /** Dimensionless longitudinal slip ratio kappa [-] (+ wheelspin, - braking slip) (T-10) */
  tyreSlipRatio: number;
  /** Net axle torque I_w * d(omega)/dt [N*m] (T-10) */
  wheelAlpha_radps2: number;
}

function createEndEvaluation(): EndEvaluation {
  return {
    ...createEndMotion(),
    sprungZ_m: 0,
    deltaZw_m: 0,
    tyreForce_N: 0,
    groundForce_N: 0,
    wheelForce_N: 0,
    wheelOmega_radps: 0,
    tyreSlipRatio: 0,
    wheelAlpha_radps2: 0,
  };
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
  /** Pedal steadily from t = 0; defaults to trailConfig.pedalling when omitted (#91). */
  readonly pedalling?: PedallingInput;
  /** Enable wheel rotational inertia & longitudinal slip ODE states (defaults to true, T-10). */
  readonly wheelSpinEnabled?: boolean;
  /**
   * Press on the tyre square to the ground, so a bump also pushes the wheel back (defaults to true,
   * F-06). False keeps the contact vertical, as the single-end model has it.
   */
  readonly stepImpactEnabled?: boolean;
  /** Let pitch and fork dive change the head angle and wheelbase (defaults to true, F-08). */
  readonly dynamicHeadAngleEnabled?: boolean;
  /** Forward ground speed [m/s] for wheel rotation when not running a trail scenario (defaults to 0). */
  readonly groundSpeed_mps?: number;
}

export interface PedallingInput {
  /** Crank torque averaged over a turn [N*m]; it swings from 0 to twice this, twice per turn. */
  readonly meanCrankTorque_Nm: number;
  readonly cadence_rpm: number;
}

/**
 * Coupled Full-Bike dynamics solver implementing ChassisDynamicsSolver.
 * Pre-allocated 14-element state vector:
 *   y = [z_b, theta_b, z_uf, z_ur, z_d, phi_d, v_b, omega_b, v_uf, v_ur, v_d, omega_d, omega_wf, omega_wr]
 * where z_b, theta_b are frame heave [m] and pitch [rad] (+ nose-up) relative to static sag,
 * z_uf, z_ur are front and rear wheel vertical world elevations [m], z_d, phi_d are rider
 * heave [m] and pitch [rad] relative to static sag (locked at 0 when riderEnabled is false),
 * and omega_wf, omega_wr are front and rear wheel angular velocities [rad/s] (+ forward rolling, T-10).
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
  public frontWheelRadius_m = 0;
  public rearWheelRadius_m = 0;
  public frontWheelInertia_kgm2 = 0;
  public rearWheelInertia_kgm2 = 0;

  private frontTuning: SuspensionTuningParams;
  private rearTuning: SuspensionTuningParams;
  private readonly dynamicIndex: number;
  private readonly disableRearDelay: boolean;
  private readonly disableAdaptiveSubstepping: boolean;
  private readonly terrainMode: 'trail' | 'flatZero';
  private readonly trailConfig: TrailRunConfig | null;

  private readonly singleEndBrakingLoad: boolean;
  private readonly pedalling: PedallingInput | null;
  private readonly wheelSpinEnabled: boolean;
  private readonly stepImpactEnabled: boolean;
  private readonly dynamicHeadAngleEnabled: boolean;
  private groundSpeed_mps = 0;
  private driveCogTeeth = PEDAL_DRIVE_COG_TEETH;

  private totalMass_kg = 0;
  /** Forward travel of the front contact patch per metre of fork-side wheel compression [-] */
  private frontPatchSlope = 0;
  /** The fork whose lean follows the frame's pitch; null on the 1:1 bench or when that is off (F-08) */
  private pitchedFork: ForkKinematicsAdapter | null = null;
  /** How far static sag sets the front axle back along the ground [m] (F-08) */
  private frontSagSetback_m = 0;
  /** Slope dz/dx of the path each wheel rolls along, at the sampled instant [-] (F-06) */
  private frontGroundSlope = 0;
  private rearGroundSlope = 0;
  /** Null on the 1:1 bench, which has no linkage */
  private rearLut: HorstLinkHermiteLut | null = null;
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
  private readonly frontKinScratch = createPitchedForkScratch();
  private readonly rearKinScratch = createKinematicsScratch();

  private readonly frontTerrainScratch = { elevation_m: 0, velocity_mps: 0, externalG: 0 };
  private readonly rearTerrainScratch = { elevation_m: 0, velocity_mps: 0, externalG: 0 };
  private frontTerrainScratchTime_s = Number.NaN;
  private rearTerrainScratchTime_s = Number.NaN;
  /** Cornering or braking load on the rear end now: it acts on the whole bike, so it has no delay [g] */
  private rearExternalG = 0;

  private readonly frontEval = createEndEvaluation();
  private readonly rearEval = createEndEvaluation();

  // Accelerations of the latest telemetry snapshot; its forces stay in the scratch structs above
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
  private readonly frontExtremes = new RunExtremesTracker();
  private readonly rearExtremes = new RunExtremesTracker();

  /** Extra inertia of front wheel motion relative to the frame [kg] (F-07) */
  private frontRelativeInertia_kg = 0;
  /** Inverse mass seen by a force between the front wheel and the frame, without that inertia [1/kg] */
  private frontRelativeCompliance = 0;
  // Relative wheel accelerations per unit wheel force, for the substep guard [1/kg]
  private complianceFF = 0;
  private complianceFR = 0;
  private complianceRR = 0;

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
    const rawPedalling = options.pedalling ?? options.trailConfig?.pedalling ?? null;
    this.pedalling =
      rawPedalling && rawPedalling.meanCrankTorque_Nm > 0 && rawPedalling.cadence_rpm > 0
        ? rawPedalling
        : null;
    this.wheelSpinEnabled = options.wheelSpinEnabled ?? true;
    this.stepImpactEnabled = options.stepImpactEnabled ?? true;
    this.dynamicHeadAngleEnabled = options.dynamicHeadAngleEnabled ?? true;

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
    this.selectPitchedFork();
    if (options.groundSpeed_mps !== undefined) {
      this.groundSpeed_mps = options.groundSpeed_mps;
    } else if (this.terrainMode === 'trail' && this.trailConfig) {
      this.groundSpeed_mps = this.trailConfig.riderSpeed_mps;
    } else if (this.pedalling !== null) {
      // Standalone pedalling without a trail scenario uses the 32/21 review gear and rolls at
      // STANDALONE_PEDAL_SPEED_RATIO of its target speed so the freehub stays engaged (#91)
      const targetWheelOmega_radps =
        (((this.pedalling.cadence_rpm * 2 * Math.PI) / 60) * CHAINRING_TEETH) / REAR_COG_TEETH;
      this.groundSpeed_mps =
        STANDALONE_PEDAL_SPEED_RATIO * targetWheelOmega_radps * this.rearWheelRadius_m;
    } else {
      this.groundSpeed_mps = 0;
    }
    this.driveCogTeeth = this.selectDriveCogTeeth(options.groundSpeed_mps !== undefined || (this.terrainMode === 'trail' && this.trailConfig !== null));
    this.updateRelativeInertia();

    const frontSag = solveStaticSag(setup.front);
    const rearSag = solveStaticSag(setup.rear);
    this.initializeAtStaticEquilibrium(frontSag, rearSag, 0);
  }

  private selectPitchedFork(): void {
    this.pitchedFork =
      this.dynamicHeadAngleEnabled && isForkKinematicsAdapter(this.frontKinematics)
        ? this.frontKinematics
        : null;
  }

  /** Set the heights and fork setback of static sag, from which frame heave and pitch are measured. */
  private setSagReference(front: StaticSagResult, rear: StaticSagResult, terrainZ_m: number): void {
    this.offFront_m = terrainZ_m + front.eqSprungZ_m;
    this.offRear_m = terrainZ_m + rear.eqSprungZ_m;
    this.frontSagSetback_m = this.pitchedFork
      ? this.pitchedFork.solveAxleForwardRollFromStroke(front.staticSag_m)
      : 0;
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
    this.frontWheelRadius_m = geom.frontWheelRadius_mm * M_PER_MM;
    this.rearWheelRadius_m = geom.rearWheelRadius_mm * M_PER_MM;
    this.frontWheelInertia_kgm2 = chassis.wheelInertiaFront_kgm2;
    this.rearWheelInertia_kgm2 = chassis.wheelInertiaRear_kgm2;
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
    this.frontExtremes.reset();
    this.rearExtremes.reset();
  }

  /**
   * Set the 14-element state vector explicitly (or 12-element chassis state, seeding wheels at
   * free-rolling omega = v / R) and reset simulation clock & acceleration stats.
   */
  public setState(nextState: ArrayLike<number>, t_s = 0): void {
    if (nextState.length !== STATE_LENGTH && nextState.length !== LEGACY_STATE_LENGTH) {
      throw new RangeError(
        `FullBikeSolver.setState expects ${STATE_LENGTH} (or ${LEGACY_STATE_LENGTH}) elements, got ${nextState.length}`,
      );
    }
    for (let i = 0; i < nextState.length; i++) {
      this.state[i] = nextState[i]!;
    }
    if (nextState.length === LEGACY_STATE_LENGTH) {
      this.seedFreeRollingWheelSpeeds();
    }
    this.currentTime_s = t_s;
    this.snapshotValid = false;
    this.resetAccelerationStats();
  }

  private seedFreeRollingWheelSpeeds(): void {
    if (!this.wheelSpinEnabled || this.groundSpeed_mps <= 0) {
      this.state[IDX_OMEGA_F] = 0;
      this.state[IDX_OMEGA_R] = 0;
      return;
    }
    this.state[IDX_OMEGA_F] = this.groundSpeed_mps / this.frontWheelRadius_m;
    this.state[IDX_OMEGA_R] = this.groundSpeed_mps / this.rearWheelRadius_m;
  }

  /**
   * Initialize resting at isothermal static sag on a given starting terrain elevation z0 [m].
   * Matches half.mjs: y[0] = 0, y[1] = 0, y[2] = z0 + eqUnsprungZ_f, y[3] = z0 + eqUnsprungZ_r,
   * off_f = z0 + eqSprungZ_f, off_r = z0 + eqSprungZ_r, rider states = 0, and wheels rolling at v / R.
   */
  public initializeAtStaticEquilibrium(
    frontSag: StaticSagResult,
    rearSag: StaticSagResult,
    initialTerrainZ_m = 0,
  ): void {
    this.setSagReference(frontSag, rearSag, initialTerrainZ_m);

    this.state.fill(0);
    this.state[2] = initialTerrainZ_m + frontSag.eqUnsprungZ_m;
    this.state[3] = initialTerrainZ_m + rearSag.eqUnsprungZ_m;
    this.seedFreeRollingWheelSpeeds();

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
    this.setSagReference(frontSag, rearSag, terrainZ_m);

    const frontTopOut_m = solveUnloadedTopOutStroke(this.frontTuning);
    const rearTopOutTravel_m = this.rearKinematics.solveWheelTravelFromStroke(
      solveUnloadedTopOutStroke(this.rearTuning),
    );

    const dZr = dropHeight_m - rearTopOutTravel_m - this.offRear_m;
    let dZf =
      dropHeight_m -
      this.frontKinematics.solveWheelTravelFromStroke(frontTopOut_m) -
      this.offFront_m;
    let thetaB = (dZf - dZr) / this.wheelbase_m;
    if (this.pitchedFork !== null) {
      // The fork's lean sets how high the front hangs, which sets the lean. Each pass shrinks the error
      // by about the setback over the wheelbase, under 0.1
      for (let i = 0; i < 16; i++) {
        const lean_rad = computeForkLean_rad(thetaB);
        const travel_m =
          frontTopOut_m * Math.sin(this.pitchedFork.hta_rad - lean_rad) +
          this.frontSagSetback_m * lean_rad;
        dZf = dropHeight_m - travel_m - this.offFront_m;
        thetaB = (dZf - dZr) / this.wheelbase_m;
      }
    }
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
    this.seedFreeRollingWheelSpeeds();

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
    this.selectPitchedFork();
    this.frontShaftPort.patchTuning(setup.front);
    this.rearShaftPort.patchTuning(setup.rear);
    this.updateRelativeInertia();
  }

  /** Inertia of the front wheel's fore-aft motion, and the compliances the substep guard needs. */
  private updateRelativeInertia(): void {
    const lF = this.frontFrameLever_m;
    const lR = this.rearFrameLever_m;
    const invM = 1 / this.frameMass_kg;
    const invI = 1 / this.frameInertia_kgm2;
    const front = invM + lF * lF * invI + 1 / this.frontUnsprungMass_kg;
    const rear = invM + lR * lR * invI + 1 / this.rearUnsprungMass_kg;
    const cross = invM + lF * lR * invI;
    const inertia_kg = this.frontKinematics.relativeInertiaFactor * this.frontUnsprungMass_kg;
    const shared = 1 / (1 + inertia_kg * front);

    this.frontRelativeInertia_kg = inertia_kg;
    this.frontRelativeCompliance = front;
    this.complianceFF = front * shared;
    this.complianceFR = cross * shared;
    this.complianceRR = rear - inertia_kg * cross * cross * shared;
  }

  /** Upper bound of the fastest decay rate of the coupled shafts and spinning wheels over h_s [1/s] (#158, T-10). */
  private boundEigenvalue(h_s: number): number {
    const cF = boundWheelDamping_Ns_m(this.frontShaftPort, this.frontEval, h_s);
    const cR = boundWheelDamping_Ns_m(this.rearShaftPort, this.rearEval, h_s);
    const trace = this.complianceFF * cF + this.complianceRR * cR;
    const det =
      (this.complianceFF * this.complianceRR - this.complianceFR * this.complianceFR) * cF * cR;
    let lambda = 0.5 * (trace + Math.sqrt(Math.max(0, trace * trace - 4 * det)));

    if (this.wheelSpinEnabled) {
      const hasGroundSpeed = Math.abs(this.groundSpeed_mps) > 1e-6;
      const frontActive =
        hasGroundSpeed || Math.abs(this.state[IDX_OMEGA_F]!) > 1e-6 || this.brakeDemand_N > 0;
      const rearActive =
        hasGroundSpeed ||
        Math.abs(this.state[IDX_OMEGA_R]!) > 1e-6 ||
        this.brakeDemand_N > 0 ||
        this.pedalling !== null;
      if (frontActive || rearActive) {
        const denom_mps = Math.max(Math.abs(this.groundSpeed_mps), WHEEL_SLIP_REG_SPEED_MPS);
        // Steepest longitudinal slip-traction decay rate d(-R*F_x)/d(omega) / I_w <= k_slip * F_z * R^2 / (I_w * v_denom)
        // plus smooth brake-lockup regularisation near omega = 0.
        const slipScale = TYRE_LONGITUDINAL_STIFFNESS_FACTOR / denom_mps;
        if (frontActive) {
          const rF = this.frontWheelRadius_m;
          const lambdaSpinF =
            (this.frontEval.tyreForce_N * slipScale * rF * rF +
              (BRAKE_FRONT_SHARE * this.brakeDemand_N * rF * rF) / WHEEL_SLIP_REG_SPEED_MPS) /
            this.frontWheelInertia_kgm2;
          if (lambdaSpinF > lambda) lambda = lambdaSpinF;
        }
        if (rearActive) {
          const rR = this.rearWheelRadius_m;
          const lambdaSpinR =
            (this.rearEval.tyreForce_N * slipScale * rR * rR +
              ((1 - BRAKE_FRONT_SHARE) * this.brakeDemand_N * rR * rR) / WHEEL_SLIP_REG_SPEED_MPS) /
            this.rearWheelInertia_kgm2;
          if (lambdaSpinR > lambda) lambda = lambdaSpinR;
        }
      }
    }
    return lambda;
  }

  /**
   * Next substep in ticks of dt_s / MAX_SUBSTEPS from the stage-1 state; the stiffer end governs the
   * whole bike, and the eigenvalue guard sees both ends through the frame they share.
   */
  private selectSubstepTicks(dt_s: number): number {
    const tick_s = dt_s / MAX_SUBSTEPS;
    let ticks = Math.min(
      selectZoneTicks(this.frontEval, this.frontMaxStroke_m, dt_s),
      selectZoneTicks(this.rearEval, this.rearMaxStroke_m, dt_s),
    );
    while (ticks > 1 && ticks * tick_s * this.boundEigenvalue(ticks * tick_s) > EIGENVALUE_STEP_LIMIT) {
      ticks >>= 1;
    }
    return ticks;
  }

  /** Braking Bumps is the only course ridden on the brakes. */
  private brakesAtContactPatches(): boolean {
    return this.trailConfig?.scenarioId === 'brakingBumps' && !this.singleEndBrakingLoad;
  }

  /**
   * Evaluate dimensionless longitudinal slip ratio kappa [-] and horizontal ground force F_x [N]
   * (+ forward) from wheel spin omega [rad/s] and tyre normal load F_z [N] (T-10 / #125).
   */
  private evaluateWheelLongitudinalContact(
    omega_radps: number,
    wheelRadius_m: number,
    tyreForce_N: number,
    out: EndEvaluation,
  ): number {
    const vCircum_mps = omega_radps * wheelRadius_m;
    const vGround_mps = this.groundSpeed_mps;
    const denom_mps = Math.max(
      Math.abs(vGround_mps),
      Math.abs(vCircum_mps),
      WHEEL_SLIP_REG_SPEED_MPS,
    );
    const slipRatio = (vCircum_mps - vGround_mps) / denom_mps;
    out.wheelOmega_radps = omega_radps;
    out.tyreSlipRatio = slipRatio;
    if (tyreForce_N <= 0) return 0;
    return (
      TYRE_GRIP_COEFFICIENT *
      tyreForce_N *
      Math.tanh((TYRE_LONGITUDINAL_STIFFNESS_FACTOR / TYRE_GRIP_COEFFICIENT) * slipRatio)
    );
  }

  /**
   * Caliper braking torque opposing wheel rotation [N*m]. Riders modulate lever pressure across
   * chatter so the wheel holds its available grip envelope instead of locking dead mid-air; when
   * brake demand genuinely exceeds static available grip (skid / lock-up test), full torque applies.
   */
  private brakeTorque_Nm(
    demandForce_N: number,
    tyreForce_N: number,
    wheelRadius_m: number,
    omega_radps: number,
  ): number {
    if (demandForce_N <= 0 || tyreForce_N <= 1e-3) return 0;
    const gripLimit_N = TYRE_GRIP_COEFFICIENT * tyreForce_N;
    // Modulate caliper squeeze to available patch grip during normal modulated trail braking;
    // if brake demand exceeds BRAKE_LOCKUP_DEMAND_FACTOR (1.2x) static grip on a loaded wheel,
    // allow full lock-up torque.
    const staticEndLoad_N = 0.5 * this.totalMass_kg * GRAVITY_MPS2;
    const overBraked =
      demandForce_N > BRAKE_LOCKUP_DEMAND_FACTOR * TYRE_GRIP_COEFFICIENT * staticEndLoad_N;
    const appliedForce_N = overBraked ? demandForce_N : Math.min(demandForce_N, gripLimit_N);
    return (
      -appliedForce_N *
      wheelRadius_m *
      Math.tanh((omega_radps * wheelRadius_m) / WHEEL_SLIP_REG_SPEED_MPS)
    );
  }

  /**
   * Choose the rear cassette cog [teeth] that keeps the freehub engaged at the active ground speed
   * and cadence, defaulting to the owner-specified 10T standard cog at high speed and to the 21T
   * reference cog when pedalling is invoked standalone without a trail speed (#91).
   */
  private selectDriveCogTeeth(hasExplicitGroundSpeed: boolean): number {
    if (this.pedalling === null) return PEDAL_DRIVE_COG_TEETH;
    if (!hasExplicitGroundSpeed) return REAR_COG_TEETH;
    const crankOmega_radps = (this.pedalling.cadence_rpm * 2 * Math.PI) / 60;
    if (crankOmega_radps <= 0 || this.groundSpeed_mps <= 0) return PEDAL_DRIVE_COG_TEETH;
    const neededWheelOmega_radps =
      this.groundSpeed_mps / this.rearWheelRadius_m + FREEHUB_ENGAGE_BAND_RADPS;
    const maxEngagedCog = (CHAINRING_TEETH * crankOmega_radps) / neededWheelOmega_radps;
    let chosen = PEDAL_DRIVE_COG_TEETH;
    for (let i = 0; i < CASSETTE_COG_TEETH.length; i += 1) {
      const cog = CASSETTE_COG_TEETH[i]!;
      if (cog <= maxEngagedCog) {
        chosen = cog;
      } else {
        break;
      }
    }
    return chosen;
  }

  /** Instantaneous rear axle drive torque from the chain and freehub [N*m] (>= 0). */
  private rearDriveTorque_Nm(t_s: number, omegaRear_radps: number): number {
    if (this.pedalling === null) return 0;
    const crankOmega_radps = (this.pedalling.cadence_rpm * 2 * Math.PI) / 60;
    const crankAngle_rad = crankOmega_radps * t_s;
    const crankTorque_Nm =
      this.pedalling.meanCrankTorque_Nm * (1 - Math.cos(2 * crankAngle_rad));
    // Freehub pawl engagement using the selected rear cog (standard 10T top cog):
    // Strictly zero drive when the wheel outruns the cog (omegaRear >= targetWheelOmega),
    // smoothly engaging over FREEHUB_ENGAGE_BAND_RADPS below targetWheelOmega.
    const cogTeeth = this.driveCogTeeth;
    const targetWheelOmega_radps = (crankOmega_radps * CHAINRING_TEETH) / cogTeeth;
    let freehubEngagement = 1.0;
    if (this.wheelSpinEnabled && targetWheelOmega_radps > 0) {
      if (omegaRear_radps >= targetWheelOmega_radps) {
        freehubEngagement = 0;
      } else {
        const margin_radps = targetWheelOmega_radps - omegaRear_radps;
        if (margin_radps < FREEHUB_ENGAGE_BAND_RADPS) {
          const u = margin_radps / FREEHUB_ENGAGE_BAND_RADPS;
          freehubEngagement = u * u * (3 - 2 * u);
        }
      }
    }
    return ((crankTorque_Nm * cogTeeth) / CHAINRING_TEETH) * freehubEngagement;
  }

  /**
   * Quasi-static horizontal ground force fallback when wheelSpinEnabled is false [N] (+ forward).
   */
  private frontGroundForceQuasiStatic(tyreForce_N: number): number {
    if (this.brakeDemand_N === 0) return 0;
    return -Math.min(BRAKE_FRONT_SHARE * this.brakeDemand_N, TYRE_GRIP_COEFFICIENT * tyreForce_N);
  }

  private rearBrakeForceQuasiStatic(tyreForce_N: number): number {
    if (this.brakeDemand_N === 0) return 0;
    return -Math.min(
      (1 - BRAKE_FRONT_SHARE) * this.brakeDemand_N,
      TYRE_GRIP_COEFFICIENT * tyreForce_N,
    );
  }

  private rearDriveForceQuasiStatic(t_s: number, tyreForce_N: number): number {
    if (this.pedalling === null) return 0;
    return Math.min(
      this.rearDriveTorque_Nm(t_s, 0) / this.rearWheelRadius_m,
      TYRE_GRIP_COEFFICIENT * tyreForce_N,
    );
  }

  /** Force with which the rear linkage turns ground forces into suspension compression [N]. */
  private rearLinkageCompression(
    brake_N: number,
    drive_N: number,
    axlePush_N: number,
    deltaZw_m: number,
  ): number {
    if (this.rearLut === null) return 0;
    const deltaZw_mm = deltaZw_m / M_PER_MM;
    let force_N = 0;
    if (brake_N !== 0) force_N += brake_N * this.rearLut.evaluateBrakePatchSlope(deltaZw_mm);
    if (drive_N !== 0) force_N += drive_N * this.rearLut.evaluateDrivePatchSlope(deltaZw_mm);
    if (axlePush_N !== 0) force_N += axlePush_N * this.rearLut.evaluateAxleSlope(deltaZw_mm);
    return force_N;
  }

  /**
   * Slope of the path a wheel rolls along, from how fast it lifts the wheel. The path is that of a
   * rigid circle, so the contact force is square to it and points at the axle (F-06). The 1:1 bench
   * moves its posts straight up, and has none.
   */
  private groundSlope(pathVelocity_mps: number): number {
    const speed_mps = this.trailConfig?.riderSpeed_mps ?? 0;
    return this.stepImpactEnabled && this.rearLut !== null && speed_mps > 0
      ? pathVelocity_mps / speed_mps
      : 0;
  }

  /** Vertical tyre force [N] with the tyre squeezed along the normal of ground of slope `slope`. */
  private tyreForceOnSlope(
    defl_m: number,
    deflVel_mps: number,
    slope: number,
    k_N_m: number,
    c_Ns_m: number,
  ): number {
    if (slope === 0) return evaluateTyreForce(defl_m, deflVel_mps, k_N_m, c_Ns_m);
    const cosTilt = 1 / Math.sqrt(1 + slope * slope);
    return cosTilt * evaluateTyreForce(defl_m * cosTilt, deflVel_mps * cosTilt, k_N_m, c_Ns_m);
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
      this.frontGroundSlope = this.groundSlope(this.frontTerrainScratch.velocity_mps);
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
    this.rearExternalG =
      this.terrainMode === 'trail' && this.trailConfig && !this.brakesAtContactPatches()
        ? evaluateExternalG(
            this.trailConfig.scenarioId,
            Math.max(0, t_s),
            this.trailConfig.riderSpeed_mps,
            'rear',
          )
        : 0;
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
      this.rearGroundSlope = this.groundSlope(this.rearTerrainScratch.velocity_mps);
      return;
    }
    this.rearTerrainScratch.elevation_m = 0;
    this.rearTerrainScratch.velocity_mps = 0;
  }

  /** Fork stroke and speed, the axle's fore-aft slope and the front lever's change, in `frontKinScratch`. */
  private solveFrontKinematics(
    deltaZw_m: number,
    deltaZwVel_mps: number,
    pitch_rad: number,
    pitchRate_radps: number,
  ): void {
    const kin = this.frontKinScratch;
    if (this.pitchedFork !== null) {
      this.pitchedFork.solvePitchedInto(
        deltaZw_m,
        deltaZwVel_mps,
        pitch_rad,
        pitchRate_radps,
        this.frontSagSetback_m,
        kin,
      );
      return;
    }
    this.frontKinematics.solveFromWheelCompressionInto(deltaZw_m, deltaZwVel_mps, kin);
    kin.leverShift_m = 0;
    kin.axleSlope = this.frontPatchSlope;
  }

  /**
   * Tyre, kinematics and shaft forces of the front end at state `y` and the sampled terrain.
   * Results go to `frontKinScratch`, `frontForceScratch` and `frontEval`.
   */
  private evalFrontEnd(y: Float64Array, shaftSpeedLimit_mps: number): void {
    const lever_m = this.frontFrameLever_m;
    const zU = y[2]!;
    const vU = y[8]!;
    const sprungZ_m = this.offFront_m + y[0]! + lever_m * y[1]!;
    const deltaZw_m = zU - sprungZ_m;
    const deltaZwVel_mps = vU - (y[6]! + lever_m * y[7]!);
    const tyreDefl_m = this.frontTerrainScratch.elevation_m - zU;
    const tyreDeflVel_mps = this.frontTerrainScratch.velocity_mps - vU;
    const slope = this.frontGroundSlope;
    const tyreForce_N = this.tyreForceOnSlope(
      tyreDefl_m,
      tyreDeflVel_mps,
      slope,
      this.frontKTyre_N_m,
      this.frontCTyre_Ns_m,
    );
    const out = this.frontEval;
    let groundForce_N: number;
    if (this.wheelSpinEnabled) {
      const omegaF = y[IDX_OMEGA_F]!;
      groundForce_N = this.evaluateWheelLongitudinalContact(
        omegaF,
        this.frontWheelRadius_m,
        tyreForce_N,
        out,
      );
      const tauBrake_Nm = this.brakeTorque_Nm(
        BRAKE_FRONT_SHARE * this.brakeDemand_N,
        tyreForce_N,
        this.frontWheelRadius_m,
        omegaF,
      );
      out.wheelAlpha_radps2 =
        (tauBrake_Nm - groundForce_N * this.frontWheelRadius_m) / this.frontWheelInertia_kgm2;
    } else {
      groundForce_N = this.frontGroundForceQuasiStatic(tyreForce_N);
      out.wheelOmega_radps =
        this.groundSpeed_mps > 0 ? this.groundSpeed_mps / this.frontWheelRadius_m : 0;
      out.tyreSlipRatio = 0;
      out.wheelAlpha_radps2 = 0;
    }

    const kinematics = this.frontKinematics;
    const kin = this.frontKinScratch;
    // Horizontal push of the ground's tilt on the axle, + forward (F-06)
    const axlePush_N = -slope * tyreForce_N;
    this.solveFrontKinematics(deltaZw_m, deltaZwVel_mps, y[1]!, y[7]!);
    const normalLoad_N = kinematics.computeBushingNormalLoad(
      tyreForce_N,
      kin.stroke_m,
      groundForce_N,
      axlePush_N,
      this.pitchedFork === null ? 0 : y[1]!,
    );
    this.frontShaftPort.evaluateInto(
      kin.stroke_m,
      clampMagnitude(kin.shaftVel_mps, shaftSpeedLimit_mps),
      normalLoad_N,
      this.frontForceScratch,
    );

    out.sprungZ_m = sprungZ_m;
    out.deltaZw_m = deltaZw_m;
    out.stroke_m = kin.stroke_m;
    out.shaftVel_mps = kin.shaftVel_mps;
    out.motionRatio = kin.motionRatio;
    out.normalLoad_N = normalLoad_N;
    out.tyreDefl_m = tyreDefl_m;
    out.tyreDeflVel_mps = tyreDeflVel_mps;
    out.tyreForce_N = tyreForce_N;
    out.groundForce_N = groundForce_N;
    // Net vertical force between wheel and frame: the shaft's, less the share the horizontal forces take.
    // The push has no pitch moment on the frame, see DECISIONS_AND_RISKS.md (F-06)
    out.wheelForce_N =
      kinematics.projectShaftForceToWheel(this.frontForceScratch.total_N, kin.motionRatio) -
      (groundForce_N + axlePush_N) * kin.axleSlope;
  }

  /** Rear counterpart of evalFrontEnd, with chain drive and the linkage's brake and drive reactions. */
  private evalRearEnd(y: Float64Array, t_s: number, shaftSpeedLimit_mps: number): void {
    const lever_m = this.rearFrameLever_m;
    const zU = y[3]!;
    const vU = y[9]!;
    const sprungZ_m = this.offRear_m + y[0]! + lever_m * y[1]!;
    const deltaZw_m = zU - sprungZ_m;
    const deltaZwVel_mps = vU - (y[6]! + lever_m * y[7]!);
    const tyreDefl_m = this.rearTerrainScratch.elevation_m - zU;
    const tyreDeflVel_mps = this.rearTerrainScratch.velocity_mps - vU;
    const slope = this.rearGroundSlope;
    const tyreForce_N = this.tyreForceOnSlope(
      tyreDefl_m,
      tyreDeflVel_mps,
      slope,
      this.rearKTyre_N_m,
      this.rearCTyre_Ns_m,
    );
    const out = this.rearEval;
    let brake_N: number;
    let drive_N: number;
    if (this.wheelSpinEnabled) {
      const omegaR = y[IDX_OMEGA_R]!;
      const groundForce_N = this.evaluateWheelLongitudinalContact(
        omegaR,
        this.rearWheelRadius_m,
        tyreForce_N,
        out,
      );
      const tauBrake_Nm = this.brakeTorque_Nm(
        (1 - BRAKE_FRONT_SHARE) * this.brakeDemand_N,
        tyreForce_N,
        this.rearWheelRadius_m,
        omegaR,
      );
      const tauDrive_Nm = this.rearDriveTorque_Nm(t_s, omegaR);
      out.wheelAlpha_radps2 =
        (tauDrive_Nm + tauBrake_Nm - groundForce_N * this.rearWheelRadius_m) /
        this.rearWheelInertia_kgm2;
      // Split realised contact-patch traction between caliper reaction (seatstay anti-rise) and chain
      // tension (anti-squat) in proportion to the applied axle torques.
      if (tauDrive_Nm === 0) {
        brake_N = groundForce_N;
        drive_N = 0;
      } else if (tauBrake_Nm === 0) {
        brake_N = 0;
        drive_N = groundForce_N;
      } else {
        const absDrive = Math.abs(tauDrive_Nm);
        const absBrake = Math.abs(tauBrake_Nm);
        const sum = absDrive + absBrake;
        drive_N = sum > 0 ? groundForce_N * (absDrive / sum) : 0;
        brake_N = groundForce_N - drive_N;
      }
    } else {
      brake_N = this.rearBrakeForceQuasiStatic(tyreForce_N);
      drive_N = this.rearDriveForceQuasiStatic(t_s, tyreForce_N);
      out.wheelOmega_radps =
        this.groundSpeed_mps > 0 ? this.groundSpeed_mps / this.rearWheelRadius_m : 0;
      out.tyreSlipRatio = 0;
      out.wheelAlpha_radps2 = 0;
    }

    const kinematics = this.rearKinematics;
    const kin = this.rearKinScratch;
    kinematics.solveFromWheelCompressionInto(deltaZw_m, deltaZwVel_mps, kin);
    const normalLoad_N = kinematics.computeBushingNormalLoad(tyreForce_N, kin.stroke_m);
    this.rearShaftPort.evaluateInto(
      kin.stroke_m,
      clampMagnitude(kin.shaftVel_mps, shaftSpeedLimit_mps),
      normalLoad_N,
      this.rearForceScratch,
    );

    out.sprungZ_m = sprungZ_m;
    out.deltaZw_m = deltaZw_m;
    out.stroke_m = kin.stroke_m;
    out.shaftVel_mps = kin.shaftVel_mps;
    out.motionRatio = kin.motionRatio;
    out.normalLoad_N = normalLoad_N;
    out.tyreDefl_m = tyreDefl_m;
    out.tyreDeflVel_mps = tyreDeflVel_mps;
    out.tyreForce_N = tyreForce_N;
    out.groundForce_N = brake_N + drive_N;
    out.wheelForce_N =
      kinematics.projectShaftForceToWheel(this.rearForceScratch.total_N, kin.motionRatio) -
      this.rearLinkageCompression(brake_N, drive_N, -slope * tyreForce_N, deltaZw_m);
  }

  /**
   * Evaluate 12-state ODE derivatives dy/dt into `out` with zero heap allocations.
   */
  private evalDerivatives(
    y: Float64Array,
    t_s: number,
    out: Float64Array,
    shaftSpeedLimit_mps: number = MAX_SHAFT_SPEED_MPS,
  ): void {
    const zB = y[0]!;
    const thetaB = y[1]!;
    const vB = y[6]!;
    const omegaB = y[7]!;

    out[0] = vB;
    out[1] = omegaB;
    out[2] = y[8]!;
    out[3] = y[9]!;
    out[4] = this.riderEnabled ? y[10]! : 0;
    out[5] = this.riderEnabled ? y[11]! : 0;

    this.sampleFrontTerrainAt(t_s);
    this.sampleRearTerrainAt(t_s);
    this.evalFrontEnd(y, shaftSpeedLimit_mps);
    this.evalRearEnd(y, t_s, shaftSpeedLimit_mps);

    const lF = this.frontFrameLever_m;
    const lR = this.rearFrameLever_m;
    const front = this.frontEval;
    const rear = this.rearEval;
    const fWheelF = front.wheelForce_N;
    // The front axle moves back towards the frame's centre as the fork dives (F-08)
    const leverF_m = lF + this.frontKinScratch.leverShift_m;
    const fWheelR = rear.wheelForce_N;
    let aUf = (front.tyreForce_N - fWheelF) / this.frontUnsprungMass_kg - GRAVITY_MPS2;
    const aUr = (rear.tyreForce_N - fWheelR) / this.rearUnsprungMass_kg - GRAVITY_MPS2;

    // External braking / cornering G-loads per end (plan §3)
    const fGf = this.frontSprungMass_kg * GRAVITY_MPS2 * this.frontTerrainScratch.externalG;
    const fGr = this.rearSprungMass_kg * GRAVITY_MPS2 * this.rearExternalG;
    const totalGroundForce_N = front.groundForce_N + rear.groundForce_N;
    const mExtG = this.frontCgLever_m * fGf + this.rearCgLever_m * fGr;

    // Wheel rotational acceleration reaction on the frame (+thetaB is nose-up CCW; +omega is forward CW):
    // From whole-bike angular momentum balance, accelerating a wheel forward (+alpha_w, e.g. pedalling
    // in mid-air) pitches the frame nose-up (+I_w * alpha_w), while braking spin-down (-alpha_w)
    // pitches the frame nose-down. Steady ground traction (alpha_w = 0) already enters via
    // totalGroundForce_N * COMBINED_CG_HEIGHT_M, so this term avoids double-counting F_ground * R_w.
    const mWheelSpinReaction_Nm = this.wheelSpinEnabled
      ? this.frontWheelInertia_kgm2 * front.wheelAlpha_radps2 +
        this.rearWheelInertia_kgm2 * rear.wheelAlpha_radps2
      : 0;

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

      // Horizontal braking inertia on the sprung rider body (F-04 / #91):
      // Under braking deceleration (totalGroundForce_N < 0), the rider's mass fraction m_d / m_total
      // pitches forward against the bars and pedals from RIDER_TORSO_CG_HEIGHT_ABOVE_CONTACTS_M above
      // the contact plane (+F_arm, -F_leg). Under forward pedalling (totalGroundForce_N > 0), the rider
      // is the internal actuator driving the cranks against the bars, so the frame carries the ground
      // pitch reaction directly while total weight transfer totalGroundForce_N * COMBINED_CG_HEIGHT_M
      // is conserved in both regimes.
      const brakingGroundForce_N = Math.min(0, totalGroundForce_N);
      const riderHorizForce_N = brakingGroundForce_N * (rp.mD_kg / this.totalMass_kg);
      const mRiderInertial_Nm = riderHorizForce_N * RIDER_TORSO_CG_HEIGHT_ABOVE_CONTACTS_M;
      const mFrameGround_Nm = totalGroundForce_N * COMBINED_CG_HEIGHT_M - mRiderInertial_Nm;

      aB =
        (fWheelF +
          fWheelR -
          fLeg -
          fArm -
          rp.mB_kg * GRAVITY_MPS2 -
          gTotal * (1 - riderShare)) /
        rp.mB_kg;
      alphaB =
        (leverF_m * fWheelF +
          lR * fWheelR -
          rp.aLeg_m * fLeg -
          rp.aArm_m * fArm -
          (mExtG - mFrameGround_Nm) +
          mWheelSpinReaction_Nm) /
        rp.iB_kgm2;
      aD = (fLeg + fArm - rp.mD_kg * GRAVITY_MPS2 - gTotal * riderShare) / rp.mD_kg;
      alphaD = (rp.bLeg_m * fLeg + rp.bArm_m * fArm + mRiderInertial_Nm) / rp.iD_kgm2;
    } else {
      // Ground forces act a centre-of-mass height below the combined body's inertia (weight transfer)
      const mG = mExtG - totalGroundForce_N * COMBINED_CG_HEIGHT_M;
      aB =
        (fWheelF + fWheelR - this.frameMass_kg * GRAVITY_MPS2 - (fGf + fGr)) / this.frameMass_kg;
      alphaB = (leverF_m * fWheelF + lR * fWheelR - mG + mWheelSpinReaction_Nm) / this.frameInertia_kgm2;
    }

    const inertia_kg = this.frontRelativeInertia_kg;
    if (inertia_kg > 0) {
      const inertial_N =
        (inertia_kg * (aUf - (aB + lF * alphaB))) / (1 + inertia_kg * this.frontRelativeCompliance);
      aUf -= inertial_N / this.frontUnsprungMass_kg;
      aB += inertial_N / this.frameMass_kg;
      alphaB += (lF * inertial_N) / this.frameInertia_kgm2;
    }

    const alphaWf = this.wheelSpinEnabled ? front.wheelAlpha_radps2 : 0;
    const alphaWr = this.wheelSpinEnabled ? rear.wheelAlpha_radps2 : 0;

    if (
      !Number.isFinite(aB) ||
      !Number.isFinite(alphaB) ||
      !Number.isFinite(aUf) ||
      !Number.isFinite(aUr) ||
      !Number.isFinite(aD) ||
      !Number.isFinite(alphaD) ||
      !Number.isFinite(alphaWf) ||
      !Number.isFinite(alphaWr)
    ) {
      throw new Error(`Non-finite acceleration in FullBikeSolver at t=${t_s.toFixed(6)}s`);
    }

    out[6] = aB;
    out[7] = alphaB;
    out[8] = aUf;
    out[9] = aUr;
    out[10] = aD;
    out[11] = alphaD;
    out[IDX_OMEGA_F] = alphaWf;
    out[IDX_OMEGA_R] = alphaWr;

    const aSf = aB + lF * alphaB;
    const aSr = aB + lR * alphaB;

    front.shaftAcc_mps2 = (aUf - aSf) / this.frontKinScratch.motionRatio;
    rear.shaftAcc_mps2 = (aUr - aSr) / this.rearKinScratch.motionRatio;
    front.tyreDeflAcc_mps2 = -aUf;
    rear.tyreDeflAcc_mps2 = -aUr;
  }

  /** Accumulate run statistics from the stage-1 evaluation in `k1` and both end evaluations at `t_s`. */
  private recordStage1(t_s: number): void {
    this.frontExtremes.record(
      t_s,
      this.frontEval.stroke_m,
      this.frontEval.tyreForce_N,
      this.frontMaxStroke_m,
    );
    this.rearExtremes.record(
      t_s,
      this.rearEval.stroke_m,
      this.rearEval.tyreForce_N,
      this.rearMaxStroke_m,
    );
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
    this.recordStage1(this.currentTime_s);
    const elapsed_s = this.currentTime_s - this.accStartTime_s;
    const peakAbsG = this.accPeakAbsG[channelIdx]!;
    return {
      peakAbsG,
      rmsG: elapsed_s > 0 ? Math.sqrt(this.accSquareIntegral[channelIdx]! / elapsed_s) : peakAbsG,
    };
  }

  /** Full-rate sprung acceleration stats [g] and stroke and tyre-force extremes at one axle station. */
  public getEndAccelerationStats(end: SuspensionEnd): ChassisAccelerationStats {
    const isFront = end === 'front';
    return {
      ...this.readChannelAccelerationStats(isFront ? ACC_FRONT_IDX : ACC_REAR_IDX),
      extremes: (isFront ? this.frontExtremes : this.rearExtremes).snapshot(),
    };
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
    // A telemetry snapshot of this instant has already evaluated the first stage
    let stage1Ready =
      this.snapshotValid && t_s === this.currentTime_s && this.isBelowShaftSpeedLimit();
    this.snapshotValid = false;
    if (this.disableAdaptiveSubstepping) {
      if (!stage1Ready) this.evalDerivatives(this.state, t_s, this.k1);
      this.recordStage1(t_s);
      this.finishRk4Substep(t_s, dt_s, t_s + dt_s);
    } else {
      const tick_s = dt_s / MAX_SUBSTEPS;
      let done = 0;
      while (done < MAX_SUBSTEPS) {
        const t = t_s + done * tick_s;
        if (!stage1Ready) this.evalDerivatives(this.state, t, this.k1);
        stage1Ready = false;
        this.recordStage1(t);
        const ticks = Math.min(this.selectSubstepTicks(dt_s), MAX_SUBSTEPS - done);
        done += ticks;
        this.finishRk4Substep(t, ticks * tick_s, t_s + done * tick_s);
      }
    }
    this.currentTime_s = t_s + dt_s;
  }

  /** Whether the shaft speeds last evaluated are ones the integrator would not have capped. */
  private isBelowShaftSpeedLimit(): boolean {
    return (
      Math.abs(this.frontKinScratch.shaftVel_mps) <= MAX_SHAFT_SPEED_MPS &&
      Math.abs(this.rearKinScratch.shaftVel_mps) <= MAX_SHAFT_SPEED_MPS
    );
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

    // Telemetry reports the damper at the true shaft speed, so the integrator's speed cap is off here
    const k1 = this.k1;
    this.evalDerivatives(y, this.currentTime_s, k1, Infinity);

    // A NaN deflection gives zero tyre force, so the accelerations alone would not reveal it
    if (
      !Number.isFinite(this.frontEval.tyreDefl_m) ||
      !Number.isFinite(this.frontEval.tyreDeflVel_mps) ||
      !Number.isFinite(this.rearEval.tyreDefl_m) ||
      !Number.isFinite(this.rearEval.tyreDeflVel_mps)
    ) {
      throw new Error(
        `Non-finite telemetry in FullBikeSolver at t=${this.currentTime_s.toFixed(6)}s`,
      );
    }

    this.snapFrameAcc_mps2 = k1[6]!;
    this.snapFrameAlpha_radps2 = k1[7]!;
    this.snapRiderAcc_mps2 = this.riderEnabled ? k1[10]! : k1[6]!;
    this.snapshotValid = true;
  }

  /** Populate a reusable TelemetrySampleCursor for either suspension end (zero allocation). */
  public writeEndTelemetrySample(end: SuspensionEnd, out: TelemetrySampleCursor): void {
    this.evaluateTelemetrySnapshot();
    const isFront = end === 'front';
    const kin = isFront ? this.frontKinScratch : this.rearKinScratch;
    const forces = isFront ? this.frontForceScratch : this.rearForceScratch;
    const maxStroke_m = isFront ? this.frontMaxStroke_m : this.rearMaxStroke_m;
    const evaluation = isFront ? this.frontEval : this.rearEval;
    const fTyre = evaluation.tyreForce_N;
    const lever_m = isFront ? this.frontFrameLever_m : this.rearFrameLever_m;
    const aSprung_mps2 = this.snapFrameAcc_mps2 + lever_m * this.snapFrameAlpha_radps2;

    out.time_s = this.currentTime_s;
    out.stroke_m = kin.stroke_m;
    out.strokePct = (kin.stroke_m / maxStroke_m) * 100;
    out.shaftVel_mps = kin.shaftVel_mps;
    out.wheelTravel_m = evaluation.deltaZw_m;
    out.terrainZ_m = isFront
      ? this.frontTerrainScratch.elevation_m
      : this.rearTerrainScratch.elevation_m;
    out.sprungZ_m = evaluation.sprungZ_m;
    out.unsprungZ_m = isFront ? this.state[2]! : this.state[3]!;
    out.sprungAccG = aSprung_mps2 / GRAVITY_MPS2;
    out.springForce_N = forces.spring_N + forces.endStopElastic_N;
    out.dampingForce_N = forces.damper_N;
    out.hboForce_N = forces.hbo_N;
    out.tyreForce_N = fTyre;
    out.rockerAngle_rad = kin.rockerAngle_rad;
    out.wheelOmega_radps = evaluation.wheelOmega_radps;
    out.tyreSlipRatio = evaluation.tyreSlipRatio;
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
    const evaluation = isFront ? this.frontEval : this.rearEval;
    const fTyre = evaluation.tyreForce_N;
    const lever_m = isFront ? this.frontFrameLever_m : this.rearFrameLever_m;
    const aSprung_mps2 = this.snapFrameAcc_mps2 + lever_m * this.snapFrameAlpha_radps2;

    slab.time_s[idx] = this.currentTime_s;
    slab.stroke_m[idx] = kin.stroke_m;
    slab.strokePct[idx] = (kin.stroke_m / maxStroke_m) * 100;
    slab.shaftVel_mps[idx] = kin.shaftVel_mps;
    slab.wheelTravel_m[idx] = evaluation.deltaZw_m;
    slab.terrainZ_m[idx] = isFront
      ? this.frontTerrainScratch.elevation_m
      : this.rearTerrainScratch.elevation_m;
    slab.sprungZ_m[idx] = evaluation.sprungZ_m;
    slab.unsprungZ_m[idx] = isFront ? this.state[2]! : this.state[3]!;
    slab.sprungAccG[idx] = aSprung_mps2 / GRAVITY_MPS2;
    slab.springForce_N[idx] = forces.spring_N + forces.endStopElastic_N;
    slab.dampingForce_N[idx] = forces.damper_N;
    slab.hboForce_N[idx] = forces.hbo_N;
    slab.tyreForce_N[idx] = fTyre;
    slab.rockerAngle_rad[idx] = kin.rockerAngle_rad;
    slab.wheelOmega_radps[idx] = evaluation.wheelOmega_radps;
    slab.tyreSlipRatio[idx] = evaluation.tyreSlipRatio;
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

    this.solveFrontKinematics(zUf - zSf, vUf - vSf, thetaB, omegaB);
    this.rearKinematics.solveFromWheelCompressionInto(zUr - zSr, vUr - vSr, this.rearKinScratch);

    let ke =
      0.5 * this.frameMass_kg * vB * vB +
      0.5 * this.frameInertia_kgm2 * omegaB * omegaB +
      0.5 * this.frontUnsprungMass_kg * vUf * vUf +
      0.5 * this.rearUnsprungMass_kg * vUr * vUr +
      0.5 * this.frontRelativeInertia_kg * (vUf - vSf) * (vUf - vSf);

    if (this.wheelSpinEnabled) {
      const omegaWf = this.state[IDX_OMEGA_F]!;
      const omegaWr = this.state[IDX_OMEGA_R]!;
      ke +=
        0.5 * this.frontWheelInertia_kgm2 * omegaWf * omegaWf +
        0.5 * this.rearWheelInertia_kgm2 * omegaWr * omegaWr;
    }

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
  /** Enable wheel rotational inertia & longitudinal slip ODE states (defaults to true, T-10). */
  readonly wheelSpinEnabled?: boolean;
  /** Let a bump push the wheel back as well as up (defaults to true, F-06). */
  readonly stepImpactEnabled?: boolean;
  /** Let pitch and fork dive change the head angle and wheelbase (defaults to true, F-08). */
  readonly dynamicHeadAngleEnabled?: boolean;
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
    wheelSpinEnabled: options.wheelSpinEnabled,
    stepImpactEnabled: options.stepImpactEnabled,
    dynamicHeadAngleEnabled: options.dynamicHeadAngleEnabled,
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
  // The rear wheel meets each obstacle a wheelbase later, but a berm loads both ends at once (#161)
  const rearDelay_s = trailConfig.scenarioId === 'bermsGOuts' ? 0 : solver.getRearDelay_s();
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
