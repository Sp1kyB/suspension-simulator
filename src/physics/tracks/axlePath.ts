/**
 * Path of a wheel's lowest point as a rigid circle rolls over a ground profile (§2.3).
 * Pure TypeScript module — zero DOM, React, or Three.js imports.
 */

/** Grid step of the stored path [m]. */
const GRID_STEP_M = 0.001;
const GRID_POINTS_PER_M = 1000;
/**
 * Length the tyre tread averages the path over [m] [CALIBRATED ESTIMATE]. The circle already covers
 * the wheel rolling over an edge, so this only rounds the instant of contact. It is not the 65 mm
 * contact patch, which would smooth the same edge twice.
 */
export const TREAD_SMOOTHING_M = 0.02;
const HALF_SMOOTHING_CELLS = Math.round(TREAD_SMOOTHING_M / GRID_STEP_M / 2);

/** Path from d = 0 on a 1 mm grid. The ground must be flat before 0 and after the end. */
export interface AxlePath {
  readonly elevation_m: Float64Array;
  readonly slope: Float64Array;
}

/**
 * Height of the lowest point of the wheel above datum for each ground sample: the highest that any
 * ground point within one radius pushes the circle, z(d) = max_x [ground(d + x) + sqrt(R² - x²) - R].
 */
function rollCircleOver(ground_m: Float64Array, radius_m: number): Float64Array {
  const reach = Math.floor(radius_m / GRID_STEP_M);
  const circle_m = new Float64Array(reach + 1);
  for (let j = 0; j <= reach; j++) {
    circle_m[j] = Math.sqrt(radius_m * radius_m - (j * GRID_STEP_M) ** 2) - radius_m;
  }

  const path_m = new Float64Array(ground_m.length);
  // The contact point only ever moves forward, so solving the middle sample bounds both halves
  const solve = (from: number, to: number, contactFrom: number, contactTo: number): void => {
    if (from > to) return;
    const mid = (from + to) >> 1;
    const last = Math.min(contactTo, mid + reach);
    let best_m = -Infinity;
    let contact = mid;
    for (let k = Math.max(contactFrom, mid - reach); k <= last; k++) {
      const z_m = ground_m[k]! + circle_m[Math.abs(k - mid)]!;
      if (z_m > best_m) {
        best_m = z_m;
        contact = k;
      }
    }
    path_m[mid] = best_m;
    solve(from, mid - 1, contactFrom, contact);
    solve(mid + 1, to, contact, contactTo);
  };
  solve(0, ground_m.length - 1, 0, ground_m.length - 1);
  return path_m;
}

export function buildAxlePath(
  ground: (d_m: number) => number,
  length_m: number,
  radius_m: number,
): AxlePath {
  // Extra ground at both ends, so no stored sample sees the edge of the array
  const margin = Math.ceil(radius_m * GRID_POINTS_PER_M) + HALF_SMOOTHING_CELLS;
  const count = Math.round(length_m * GRID_POINTS_PER_M) + 1;
  const ground_m = new Float64Array(count + 2 * margin);
  for (let i = 0; i < ground_m.length; i++) {
    ground_m[i] = ground((i - margin) / GRID_POINTS_PER_M);
  }
  const path_m = rollCircleOver(ground_m, radius_m);

  const elevation_m = new Float64Array(count);
  const slope = new Float64Array(count);
  for (let i = 0; i < count; i++) {
    const behind = path_m[i + margin - HALF_SMOOTHING_CELLS]!;
    const ahead = path_m[i + margin + HALF_SMOOTHING_CELLS]!;
    slope[i] = (ahead - behind) / (2 * HALF_SMOOTHING_CELLS * GRID_STEP_M);
    let sum_m = 0.5 * (behind + ahead);
    for (let j = 1 - HALF_SMOOTHING_CELLS; j < HALF_SMOOTHING_CELLS; j++) {
      sum_m += path_m[i + margin + j]!;
    }
    elevation_m[i] = sum_m / (2 * HALF_SMOOTHING_CELLS);
  }
  return { elevation_m, slope };
}

/**
 * Read elevation [m] and vertical velocity [m/s] at distance d_m. Slope is linear between grid
 * points and elevation is its exact integral, so the velocity is the true derivative of elevation.
 */
export function readAxlePathInto(
  path: AxlePath,
  d_m: number,
  speed_mps: number,
  out: { elevation_m: number; velocity_mps: number },
): void {
  const last = path.slope.length - 1;
  const x = d_m * GRID_POINTS_PER_M;
  if (x <= 0 || x >= last) {
    out.elevation_m = path.elevation_m[x <= 0 ? 0 : last]!;
    out.velocity_mps = 0;
    return;
  }
  const i = Math.floor(x);
  const u = x - i;
  const slope0 = path.slope[i]!;
  const slopeChange = path.slope[i + 1]! - slope0;
  out.elevation_m = path.elevation_m[i]! + GRID_STEP_M * u * (slope0 + 0.5 * u * slopeChange);
  out.velocity_mps = speed_mps * (slope0 + u * slopeChange);
}
