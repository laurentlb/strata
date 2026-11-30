// Procedural terrain: integer value noise (portable, deterministic),
// continent falloff, biomes, rivers by steepest descent.

import { hash32, Rng } from "./rng";
import { BIOME, Biome, Terrain } from "./types";

function fmix(h: number): number {
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b) >>> 0;
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35) >>> 0;
  return (h ^ (h >>> 16)) >>> 0;
}

function lattice(seed: number, x: number, y: number, o: number): number {
  const h = (seed ^ Math.imul(x, 0x27d4eb2d) ^ Math.imul(y, 0x165667b1) ^ Math.imul(o + 1, 0x9e3779b1)) >>> 0;
  return fmix(h) % 1024;
}

/** Value noise at integer cell (x, y), lattice spacing s, result 0..1023. Integer smoothstep interpolation. */
function valueNoise(seed: number, x: number, y: number, s: number, o: number): number {
  const gx = Math.floor(x / s);
  const gy = Math.floor(y / s);
  const fx = x - gx * s;
  const fy = y - gy * s;
  const s3 = s * s * s;
  const wx = fx * fx * (3 * s - 2 * fx);
  const wy = fy * fy * (3 * s - 2 * fy);
  const v00 = lattice(seed, gx, gy, o);
  const v10 = lattice(seed, gx + 1, gy, o);
  const v01 = lattice(seed, gx, gy + 1, o);
  const v11 = lattice(seed, gx + 1, gy + 1, o);
  const a = v00 + Math.trunc(((v10 - v00) * wx) / s3);
  const b = v01 + Math.trunc(((v11 - v01) * wx) / s3);
  return a + Math.trunc(((b - a) * wy) / s3);
}

function fractal(seed: number, x: number, y: number): number {
  // Octaves: spacing 32, 16, 8, 4 with amplitudes 8, 4, 2, 1 → 0..15345
  return (
    8 * valueNoise(seed, x, y, 32, 0) +
    4 * valueNoise(seed, x, y, 16, 1) +
    2 * valueNoise(seed, x, y, 8, 2) +
    valueNoise(seed, x, y, 4, 3)
  );
}

export const NEIGHBORS8: [number, number][] = [
  [-1, -1], [0, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [0, 1], [1, 1],
];

export interface TerrainParams {
  width: number;
  height: number;
  cellSize: number;
  seaPct: number; // % of cells under water
  mountainPctOfLand: number;
  hillPctOfLand: number;
  forestMoisture: number; // 0..1000
  riverSources: number;
}

export const DEFAULT_TERRAIN: TerrainParams = {
  width: 128,
  height: 128,
  cellSize: 8,
  seaPct: 38,
  mountainPctOfLand: 8,
  hillPctOfLand: 16,
  forestMoisture: 560,
  riverSources: 24,
};

function percentile(values: number[], pct: number): number {
  const sorted = values.slice().sort((a, b) => a - b);
  return sorted[Math.min(sorted.length - 1, Math.floor((sorted.length * pct) / 100))];
}

export function generateTerrain(seed: number, p: TerrainParams = DEFAULT_TERRAIN): Terrain {
  const { width: W, height: H } = p;
  const elevSeed = hash32(seed, "elevation");
  const moistSeed = hash32(seed, "moisture");
  const raw: number[] = new Array(W * H);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const dx = Math.trunc(((2 * x - W) * 1000) / W);
      const dy = Math.trunc(((2 * y - H) * 1000) / H);
      const d2 = Math.trunc((dx * dx + dy * dy) / 1000); // 0 at center, ~1000 at edge midpoints
      raw[y * W + x] = fractal(elevSeed, x, y) - d2 * 9;
    }
  }
  // Normalize to 0..1000.
  let min = Infinity;
  let max = -Infinity;
  for (const v of raw) {
    if (v < min) min = v;
    if (v > max) max = v;
  }
  const elevation = raw.map((v) => Math.trunc(((v - min) * 1000) / Math.max(1, max - min)));
  const sea = percentile(elevation, p.seaPct);
  const land = elevation.filter((e) => e > sea);
  const mountain = percentile(land, 100 - p.mountainPctOfLand);
  const hill = percentile(land, 100 - p.mountainPctOfLand - p.hillPctOfLand);

  const biome: Biome[] = new Array(W * H);
  for (let i = 0; i < W * H; i++) {
    const e = elevation[i];
    if (e <= sea) biome[i] = BIOME.water;
    else if (e >= mountain) biome[i] = BIOME.mountains;
    else if (e >= hill) biome[i] = BIOME.hills;
    else {
      const x = i % W;
      const y = Math.floor(i / W);
      const m = Math.trunc((fractal(moistSeed, x, y) * 1000) / 15345);
      biome[i] = m >= p.forestMoisture ? BIOME.forest : BIOME.plains;
    }
  }

  // Rivers: from high land, follow steepest descent to the sea.
  const river: number[] = new Array(W * H).fill(0);
  const rng = Rng.stream(seed, "rivers");
  const highLand: number[] = [];
  const highThreshold = percentile(land, 70);
  for (let i = 0; i < W * H; i++) if (elevation[i] >= highThreshold && biome[i] !== BIOME.water) highLand.push(i);
  for (let r = 0; r < p.riverSources && highLand.length > 0; r++) {
    let cur = rng.pick(highLand);
    const path: number[] = [];
    let reachedWater = false;
    for (let steps = 0; steps < W * 2; steps++) {
      path.push(cur);
      const x = cur % W;
      const y = Math.floor(cur / W);
      let best = -1;
      let bestE = elevation[cur];
      for (const [ox, oy] of NEIGHBORS8) {
        const nx = x + ox;
        const ny = y + oy;
        if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
        const ni = ny * W + nx;
        if (elevation[ni] < bestE) {
          bestE = elevation[ni];
          best = ni;
        }
      }
      if (best < 0) break; // local minimum: lake
      if (biome[best] === BIOME.water || river[best]) {
        reachedWater = true;
        break;
      }
      cur = best;
    }
    if (reachedWater || path.length >= 8) for (const c of path) river[c] = 1;
  }
  return { width: W, height: H, cellSize: p.cellSize, elevation, biome, river };
}

/** Agricultural value of a cell (0 for water). */
export function cellFertility(t: Terrain, i: number): number {
  const b = t.biome[i];
  let f = b === BIOME.plains ? 10 : b === BIOME.forest ? 4 : b === BIOME.hills ? 5 : b === BIOME.mountains ? 1 : 0;
  if (f === 0) return 0;
  if (t.river[i]) f += 6;
  return f;
}

export function isCoastal(t: Terrain, i: number): boolean {
  const x = i % t.width;
  const y = Math.floor(i / t.width);
  for (const [ox, oy] of NEIGHBORS8) {
    const nx = x + ox;
    const ny = y + oy;
    if (nx < 0 || ny < 0 || nx >= t.width || ny >= t.height) continue;
    if (t.biome[ny * t.width + nx] === BIOME.water) return true;
  }
  return false;
}

/** Movement cost of crossing one cell. */
export function cellCost(t: Terrain, i: number): number {
  switch (t.biome[i]) {
    case BIOME.plains:
      return 10;
    case BIOME.forest:
      return 16;
    case BIOME.hills:
      return 22;
    case BIOME.mountains:
      return 50;
    default:
      return 30; // water: sea travel
  }
}
