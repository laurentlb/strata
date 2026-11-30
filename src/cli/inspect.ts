// `strata inspect [run-dir]`: read individual lives and events, to judge
// whether the history is plausible and interesting.

import { existsSync, statSync } from "node:fs";
import { join } from "node:path";
import { date, describeEvent, eventsOf, figureName, figureSummary, year } from "../analysis/describe";
import { Rng } from "../core/rng";
import { Figure, History, TICKS_PER_YEAR } from "../core/types";
import { ROOT, num, readJson } from "./common";
import { Narrator, biography } from "../narrate/biography";

function loadHistory(path: string | undefined): History {
  let p = path ?? join(ROOT, "runs", "seed-1");
  if (existsSync(p) && statSync(p).isDirectory()) p = join(p, "history.json");
  return readJson<History>(p);
}

function printLife(h: History, f: Figure): void {
  console.log(`\n=== ${figureSummary(h, f)}`);
  console.log(`    house: ${h.houses[f.houseId].name} (#${f.houseId}), born in ${h.settlements[f.birthSettlementId].name}`);
  for (const [label, id] of [["father", f.fatherId], ["mother", f.motherId]] as const) {
    if (id !== null) console.log(`    ${label}: ${figureSummary(h, h.figures[id])}`);
  }
  for (const s of f.spouseIds) console.log(`    spouse: ${figureSummary(h, h.figures[s])}`);
  for (const c of f.childIds) console.log(`    child:  ${figureSummary(h, h.figures[c])}`);
  console.log("    timeline:");
  for (const e of eventsOf(h, f.id)) {
    const age = Math.floor((e.tick - f.birthTick) / TICKS_PER_YEAR);
    const cause = e.causes.length ? `  [caused by #${e.causes.join(", #")}]` : "";
    console.log(`      ${date(h, e.tick).padEnd(9)} (age ${String(age).padStart(2)}) #${e.id} ${describeEvent(h, e)}${cause}`);
  }
}

function printEvent(h: History, id: number): void {
  const e = h.events[id];
  console.log(`#${e.id} ${date(h, e.tick)}: ${describeEvent(h, e)}`);
  const chain = (ids: number[], depth: number) => {
    for (const c of ids) {
      console.log(`${"  ".repeat(depth)}↳ caused by #${c} ${date(h, h.events[c].tick)}: ${describeEvent(h, h.events[c])}`);
      chain(h.events[c].causes, depth + 1);
    }
  };
  chain(e.causes, 1);
  const consequences = h.events.filter((x) => x.causes.includes(id));
  console.log(`  consequences: ${consequences.length}`);
  for (const x of consequences.slice(0, 30)) console.log(`  → #${x.id} ${date(h, x.tick)}: ${describeEvent(h, x)}`);
  if (consequences.length > 30) console.log(`  → ... ${consequences.length - 30} more`);
}

function printOverview(h: History): void {
  const c = h.meta.config;
  console.log(`World seed ${c.seed}: ${c.startYear}–${c.startYear + c.years}`);
  console.log(`${h.settlements.length} settlements, ${h.houses.length} houses, ${h.figures.length} figures, ${h.events.length} events`);
  const size = new Map<number, number>();
  for (const f of h.figures) size.set(f.houseId, (size.get(f.houseId) ?? 0) + 1);
  const top = [...size.entries()].sort((a, b) => b[1] - a[1]).slice(0, 10);
  console.log("\nLargest houses:");
  for (const [id, n] of top) {
    const living = h.figures.filter((f) => f.houseId === id && f.deathTick === null).length;
    console.log(`  #${id} ${h.houses[id].name}: ${n} members, ${living} living`);
  }
  console.log("\nDisasters:");
  for (const e of h.events.filter((x) => x.type === "plague" || x.type === "famine").slice(0, 40)) {
    const victims = h.events.filter((x) => x.causes.includes(e.id)).length;
    console.log(`  #${e.id} ${year(h, e.tick)}: ${describeEvent(h, e)} — ${victims} notable deaths`);
  }
}

function printYear(h: History, y: number): void {
  const t0 = (y - h.meta.config.startYear) * TICKS_PER_YEAR;
  const alive = h.figures.filter((f) => f.birthTick <= t0 && (f.deathTick === null || f.deathTick > t0)).length;
  const evs = h.events.filter((e) => e.tick >= t0 && e.tick < t0 + TICKS_PER_YEAR);
  console.log(`Year ${y}: ${alive} notable figures alive, ${evs.length} events`);
  for (const e of evs) console.log(`  ${date(h, e.tick)} #${e.id} ${describeEvent(h, e)}`);
}

export function cmdInspect(args: { _: string[]; [k: string]: unknown }): number {
  const h = loadHistory(args._[0]);
  if (typeof args.bio === "string") {
    const n = new Narrator(h);
    for (const id of args.bio.split(",")) console.log(biography(n, Number(id)), "\n");
  } else if (typeof args.figure === "string") printLife(h, h.figures[Number(args.figure)]);
  else if (typeof args.event === "string") printEvent(h, Number(args.event));
  else if (typeof args.year === "string") printYear(h, Number(args.year));
  else if (typeof args.house === "string") {
    const id = Number(args.house);
    console.log(`House ${h.houses[id].name} (#${id}), founded by ${figureName(h, h.figures[h.houses[id].founderId])}`);
    for (const f of h.figures.filter((x) => x.houseId === id)) console.log(`  ${figureSummary(h, f)}`);
  } else if (args.random !== undefined) {
    // Reproducible sample of lives (change --pick to get others).
    const n = num(args.random, 5);
    const rng = new Rng(num(args.pick, 1));
    const pool = h.figures.filter((f) => f.origin === "born" && (args.adults ? (f.deathTick ?? h.meta.endTick) - f.birthTick >= 16 * TICKS_PER_YEAR : true));
    for (let i = 0; i < n && pool.length > 0; i++) printLife(h, rng.pick(pool));
  } else if (args.busiest !== undefined) {
    const n = num(args.busiest, 5);
    const counts = new Map<number, number>();
    for (const e of h.events) for (const p of e.participants) if (p.kind === "figure") counts.set(p.id, (counts.get(p.id) ?? 0) + 1);
    const top = [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, n);
    for (const [id] of top) printLife(h, h.figures[id]);
  } else printOverview(h);
  return 0;
}
