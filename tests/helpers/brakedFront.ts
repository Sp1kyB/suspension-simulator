import { FRAME_GEOMETRIES } from '../../src/physics/constants/frameGeometry';
import {
  COMBINED_CG_HEIGHT_M,
  GRAVITY_MPS2,
  getUnsprungMass_kg,
} from '../../src/physics/constants/oemSpecs';
import type { TelemetrySampleCursor } from '../../src/types/contracts';

type FrontLoad = Pick<TelemetrySampleCursor, 'stroke_m' | 'tyreForce_N'>;

/**
 * Load the front tyre gains [N] when a 29er brakes steadily with `brake_N` on flat ground. The fork
 * slides along a line at H = hta - pitch, so diving carries the front axle back and shortens the
 * wheelbase (F-08). The moments about the rear contact then balance over what is left of it:
 *   sprung load * wheelbase = sprung load at rest * wheelbase at rest + brake_N * CG height
 */
export function brakedFrontGain(
  rest: FrontLoad,
  braked: FrontLoad,
  pitch_rad: number,
  brake_N: number,
): { gain_N: number; headAngle_rad: number; shortening_m: number } {
  const geom = FRAME_GEOMETRIES['29er'];
  const wheelbase_m = geom.wheelbase_mm * 1e-3;
  const headAngle_rad = geom.hta_rad - pitch_rad;
  const shortening_m =
    braked.stroke_m * Math.cos(headAngle_rad) - rest.stroke_m * Math.cos(geom.hta_rad);
  const atRest_N = rest.tyreForce_N - getUnsprungMass_kg('front') * GRAVITY_MPS2;
  const braked_N =
    (atRest_N * wheelbase_m + brake_N * COMBINED_CG_HEIGHT_M) / (wheelbase_m - shortening_m);
  return { gain_N: braked_N - atRest_N, headAngle_rad, shortening_m };
}
