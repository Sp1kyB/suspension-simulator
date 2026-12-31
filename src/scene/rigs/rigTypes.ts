/**
 * Shared Procedural 3D Rig Types, Material Palette & Physical Dimensions (M4-01)
 * All dimensions in SI metres (1 scene unit = 1 m), Y-up right-handed coordinate frame.
 */

import type {} from '@react-three/fiber';

export interface ProceduralRigHandle {
  applyState(
    stroke_m: number,
    shaftVel_mps: number,
    bottomOutActive: boolean,
    /** Furthest stroke of the run: where the sag O-ring has been left. */
    travelMark_m?: number,
  ): void;
}

export const RIG_PALETTE = {
  kashimaGold: '#c89b3c',
  foxOrange: '#f25c05',
  anodizedBlack: '#181c22',
  anodizedCharcoal: '#242a34',
  cncSilver: '#b8c2cc',
  rockShoxRed: '#d92323',
  foxBlue: '#1f6feb',
  elastomerAmber: '#d97706',
  rubberDark: '#12151a',
  steelDark: '#363c46',
  frameMatte: '#5b6b82',
  frameAccent: '#38bdf8',
  bottomOutEmissive: '#ff6a00',
  zeroColor: '#000000',
} as const;

export const FOX38_DIM = {
  axleToCrown0_m: 0.583,
  maxStroke_m: 0.17,
  stanchionRadius_m: 0.019, // 38 mm diameter
  stanchionHalfSpacing_m: 0.065, // 130 mm center-to-center
  lowerRadius_m: 0.024,
  axleOffset_m: 0.044, // +X rake offset
  steererRadiusTop_m: 0.0143, // 1-1/8"
  steererRadiusBot_m: 0.019, // 1.5" tapered
  steererLength_m: 0.185,
  axleWidth_m: 0.15, // 15x110 Boost + dropout caps
  wiperY_m: -0.228,
} as const;

export const SHOCK_230X65_DIM = {
  eyeToEye0_m: 0.23,
  maxStroke_m: 0.065,
  eyeletRadius_m: 0.0125,
  eyeletWidth_m: 0.022,
} as const;

export function clampNumber(value: number, min: number, max: number): number {
  return value < min ? min : value > max ? max : value;
}

/** Stroke at which the sag O-ring sits: never behind the seal that pushes it, never past the end. */
export function oRingStroke_m(stroke_m: number, travelMark_m: number, maxStroke_m: number): number {
  return clampNumber(travelMark_m > stroke_m ? travelMark_m : stroke_m, 0, maxStroke_m);
}
