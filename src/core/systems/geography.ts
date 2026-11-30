// Settlement placement on good land, carrying capacity, route network.

import { cellCost, cellFertility, generateTerrain, isCoastal } from "../terrain";
import { BIOME } from "../types";
import { World } from "../world";

export function generateGeography(w: World): void {
  w.terrain = generateTerrain(w.config.seed);
  placeSettlements(w);
  buildRoutes(w);
  computeNearby(w);
  assignCultures(w);
}

/**
 * Peoples occupy regions: a few culture seeds far apart (by road), every
 * settlement joining the nearest. Places are then named in their people's tongue.
 */
function assignCultures(w: World): void {
  const n = w.settlements.length;
  const cultures = w.content.cultures;
  const k = Math.max(1, Math.min(cultures.length, Math.round(n / 12)));
  const rng = w.rng("cultures");
  // Which peoples live in this world (a random subset when there are fewer regions than peoples).
  const pool = cultures.map((_, i) => i);
  const chosen: number[] = [];
  while (chosen.length < k) chosen.push(pool.splice(rng.int(pool.length), 1)[0]);
  const dist: number[][] = [];
  for (let s = 0; s < n; s++) {
    const d = new Array(n).fill(Infinity);
    d[s] = 0;
    const done = new Array(n).fill(false);
    for (;;) {
      let u = -1;
      for (let i = 0; i < n; i++) if (!done[i] && d[i] < Infinity && (u < 0 || d[i] < d[u])) u = i;
      if (u < 0) break;
      done[u] = true;
      for (const nb of w.neighbors[u]) if (d[u] + nb.cost < d[nb.to]) d[nb.to] = d[u] + nb.cost;
    }
    dist.push(d);
  }
  const seeds = [rng.int(n)];
  while (seeds.length < k) {
    let best = -1;
    let bestD = -1;
    for (let s = 0; s < n; s++) {
      const d = Math.min(...seeds.map((x) => dist[x][s]));
      if (d !== Infinity && d > bestD) [best, bestD] = [s, d];
    }
    if (best < 0) break;
    seeds.push(best);
  }
  w.settlementCulture = w.settlements.map((s) => {
    let bi = 0;
    for (let i = 1; i < seeds.length; i++) if (dist[seeds[i]][s.id] < dist[seeds[bi]][s.id]) bi = i;
    return chosen[bi];
  });
  const used = new Set<string>();
  const names = w.rng("names");
  for (const s of w.settlements) {
    const c = cultures[w.settlementCulture[s.id]];
    let name = "";
    for (let attempt = 0; attempt < 40; attempt++) {
      name = names.pick(c.prefixes) + names.pick(c.suffixes);
      if (!used.has(name)) break;
    }
    used.add(name);
    s.name = name;
  }
}

function placeSettlements(w: World): void {
  const t = w.terrain;
  const rng = w.rng("world");
  const W = t.width;
  const R = 3; // capacity radius in cells
  const score: number[] = new Array(W * t.height).fill(0);
  const capacity: number[] = new Array(W * t.height).fill(0);
  for (let i = 0; i < W * t.height; i++) {
    if (t.biome[i] === BIOME.water || t.biome[i] === BIOME.mountains) continue;
    const x = i % W;
    const y = Math.floor(i / W);
    let fert = 0;
    for (let oy = -R; oy <= R; oy++)
      for (let ox = -R; ox <= R; ox++) {
        const nx = x + ox;
        const ny = y + oy;
        if (nx < 0 || ny < 0 || nx >= W || ny >= t.height) continue;
        fert += cellFertility(t, ny * W + nx);
      }
    const coastal = isCoastal(t, i);
    capacity[i] = Math.trunc((fert * 8 * (coastal ? 115 : 100)) / 100);
    // Settlers like rivers and coasts (trade, water) beyond raw fertility.
    score[i] = capacity[i] + (t.river[i] ? 300 : 0) + (coastal ? 200 : 0) + rng.int(250);
  }
  const order = score.map((s, i) => [s, i]).filter(([s]) => s > 0).sort((a, b) => b[0] - a[0] || a[1] - b[1]);
  const minDist2 = 11 * 11;
  for (const [, cell] of order) {
    if (w.settlements.length >= w.config.settlementCount) break;
    const x = cell % W;
    const y = Math.floor(cell / W);
    if (w.settlements.some((s) => ((s.cell % W) - x) ** 2 + (Math.floor(s.cell / W) - y) ** 2 < minDist2)) continue;
    const id = w.settlements.length;
    w.settlements.push({
      id,
      name: "", // named once its culture is known
      x: x * t.cellSize + (t.cellSize >> 1),
      y: y * t.cellSize + (t.cellSize >> 1),
      cell,
      foundedTick: 0,
      capacity: capacity[cell],
      populationByDecade: [],
      resources: [],
      trade: 0,
      prosperityByDecade: [],
      cultureByDecade: [],
    });
    w.famines.push(null);
    w.bgPop.push(Math.trunc((capacity[cell] * w.content.demography.background.initialPctOfCapacity) / 100));
  }
}

/** Terrain-weighted cost of the straight segment between two cells (Bresenham walk). */
function segmentCost(w: World, a: number, b: number): { cost: number; sea: boolean } {
  const t = w.terrain;
  const W = t.width;
  let x0 = a % W;
  let y0 = Math.floor(a / W);
  const x1 = b % W;
  const y1 = Math.floor(b / W);
  const dx = Math.abs(x1 - x0);
  const dy = -Math.abs(y1 - y0);
  const sx = x0 < x1 ? 1 : -1;
  const sy = y0 < y1 ? 1 : -1;
  let err = dx + dy;
  let cost = 0;
  let water = 0;
  for (;;) {
    const i = y0 * W + x0;
    cost += t.river[i] && t.biome[i] !== BIOME.water ? 8 : cellCost(t, i); // rivers ease travel
    if (t.biome[i] === BIOME.water) water++;
    if (x0 === x1 && y0 === y1) break;
    const e2 = 2 * err;
    if (e2 >= dy) {
      err += dy;
      x0 += sx;
    }
    if (e2 <= dx) {
      err += dx;
      y0 += sy;
    }
  }
  return { cost, sea: water > 2 };
}

function buildRoutes(w: World): void {
  const n = w.settlements.length;
  const edges: { a: number; b: number; cost: number; sea: boolean }[] = [];
  for (let a = 0; a < n; a++)
    for (let b = a + 1; b < n; b++) {
      const sc = segmentCost(w, w.settlements[a].cell, w.settlements[b].cell);
      edges.push({ a, b, ...sc });
    }
  edges.sort((p, q) => p.cost - q.cost || p.a - q.a || p.b - q.b);
  // Minimum spanning tree (Kruskal) guarantees connectivity...
  const parent = Array.from({ length: n }, (_, i) => i);
  const find = (x: number): number => (parent[x] === x ? x : (parent[x] = find(parent[x])));
  const chosen = new Set<number>();
  edges.forEach((e, idx) => {
    const ra = find(e.a);
    const rb = find(e.b);
    if (ra !== rb) {
      parent[ra] = rb;
      chosen.add(idx);
    }
  });
  // ...plus each settlement's 2 cheapest links, for a road network with loops.
  for (let s = 0; s < n; s++) {
    let k = 0;
    edges.forEach((e, idx) => {
      if (k < 2 && (e.a === s || e.b === s)) {
        chosen.add(idx);
        k++;
      }
    });
  }
  w.neighbors = Array.from({ length: n }, () => []);
  [...chosen].sort((p, q) => p - q).forEach((idx) => {
    const e = edges[idx];
    const id = w.routes.length;
    w.routes.push({ id, a: e.a, b: e.b, cost: e.cost, sea: e.sea });
    w.neighbors[e.a].push({ to: e.b, cost: e.cost });
    w.neighbors[e.b].push({ to: e.a, cost: e.cost });
  });
}

/** Dijkstra from each settlement, keeping those within the marriage search radius. */
function computeNearby(w: World): void {
  const radius = w.content.demography.marriage.searchRadius;
  const n = w.settlements.length;
  w.nearby = [];
  for (let s = 0; s < n; s++) {
    const dist = new Array(n).fill(Infinity);
    dist[s] = 0;
    const done = new Array(n).fill(false);
    for (;;) {
      let u = -1;
      for (let i = 0; i < n; i++) if (!done[i] && dist[i] <= radius && (u < 0 || dist[i] < dist[u])) u = i;
      if (u < 0) break;
      done[u] = true;
      for (const nb of w.neighbors[u]) if (dist[u] + nb.cost < dist[nb.to]) dist[nb.to] = dist[u] + nb.cost;
    }
    w.nearby.push(dist.map((d, i) => [d, i]).filter(([d]) => d <= radius).map(([, i]) => i));
  }
}

/** Settlement path distance (Dijkstra), for systems that need it. */
export function routeDistance(w: World, from: number, to: number): number {
  const n = w.settlements.length;
  const dist = new Array(n).fill(Infinity);
  dist[from] = 0;
  const done = new Array(n).fill(false);
  for (;;) {
    let u = -1;
    for (let i = 0; i < n; i++) if (!done[i] && dist[i] < Infinity && (u < 0 || dist[i] < dist[u])) u = i;
    if (u < 0 || u === to) break;
    done[u] = true;
    for (const nb of w.neighbors[u]) if (dist[u] + nb.cost < dist[nb.to]) dist[nb.to] = dist[u] + nb.cost;
  }
  return dist[to];
}
