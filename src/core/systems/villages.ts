// Villages: daughter settlements of the towns. When a town's land is
// crowded, a younger son or a yeoman leads settlers out to clear new ground
// nearby and names the place (often after himself). Villages grow, pay rent
// to the lord of the town, and are the first to suffer: plague and famine
// hit marginal land hardest, armies burn them, survivors drift back to the
// town when land there is freed, and some lords turn the fields over to
// sheep. A village below a handful of hearths is deserted — a ruin for the
// archaeologist — and may be resettled generations later.

import { Id, TICKS_PER_YEAR, Tick, Village } from "../types";
import { cellFertility, isCoastal } from "../terrain";
import { World } from "../world";
import { holderOf } from "./titles";

const MIN_POP = 12;

/** Rents and pressure relief: the people of a town's villages. */
export function villagePop(w: World, town: Id): number {
  let n = 0;
  for (const v of w.villages) if (v.parentId === town && v.abandonedTick === null) n += w.villagePopNow[v.id];
  return n;
}

export function recordVillages(w: World, tick: Tick): void {
  if (tick % (10 * TICKS_PER_YEAR) !== 0) return;
  for (const v of w.villages) v.populationByDecade.push(v.abandonedTick === null ? w.villagePopNow[v.id] : 0);
}

export function yearlyVillages(w: World, tick: Tick): void {
  if (tick % TICKS_PER_YEAR !== 0) return;
  const vc = w.content.demography.villages;
  const rng = w.rng("villages");
  // What befell the towns this past year.
  const since = tick - TICKS_PER_YEAR;
  const plague = new Set<Id>();
  const famine = new Set<Id>();
  const battle = new Map<Id, Id>();
  for (let i = w.events.length - 1; i >= 0 && w.events[i].tick > since; i--) {
    const e = w.events[i];
    if (e.type === "plague") for (const p of e.participants) if (p.kind === "settlement") plague.add(p.id);
    if (e.type === "famine" && e.place !== null) famine.add(e.place);
    if (e.type === "battle" && e.place !== null) battle.set(e.place, e.id);
  }
  // Life and death of existing villages.
  for (const v of w.villages) {
    if (v.abandonedTick !== null) continue;
    let pop = w.villagePopNow[v.id];
    const cap = v.capacity;
    pop += Math.trunc((Math.trunc((pop * vc.growthPct) / 100) * (cap - pop)) / Math.max(1, cap));
    const marginal = v.quality < 50;
    const town = v.parentId;
    if (plague.has(town)) {
      pop = Math.trunc((pop * (100 - vc.plagueLossPct - (marginal ? 10 : 0))) / 100);
      v.shocks.push({ tick, cause: "plague" });
    }
    if (famine.has(town)) {
      pop = Math.trunc((pop * (100 - vc.famineLossPct - (marginal ? 5 : 0))) / 100);
      v.shocks.push({ tick, cause: "famine" });
    }
    // Poor ground fails: a run of bad harvests.
    if (v.quality < 45 && rng.int(1000) < vc.badHarvestPermille) {
      pop = Math.trunc((pop * 70) / 100);
      v.shocks.push({ tick, cause: "poor soil" });
    }
    const bt = battle.get(town);
    if (bt !== undefined && rng.int(100) < vc.burnPct) {
      pop = Math.trunc(pop / 2);
      v.shocks.push({ tick, cause: "war" });
      w.addEvent({ tick, type: "village", place: town, participants: [{ kind: "settlement", id: town, role: "town" }], causes: [bt], data: { action: "burned", villageId: v.id, name: v.name } });
    }
    // Land freed in the town draws villagers back from poor ground.
    const s = w.settlements[town];
    if (marginal && w.bgPop[town] * 100 < s.capacity * vc.pullBelowPct) {
      const leave = Math.trunc((pop * vc.pullPct) / 100);
      pop -= leave;
      w.bgPop[town] += leave;
      if (leave > 0 && !v.shocks.some((x) => x.cause === "drift" && tick - x.tick < 10 * TICKS_PER_YEAR)) v.shocks.push({ tick, cause: "drift" });
    }
    // Sheep: a greedy lord with wool to sell clears a small village.
    const lord = lordOf(w, town);
    if (lord !== null && s.resources.includes("wool") && pop < 80 && w.figures[lord].traits.greed > 40 && rng.int(1000) < vc.enclosurePermille) {
      w.villagePopNow[v.id] = pop;
      abandon(w, tick, v, "enclosure", lord);
      continue;
    }
    w.villagePopNow[v.id] = pop;
    // Too few hands to work the fields after a blow: the last families leave.
    const settled = Math.max(v.foundedTick, ...v.resettledTicks);
    const hit = tick - settled > 15 * TICKS_PER_YEAR && v.shocks.length > 0 && tick - v.shocks[v.shocks.length - 1].tick <= 2 * TICKS_PER_YEAR;
    if (pop < MIN_POP || (hit && pop * 100 < cap * vc.desertBelowPct)) abandon(w, tick, v, lastShock(v, tick), null);
  }
  // New villages where the land is crowded.
  for (const s of w.settlements) {
    const pressure = Math.trunc((w.bgPop[s.id] * 100) / Math.max(1, s.capacity));
    if (pressure < vc.foundAtPressurePct || rng.int(100) >= vc.foundPct) continue;
    const alive = w.villages.filter((v) => v.parentId === s.id && v.abandonedTick === null);
    if (alive.length >= vc.maxPerTown) continue;
    const ruins = w.villages.filter((v) => v.parentId === s.id && v.abandonedTick !== null && tick - v.abandonedTick > 20 * TICKS_PER_YEAR);
    const founder = pickFounder(w, tick, s.id);
    if (ruins.length && rng.int(100) < vc.resettlePct) {
      const v = rng.pick(ruins);
      const settlers = Math.min(w.bgPop[s.id] - 20, rng.range(vc.settlersMin, vc.settlersMax));
      if (settlers < MIN_POP) continue;
      w.bgPop[s.id] -= settlers;
      v.abandonedTick = null;
      v.abandonedCause = null;
      v.resettledTicks.push(tick);
      w.villagePopNow[v.id] = settlers;
      w.addEvent({
        tick,
        type: "village",
        place: s.id,
        participants: [{ kind: "settlement", id: s.id, role: "town" }, ...(founder !== null ? [{ kind: "figure" as const, id: founder, role: "founder" }] : [])],
        causes: [],
        data: { action: "resettled", villageId: v.id, name: v.name },
      });
      if (founder !== null) w.markDrama(tick, founder);
      continue;
    }
    const cell = pickCell(w, s.cell, rng.int(1 << 30));
    if (cell === null) continue;
    const settlers = Math.min(w.bgPop[s.id] - 20, rng.range(vc.settlersMin, vc.settlersMax));
    if (settlers < MIN_POP) continue;
    w.bgPop[s.id] -= settlers;
    const t = w.terrain;
    const W = t.width;
    let fert = 0;
    for (let oy = -2; oy <= 2; oy++)
      for (let ox = -2; ox <= 2; ox++) {
        const x = (cell % W) + ox;
        const y = Math.floor(cell / W) + oy;
        if (x >= 0 && y >= 0 && x < W && y < t.height) fert += cellFertility(t, y * W + x);
      }
    const quality = Math.min(100, Math.trunc((fert * 100) / 250));
    const { name, namedFor } = villageName(w, s.id, founder);
    const id = w.villages.length;
    const v: Village = {
      id,
      name,
      parentId: s.id,
      x: (cell % W) * t.cellSize + (t.cellSize >> 1),
      y: Math.floor(cell / W) * t.cellSize + (t.cellSize >> 1),
      cell,
      quality,
      capacity: Math.max(40, Math.trunc((fert * vc.capacityPerFertility) / 10)),
      foundedTick: tick,
      founderId: founder,
      namedFor,
      abandonedTick: null,
      abandonedCause: null,
      resettledTicks: [],
      populationByDecade: new Array(Math.ceil(tick / (10 * TICKS_PER_YEAR))).fill(null),
      shocks: [],
    };
    w.villages.push(v);
    w.villagePopNow.push(settlers);
    w.addEvent({
      tick,
      type: "village",
      place: s.id,
      participants: [{ kind: "settlement", id: s.id, role: "town" }, ...(founder !== null ? [{ kind: "figure" as const, id: founder, role: "founder" }] : [])],
      causes: [],
      data: { action: "founded", villageId: id, name, settlers, ...(namedFor !== null ? { namedFor } : {}) },
    });
    if (founder !== null) w.markDrama(tick, founder);
  }
}

function lordOf(w: World, town: Id): Id | null {
  const t = w.titles.find((x) => x.seat === town && x.kind === "lordship");
  return t ? holderOf(w, t.id) : null;
}

function lastShock(v: Village, tick: Tick): string {
  const recent = v.shocks.filter((s) => tick - s.tick <= 15 * TICKS_PER_YEAR);
  return recent.length ? recent[recent.length - 1].cause : "poor soil";
}

function abandon(w: World, tick: Tick, v: Village, cause: string, lord: Id | null): void {
  w.bgPop[v.parentId] += w.villagePopNow[v.id];
  w.villagePopNow[v.id] = 0;
  v.abandonedTick = tick;
  v.abandonedCause = cause;
  w.addEvent({
    tick,
    type: "village",
    place: v.parentId,
    participants: [{ kind: "settlement", id: v.parentId, role: "town" }, ...(lord !== null ? [{ kind: "figure" as const, id: lord, role: "lord" }] : [])],
    causes: [],
    data: { action: "abandoned", villageId: v.id, name: v.name, cause },
  });
  if (lord !== null) w.markDrama(tick, lord);
}

/** Who leads the settlers: a younger son or a man of a modest house, not a lord. */
function pickFounder(w: World, tick: Tick, town: Id): Id | null {
  const rng = w.rng("village-founder");
  if (rng.int(100) >= w.content.demography.villages.namedFounderPct) return null;
  const pool = w.active.filter((id) => {
    const f = w.figures[id];
    if (f.sex !== "M" || !w.isActive(id) || w.state[id].settlementId !== town) return false;
    const age = w.ageYears(f, tick);
    if (age < 20 || age > 50 || (w.titlesOf.get(id) ?? []).length) return false;
    const occ = w.houses[f.houseId].occupation;
    return occ === "yeoman" || occ === "peasant" || occ === "knight" || (occ === "landed" && w.currentHead(f.houseId) !== id);
  });
  return pool.length ? rng.pick(pool) : null;
}

/** A free land cell 3-7 cells from the town, away from other places. */
function pickCell(w: World, townCell: number, salt: number): number | null {
  const t = w.terrain;
  const W = t.width;
  const tx = townCell % W;
  const ty = Math.floor(townCell / W);
  const cands: [number, number][] = [];
  for (let oy = -7; oy <= 7; oy++)
    for (let ox = -7; ox <= 7; ox++) {
      const d2 = ox * ox + oy * oy;
      if (d2 < 9 || d2 > 49) continue;
      const x = tx + ox;
      const y = ty + oy;
      if (x < 0 || y < 0 || x >= W || y >= t.height) continue;
      const c = y * W + x;
      const fert = cellFertility(t, c);
      if (fert === 0 || fert === 1) continue;
      const near = (cx: number) => {
        const dx = (cx % W) - x;
        const dy = Math.floor(cx / W) - y;
        return dx * dx + dy * dy;
      };
      if (w.settlements.some((s) => near(s.cell) < 9)) continue;
      if (w.villages.some((v) => near(v.cell) < 6)) continue;
      cands.push([fert * 10 + (t.river[c] ? 30 : 0) + (isCoastal(t, c) ? 10 : 0) + ((c * 2654435761 + salt) >>> 0) % 40, c]);
    }
  if (!cands.length) return null;
  cands.sort((a, b) => b[0] - a[0] || a[1] - b[1]);
  return cands[0][1];
}

function villageName(w: World, town: Id, founder: Id | null): { name: string; namedFor: Id | null } {
  const rng = w.rng("village-name");
  const c = w.content.cultures[w.settlementCulture[town]];
  const parent = w.settlements[town].name;
  const saint = w.localSaints.find((s) => s.place === town)?.name ?? rng.pick(w.content.names.saints);
  const used = new Set([...w.settlements.map((s) => s.name), ...w.villages.map((v) => v.name)]);
  const templates = c.villages.filter((t) => founder !== null || !/\{[Gg]\}/.test(t));
  for (let attempt = 0; attempt < 30; attempt++) {
    const t = rng.pick(templates);
    const g = founder !== null ? w.figures[founder].givenName : "";
    const name = t
      .replace("{G}", g)
      .replace("{g}", g.toLowerCase())
      .replace("{T}", parent)
      .replace("{P}", rng.pick(c.prefixes))
      .replace("{p}", rng.pick(c.prefixes).toLowerCase())
      .replace("{S}", saint)
      .replace("{s}", saint.toLowerCase());
    if (!used.has(name)) return { name, namedFor: /\{[Gg]\}/.test(t) ? founder : null };
  }
  return { name: `${rng.pick(c.prefixes)}${rng.pick(c.suffixes)} ${w.villages.length}`, namedFor: null };
}
