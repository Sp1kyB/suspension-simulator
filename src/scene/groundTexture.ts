/**
 * Procedural dirt-trail texture for the "Realistic ground" toggle (T-05). Built in code once, on
 * first use: no downloads, and the same pixels on every machine (seeded hash, no Math.random).
 * Appearance only. u repeats every GROUND_TILE_M along the course; v spans the floor's full width.
 */

import * as THREE from 'three';

export const GROUND_TILE_M = 2;
const TEXELS_PER_M = 128;

type Rgb = readonly [number, number, number];
const DIRT: Rgb = [150, 108, 70];
const LOOSE_SOIL: Rgb = [112, 82, 56];
const GRASS: Rgb = [74, 104, 52];
const STONE: Rgb = [148, 132, 112];
/** Half-width of the ridden dirt band [m]. */
const TRAIL_HALF_M = 0.9;

function hash(x: number, y: number): number {
  let h = Math.imul(x, 374761393) + Math.imul(y, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
}

/** Smooth noise in 0..1 with cells of `cell` texels, repeating every `width` texels along x. */
function noise(x: number, y: number, cell: number, width: number): number {
  const period = width / cell;
  const gx = x / cell;
  const gy = y / cell;
  const ix = Math.floor(gx);
  const iy = Math.floor(gy);
  const fx = gx - ix;
  const fy = gy - iy;
  const sx = fx * fx * (3 - 2 * fx);
  const sy = fy * fy * (3 - 2 * fy);
  const at = (dx: number, dy: number) => hash((ix + dx) % period, iy + dy);
  const low = at(0, 0) + (at(1, 0) - at(0, 0)) * sx;
  const high = at(0, 1) + (at(1, 1) - at(0, 1)) * sx;
  return low + (high - low) * sy;
}

export function createGroundTexture(width_m: number): THREE.DataTexture {
  const width = GROUND_TILE_M * TEXELS_PER_M;
  const height = width_m * TEXELS_PER_M;
  const data = new Uint8Array(width * height * 4);
  for (let y = 0; y < height; y++) {
    const fromCentre_m = Math.abs((y + 0.5) / TEXELS_PER_M - width_m / 2);
    for (let x = 0; x < width; x++) {
      const patch = noise(x, y, 64, width);
      const clod = noise(x, y, 8, width);
      const grain = hash(x, y);
      // Ragged edge between the trail and the grass beside it
      const edge_m = TRAIL_HALF_M + (noise(x, y, 32, width) - 0.5) * 0.6;
      const stone = noise(x, y, 4, width) > 0.84 && patch > 0.5;
      const base =
        fromCentre_m > edge_m ? GRASS : stone ? STONE : patch > 0.6 ? LOOSE_SOIL : DIRT;
      const shade = 0.7 + 0.4 * clod + 0.2 * grain;
      const i = (y * width + x) * 4;
      data[i] = Math.min(255, base[0] * shade);
      data[i + 1] = Math.min(255, base[1] * shade);
      data[i + 2] = Math.min(255, base[2] * shade);
      data[i + 3] = 255;
    }
  }
  const texture = new THREE.DataTexture(data, width, height);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  return texture;
}
