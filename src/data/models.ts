/**
 * Verified OEM & Tagged [CALIBRATED ESTIMATE] Model Configurations (M1-02)
 * Source of Truth: implementation_plan.md §2.3 & §2.9 (Tables A, B, C)
 */

import type {
  DamperVariantId,
  GlobalChassisSpec,
  SuspensionModelSpec,
  SuspensionPlatformId,
  SuspensionTuningParams,
  TrailScenarioId,
  TrailScenarioMeta,
} from '../types/contracts';

// ============================================================================
// Table A — Global Enduro Chassis, Mass & Tyre Constants (29er Size L)
// ============================================================================

export const GLOBAL_CHASSIS_SPEC: GlobalChassisSpec = {
  hta_deg: 63.9, // [CALIBRATED ESTIMATE] generic standard 4-bar Horst-link enduro class (Size L) (#90)
  hta_rad: (63.9 * Math.PI) / 180,
  wheelbase_m: 1.266, // [VERIFIED OEM] 1266 mm
  chainstay_m: 0.440, // [VERIFIED OEM] 440 mm
  bbDrop_m: 0.028, // [VERIFIED OEM] 28 mm
  bikeMass_kg: 15.5, // [VERIFIED] Enduro build w/ Fox 38 & 230x65 shock
  defaultRiderMass_kg: 75.0,
  gearMass_kg: 3.5, // Helmet, pack, shoes
  riderMassMin_kg: 45.0,
  riderMassMax_kg: 120.0,
  weightSplitFront: 0.39, // [CALIBRATED ESTIMATE] Neutral trail stance
  weightSplitRear: 0.61, // [CALIBRATED ESTIMATE] Neutral trail stance
  unsprungMassFront_kg: 3.85, // [VERIFIED]
  unsprungMassRear_kg: 5.35, // [VERIFIED]
  tyreStiffnessFront_N_m: 85_000, // [CALIBRATED ESTIMATE] T-08: trail-pressure MTB tyres ~20-60 N/mm linear, rising progressively on heavy hits
  tyreStiffnessRear_N_m: 95_000, // [CALIBRATED ESTIMATE] T-08: no open lab source pins 85/95 N/mm at 23/26 PSI
  tyreDampingFront_Ns_m: 165, // [CALIBRATED ESTIMATE] COR ~0.65
  tyreDampingRear_Ns_m: 195, // [CALIBRATED ESTIMATE] COR ~0.65
  gravity_mps2: 9.80665,
  atmosphericPressure_Pa: 101_325,
};

// ============================================================================
// Tables B & C — Suspension Model Specs (Fox 38, Float X2, RS Super Deluxe)
// ============================================================================

export const SUSPENSION_MODELS: Readonly<Record<SuspensionPlatformId, SuspensionModelSpec>> = {
  fox38: {
    id: 'fox38',
    displayName: 'Fox 38 Factory (170 mm)',
    end: 'front',
    maxStroke_m: 0.170,
    eyeToEye_m: null,
    defaultDamperVariantId: 'gripX2',
    availableDamperVariants: ['grip2', 'gripX2'],
    spring: {
      type: 'air',
      displayName: 'FLOAT NA2 EVOL Air',
      minPsi: 50,
      maxPsi: 140,
      defaultPsi75kg: 89, // [VERIFIED OEM] ridefox.com
      minTokens: 0,
      maxTokens: 5,
      defaultTokens: 2, // [VERIFIED OEM] Fox NA2 stock
      tokenVolume_cc: 10.0, // [VERIFIED OEM] PN 234-44-189
      boreDiameter_mm: 30.836, // [VERIFIED OEM] 1.214"
      posArea_mm2: 746.78, // [VERIFIED OEM]
      negArea_mm2: 668.24, // [VERIFIED OEM] 10 mm shaft
      basePosVolume_cc: 195.0, // [CALIBRATED ESTIMATE] 20.0% sag @ 75 kg; 8.0:1 compression with 5 tokens (#97)
      initNegVolume_cc: 40.0, // [CALIBRATED ESTIMATE]
      dimpleEqStroke_mm: 3.0, // [CALIBRATED ESTIMATE]
      gammaStatic: 1.0,
      gammaDynamic: 1.3, // [CALIBRATED ESTIMATE] between slow berms (~1.2) and hard hits (~1.4) (#93)
      negAreaTag: 'VERIFIED_OEM',
      volumeTag: 'CALIBRATED_ESTIMATE',
    },
    dampers: {
      grip2: {
        variantId: 'grip2',
        displayName: 'GRIP2 (2021–2024)',
        lsc: { minClicksOut: 0, maxClicksOut: 16, defaultClicksOut: 10, label: 'LSC' },
        hsc: { minClicksOut: 0, maxClicksOut: 8, defaultClicksOut: 5, label: 'HSC' },
        lsr: { minClicksOut: 0, maxClicksOut: 16, defaultClicksOut: 6, label: 'LSR' }, // [VERIFIED OEM] Fox 38 manual, 73-77 kg
        hsr: { minClicksOut: 0, maxClicksOut: 8, defaultClicksOut: 5, label: 'HSR' }, // [VERIFIED OEM] Fox 38 manual, 73-77 kg
        hbo: null,
        lscEnvelope: { open_Ns_m: 220, base_Ns_m: 400, closed_Ns_m: 780, kneeOpen_mps: 0.22, kneeClosed_mps: 0.45 },
        hscEnvelope: { open_Ns_m: 140, base_Ns_m: 230, closed_Ns_m: 420, kneeOpen_mps: 0.22, kneeClosed_mps: 0.45 },
        // [CALIBRATED ESTIMATE] split LSR/HSR rebound envelopes (#138, owner Option A):
        // restores low-speed control and eliminates bigDrop post-landing top-out while keeping
        // stock p95 rebound speed inside [550, 620] mm/s front / [240, 248] mm/s rear.
        // Base LSR was 704 until the bushing drag fell (#160): re-trimmed to keep the fork off top-out.
        lsrEnvelope: { open_Ns_m: 384, base_Ns_m: 735, closed_Ns_m: 1280, kneeOpen_mps: 0.25, kneeClosed_mps: 0.50 },
        // [CALIBRATED ESTIMATE] knee range keeps the stock (5 clicks out) knee at 0.3125 m/s
        hsrEnvelope: { open_Ns_m: 168, base_Ns_m: 280, closed_Ns_m: 490, kneeOpen_mps: 0.21875, kneeClosed_mps: 0.46875 },
        kneeBlend_mps: 0.035,
        crossTalkKappa: 0.18, // [CALIBRATED ESTIMATE] 20mm VVC bleed cross-talk
        verification: 'CALIBRATED_ESTIMATE',
      },
      gripX2: {
        variantId: 'gripX2',
        displayName: 'GRIP X2 (2025+)',
        lsc: { minClicksOut: 0, maxClicksOut: 18, defaultClicksOut: 10, label: 'LSC' },
        hsc: { minClicksOut: 0, maxClicksOut: 8, defaultClicksOut: 5, label: 'HSC' },
        lsr: { minClicksOut: 0, maxClicksOut: 16, defaultClicksOut: 7, label: 'LSR' },
        hsr: { minClicksOut: 0, maxClicksOut: 8, defaultClicksOut: 6, label: 'HSR' },
        hbo: null,
        lscEnvelope: { open_Ns_m: 180, base_Ns_m: 440, closed_Ns_m: 920, kneeOpen_mps: 0.20, kneeClosed_mps: 0.52 },
        hscEnvelope: { open_Ns_m: 125, base_Ns_m: 285, closed_Ns_m: 540, kneeOpen_mps: 0.20, kneeClosed_mps: 0.52 },
        // [CALIBRATED ESTIMATE] split LSR/HSR rebound envelopes (#138, owner Option A)
        lsrEnvelope: { open_Ns_m: 368, base_Ns_m: 736, closed_Ns_m: 1320, kneeOpen_mps: 0.25, kneeClosed_mps: 0.50 },
        hsrEnvelope: { open_Ns_m: 161, base_Ns_m: 266, closed_Ns_m: 504, kneeOpen_mps: 0.25, kneeClosed_mps: 0.50 },
        kneeBlend_mps: 0.035,
        crossTalkKappa: 0.05, // [CALIBRATED ESTIMATE] 24mm 23-shim base valve
        verification: 'CALIBRATED_ESTIMATE',
      },
    },
    endStops: {
      bottomOutStart_m: 0.156,
      kBo_N_m2: 1.0e7,
      cBo_Ns_m2: 2.0e4,
      kTo_N_m2: 6.25e7,
      cTo_Ns_m2: 5.0e4,
      sealBreakaway_N: 26,
      sealDynamic_N: 16,
      bushingMu: 0.05,
      vFric_mps: 0.003,
      vBreakaway_mps: 0.012,
      verification: 'CALIBRATED_ESTIMATE',
    },
    dynoAmplitudeRange_m: [0.002, 0.035],
  },

  floatX2: {
    id: 'floatX2',
    displayName: 'Fox Float X2 Factory (230×65 mm)',
    end: 'rear',
    maxStroke_m: 0.065,
    eyeToEye_m: 0.230,
    defaultDamperVariantId: 'floatX2TwinTube',
    availableDamperVariants: ['floatX2TwinTube'],
    spring: {
      type: 'air',
      displayName: 'EVOL Twin-Tube Air',
      minPsi: 100,
      maxPsi: 300,
      defaultPsi75kg: 185, // [CALIBRATED ESTIMATE] 29.6% sag; Fox's starting point is body weight in lb
      minTokens: 0,
      maxTokens: 4,
      defaultTokens: 1, // [VERIFIED OEM]
      tokenVolume_cc: 4.097, // [VERIFIED OEM] 0.25 in^3, PN 233-00-240
      boreDiameter_mm: 40.64, // [VERIFIED OEM] 1.600" sleeve
      posArea_mm2: 1297.17, // [VERIFIED OEM]
      negArea_mm2: 845.0, // [CALIBRATED ESTIMATE] 29.7% sag @ 185 PSI
      basePosVolume_cc: 113.0, // [CALIBRATED ESTIMATE] 0 -> 3 tokens add > 35% force at 90% stroke
      initNegVolume_cc: 42.0, // [CALIBRATED ESTIMATE]
      dimpleEqStroke_mm: 2.5, // [CALIBRATED ESTIMATE]
      gammaStatic: 1.0,
      gammaDynamic: 1.3, // [CALIBRATED ESTIMATE] between slow berms (~1.2) and hard hits (~1.4) (#93)
      negAreaTag: 'CALIBRATED_ESTIMATE',
      volumeTag: 'CALIBRATED_ESTIMATE',
    },
    dampers: {
      floatX2TwinTube: {
        variantId: 'floatX2TwinTube',
        displayName: 'Float X2 Twin-Tube RVS',
        // 18 is the top of the 16-18 click range the v2.2.6 audit read in the RideFox manuals (#164, DEC-06)
        lsc: { minClicksOut: 0, maxClicksOut: 18, defaultClicksOut: 12, label: 'LSC' },
        hsc: { minClicksOut: 0, maxClicksOut: 8, defaultClicksOut: 5, label: 'HSC' },
        lsr: { minClicksOut: 0, maxClicksOut: 18, defaultClicksOut: 9, label: 'LSR' },
        hsr: { minClicksOut: 0, maxClicksOut: 8, defaultClicksOut: 4, label: 'HSR' },
        hbo: null,
        // [CALIBRATED ESTIMATE] closed LSC = 10000 (critical damping) so closing it reduces berm dive
        lscEnvelope: { open_Ns_m: 1900, base_Ns_m: 3100, closed_Ns_m: 10_000, kneeOpen_mps: 0.09, kneeClosed_mps: 0.20 },
        hscEnvelope: { open_Ns_m: 850, base_Ns_m: 1450, closed_Ns_m: 2800, kneeOpen_mps: 0.09, kneeClosed_mps: 0.20 },
        // [CALIBRATED ESTIMATE] split LSR/HSR rebound with lower knee (#138):
        // keeps rear p95 in [240, 248] mm/s while eliminating bigDrop post-landing top-out.
        lsrEnvelope: { open_Ns_m: 3800, base_Ns_m: 6800, closed_Ns_m: 12_500, kneeOpen_mps: 0.075, kneeClosed_mps: 0.165 },
        // [CALIBRATED ESTIMATE] open = 700 gives a smooth sweep, exponent p = 1.65 (#163, DEC-05)
        hsrEnvelope: { open_Ns_m: 700, base_Ns_m: 1050, closed_Ns_m: 1800, kneeOpen_mps: 0.075, kneeClosed_mps: 0.165 },
        kneeBlend_mps: 0.015,
        crossTalkKappa: 0.03, // [CALIBRATED ESTIMATE] Twin-Tube architecture
        verification: 'CALIBRATED_ESTIMATE',
      },
    },
    endStops: {
      bottomOutStart_m: 0.056,
      kBo_N_m2: 1.3e8, // [CALIBRATED ESTIMATE] arrests default 75 kg hits before S_max
      cBo_Ns_m2: 2.0e5, // [CALIBRATED ESTIMATE]
      kTo_N_m2: 1.5e8,
      cTo_Ns_m2: 1.2e5,
      sealBreakaway_N: 28,
      sealDynamic_N: 18,
      bushingMu: 0,
      vFric_mps: 0.003,
      vBreakaway_mps: 0.012,
      verification: 'CALIBRATED_ESTIMATE',
    },
    dynoAmplitudeRange_m: [0.001, 0.020],
  },

  superDeluxeCoil: {
    id: 'superDeluxeCoil',
    displayName: 'RockShox Super Deluxe Coil Ultimate RC2T (230×65 mm)',
    end: 'rear',
    maxStroke_m: 0.065,
    eyeToEye_m: 0.230,
    defaultDamperVariantId: 'rc2t',
    availableDamperVariants: ['rc2t'],
    spring: {
      type: 'coil',
      displayName: 'Metric Steel Coil',
      availableRates_lbIn: [300, 350, 400, 450, 500, 550, 600, 650], // [VERIFIED OEM] 50 lb/in steps
      defaultRate75kg_lbIn: 350, // [VERIFIED OEM]
      minPreloadTurns: 2.0,
      maxPreloadTurns: 5.0,
      defaultPreloadTurns: 2.0, // [VERIFIED OEM]
      pitch_mmPerTurn: 1.0, // [VERIFIED OEM]
      reservoirGasPressure_psi: 200, // [VERIFIED OEM] RockShox service manual
      damperShaftDiameter_mm: 12.7, // 1/2 inch per the v2.2.6 audit's reading of the RockShox service manual; ~175 N gas force (#162, DEC-14)
      verification: 'VERIFIED_OEM',
    },
    dampers: {
      rc2t: {
        variantId: 'rc2t',
        displayName: 'RC2T + 5-Pos HBO',
        lsc: {
          minClicksOut: 0,
          maxClicksOut: 4,
          defaultClicksOut: 2,
          detentLabels: ['+2', '+1', '0', '-1', '-2'],
          label: 'LSC',
        },
        hsc: {
          minClicksOut: 0,
          maxClicksOut: 4,
          defaultClicksOut: 2,
          detentLabels: ['+2', '+1', '0', '-1', '-2'],
          label: 'HSC',
        },
        lsr: { minClicksOut: 0, maxClicksOut: 20, defaultClicksOut: 10, label: 'LSR' },
        hsr: null, // [VERIFIED OEM] Hidden / fixed factory shim stack
        hbo: {
          positions: 5,
          defaultPosition: 3,
          onsetFraction: 0.80,
          activeLength_m: 0.013,
          coeffsByPosition_Ns_m: [1000, 12000, 40000, 100000, 250000], // [CALIBRATED ESTIMATE] #104: meaningful Pos 1->5 separation on full bike & prevents 75 kg single-end Big Drop bottom-out
          // [CALIBRATED ESTIMATE] #159, DEC-15: Pos 1 equals the linear law at 0.5 m/s. The rest is steeper,
          // because a full-bike landing crosses the zone at 0.05-0.5 m/s, where v*|v| is weak (#104)
          turbulentCoeffsByPosition_Ns2_m2: [2000, 80_000, 400_000, 1_200_000, 3_500_000],
          verification: 'CALIBRATED_ESTIMATE',
        },
        lscEnvelope: { open_Ns_m: 2200, base_Ns_m: 3400, closed_Ns_m: 5400, kneeOpen_mps: 0.09, kneeClosed_mps: 0.18 },
        hscEnvelope: { open_Ns_m: 800, base_Ns_m: 1250, closed_Ns_m: 2200, kneeOpen_mps: 0.09, kneeClosed_mps: 0.18 },
        // [CALIBRATED ESTIMATE] split LSR/HSR rebound with lower knee (#138):
        // keeps rear p95 in [240, 248] mm/s while eliminating bigDrop post-landing top-out.
        // Base LSR was 7000 until the gas force rose (#162): re-trimmed to stay in that band.
        lsrEnvelope: { open_Ns_m: 3600, base_Ns_m: 7050, closed_Ns_m: 13_000, kneeOpen_mps: 0.075, kneeClosed_mps: 0.135 },
        hsrEnvelope: { fixed_Ns_m: 1650, knee_mps: 0.105 },
        kneeBlend_mps: 0.015,
        crossTalkKappa: 0.03,
        verification: 'CALIBRATED_ESTIMATE',
      },
    },
    endStops: {
      bottomOutStart_m: 0.054,
      kBo_N_m2: 1.3e8, // [CALIBRATED ESTIMATE] arrests default 75 kg hits before S_max
      cBo_Ns_m2: 2.0e5, // [CALIBRATED ESTIMATE]
      kTo_N_m2: 1.5e8,
      cTo_Ns_m2: 1.2e5,
      sealBreakaway_N: 16,
      sealDynamic_N: 11,
      bushingMu: 0,
      vFric_mps: 0.003,
      vBreakaway_mps: 0.012,
      verification: 'CALIBRATED_ESTIMATE',
    },
    dynoAmplitudeRange_m: [0.001, 0.020],
  },
};

// ============================================================================
// 8 Deterministic Trail Scenarios (§2.3)
// ============================================================================

export const TRAIL_SCENARIOS: Readonly<Record<TrailScenarioId, TrailScenarioMeta>> = {
  brakingBumps: {
    id: 'brakingBumps',
    name: 'Braking Bumps / Stutter Chatter',
    shortLabel: 'Braking Bumps',
    description: '18 washboard bumps (0.55 m wavelength, 42 mm height) with braking weight transfer. Tests LSR packing & small-bump traction.',
    duration_s: 8.0,
    defaultSpeed_mps: 7.5,
    minSpeed_mps: 2.0,
    maxSpeed_mps: 15.0,
  },
  squareEdgeHits: {
    id: 'squareEdgeHits',
    name: 'Square-Edge Rock / Root Hits',
    shortLabel: 'Square-Edge',
    description: 'Three spaced steep-onset obstacles (55, 85, 115 mm). Tests HSC spike absorption vs. chassis harshness.',
    duration_s: 8.0,
    defaultSpeed_mps: 7.5,
    minSpeed_mps: 2.0,
    maxSpeed_mps: 15.0,
  },
  bigDrop: {
    id: 'bigDrop',
    name: 'Big Drop / Flat Landing',
    shortLabel: 'Big Drop',
    description: '1.35 m drop-to-flat producing true airborne top-out and high-energy landing. Tests tokens, HBO & rebound pogo.',
    duration_s: 8.0,
    defaultSpeed_mps: 7.5,
    minSpeed_mps: 2.0,
    maxSpeed_mps: 15.0,
  },
  bermsGOuts: {
    id: 'bermsGOuts',
    name: 'Berms / G-Outs',
    shortLabel: 'Berms / G-Outs',
    description: 'Long-wavelength rollers coupled with twin +1.35 g sustained cornering pulses. Tests mid-stroke support & LSC platform.',
    duration_s: 8.0,
    defaultSpeed_mps: 7.5,
    minSpeed_mps: 2.0,
    maxSpeed_mps: 15.0,
  },
  mixedEnduro: {
    id: 'mixedEnduro',
    name: 'Mixed Enduro Trail Run',
    shortLabel: 'Mixed Enduro',
    description: 'Full-spectrum 12 s benchmark: chatter -> 1.2 g berm -> square-edge root garden -> 1.2 m drop-to-flat.',
    duration_s: 12.0,
    defaultSpeed_mps: 7.5,
    minSpeed_mps: 2.0,
    maxSpeed_mps: 15.0,
  },
  rockGarden: {
    id: 'rockGarden',
    name: 'Rock Garden',
    shortLabel: 'Rock Garden',
    description: '20 rounded rocks (40 to 95 mm high) at uneven spacing. Tests HSC and rebound recovery when no two hits match.',
    duration_s: 8.0,
    defaultSpeed_mps: 7.5,
    minSpeed_mps: 2.0,
    maxSpeed_mps: 15.0,
  },
  slopedDrop: {
    id: 'slopedDrop',
    name: 'Sloped Drop / Downhill Landing',
    shortLabel: 'Sloped Drop',
    description: '1.0 m step-down onto a 25% landing slope. Similar airtime to a drop to flat, with a softer landing. Compare with Big Drop.',
    duration_s: 8.0,
    defaultSpeed_mps: 7.5,
    minSpeed_mps: 2.0,
    maxSpeed_mps: 15.0,
  },
  jumpLine: {
    id: 'jumpLine',
    name: 'Jump Line / Tabletops',
    shortLabel: 'Jump Line',
    description: 'Three tabletop jumps (0.61, 0.68 and 0.75 m high) with curved kickers and down-slope landings. Tests LSC support, pop and landing control.',
    duration_s: 8.0,
    defaultSpeed_mps: 7.5,
    minSpeed_mps: 2.0,
    maxSpeed_mps: 9.0, // [CALIBRATED ESTIMATE] faster, the bike overshoots the landings and by 12 m/s pitches to 80 degrees
  },
};

export function getDefaultTuningForPlatform(
  platformId: SuspensionPlatformId,
  riderMass_kg: number = GLOBAL_CHASSIS_SPEC.defaultRiderMass_kg,
  damperVariantId?: DamperVariantId,
): SuspensionTuningParams {
  const model = SUSPENSION_MODELS[platformId];
  const activeDamperId = damperVariantId ?? model.defaultDamperVariantId;
  const damper = model.dampers[activeDamperId] ?? model.dampers[model.defaultDamperVariantId];
  if (!damper) {
    throw new Error(`Damper spec not found for platform=${platformId}, variant=${activeDamperId}`);
  }

  const isAir = model.spring.type === 'air';

  return {
    platformId,
    damperVariantId: damper.variantId,
    riderMass_kg,
    airPsi: isAir ? model.spring.defaultPsi75kg : 185,
    volumeTokens: isAir ? model.spring.defaultTokens : 0,
    coilRate_lbIn: !isAir ? model.spring.defaultRate75kg_lbIn : 350,
    coilPreloadTurns: !isAir ? model.spring.defaultPreloadTurns : 2.0,
    lscClicksOut: damper.lsc.defaultClicksOut,
    hscClicksOut: damper.hsc.defaultClicksOut,
    lsrClicksOut: damper.lsr.defaultClicksOut,
    hsrClicksOut: damper.hsr ? damper.hsr.defaultClicksOut : 0,
    hboPosition: damper.hbo ? damper.hbo.defaultPosition : 3,
    rigMode: 'inFrame',
    wheelSetup: '29er',
  };
}

/** Static sag target band [% of max stroke] per suspension end. */
export const SAG_TARGET_PCT = {
  front: [15, 22],
  rear: [25, 33],
} as const;
