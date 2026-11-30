// Statistics over a History. Pure functions, usable by the CLI and later by the Atlas.
//
// Metrics are flat `name -> number` so they can be aggregated across seeds,
// compared against a baseline, and checked against plausibility targets.

import { Figure, History, TICKS_PER_YEAR } from "../core/types";

export interface Stats {
  scalars: Record<string, number>;
  series: Record<string, number[]>; // per decade
  distributions: Record<string, Record<string, number>>;
}

const DECADE = 10 * TICKS_PER_YEAR;

function mean(xs: number[]): number {
  return xs.length === 0 ? NaN : xs.reduce((a, b) => a + b, 0) / xs.length;
}

function aliveAt(f: Figure, tick: number): boolean {
  return f.birthTick <= tick && (f.deathTick === null || f.deathTick > tick);
}

export function computeStats(h: History): Stats {
  const end = h.meta.endTick;
  const years = end / TICKS_PER_YEAR;
  const figs = h.figures;
  const born = figs.filter((f) => f.origin === "born");
  const s: Record<string, number> = {};

  // ---- volume ----
  s["figures.total"] = figs.length;
  s["figures.born"] = born.length;
  s["figures.commoners"] = figs.filter((f) => f.origin === "commoner").length;
  s["events.total"] = h.events.length;
  for (const e of h.events) s[`events.${e.type}`] = (s[`events.${e.type}`] ?? 0) + 1;

  // ---- population ----
  const pop: number[] = [];
  for (let t = 0; t <= end; t += DECADE) pop.push(figs.filter((f) => aliveAt(f, t)).length);
  const pop0 = pop[0];
  const popEnd = figs.filter((f) => f.deathTick === null).length;
  s["pop.start"] = pop0;
  s["pop.end"] = popEnd;
  s["pop.peak"] = Math.max(...pop);
  s["pop.min"] = Math.min(...pop);
  s["pop.growthPctPerYear"] = pop0 > 0 && popEnd > 0 ? (Math.pow(popEnd / pop0, 1 / years) - 1) * 100 : -100;

  // ---- mortality (born figures only; cohorts old enough to be fully observed) ----
  const observed = born.filter((f) => f.birthTick <= end - 90 * TICKS_PER_YEAR);
  const cohort = observed.length >= 50 ? observed : born; // fallback for short runs (biased)
  s["mortality.cohortSize"] = cohort.length;
  const lifespan = (f: Figure) => ((f.deathTick ?? end) - f.birthTick) / TICKS_PER_YEAR;
  s["mortality.e0"] = mean(cohort.map(lifespan));
  const adults = cohort.filter((f) => lifespan(f) >= 15);
  s["mortality.e15"] = mean(adults.map((f) => lifespan(f) - 15));
  const earlyBorn = born.filter((f) => f.birthTick <= end - 5 * TICKS_PER_YEAR);
  s["mortality.infantPct"] =
    (100 * earlyBorn.filter((f) => f.deathTick !== null && f.deathTick - f.birthTick < TICKS_PER_YEAR).length) /
    Math.max(1, earlyBorn.length);
  s["mortality.under5Pct"] =
    (100 * earlyBorn.filter((f) => f.deathTick !== null && f.deathTick - f.birthTick < 5 * TICKS_PER_YEAR).length) /
    Math.max(1, earlyBorn.length);
  const dead = figs.filter((f) => f.deathTick !== null);
  s["mortality.reached60Pct"] = (100 * adults.filter((f) => lifespan(f) >= 60).length) / Math.max(1, adults.length);
  s["mortality.maxAge"] = Math.max(0, ...dead.map(lifespan));
  const causes: Record<string, number> = {};
  for (const f of dead) causes[f.deathCause!] = (causes[f.deathCause!] ?? 0) + 1;
  const causePct: Record<string, number> = {};
  for (const [c, n] of Object.entries(causes)) causePct[c] = (100 * n) / dead.length;
  for (const c of ["childbirth", "famine", "plague", "accident"]) s[`deaths.${c}Pct`] = causePct[c] ?? 0;

  // ---- fertility ----
  const age = (f: Figure, t: number) => (t - f.birthTick) / TICKS_PER_YEAR;
  const completed = figs.filter(
    (f) => f.sex === "F" && f.birthTick + 45 * TICKS_PER_YEAR <= end && (f.deathTick === null || age(f, f.deathTick) >= 45),
  );
  s["fertility.completedWomen"] = completed.length;
  s["fertility.childrenPerWoman45"] = mean(completed.map((f) => f.childIds.length));
  const married45 = completed.filter((f) => f.spouseIds.length > 0);
  s["fertility.childrenPerMarriedWoman45"] = mean(married45.map((f) => f.childIds.length));
  const childless = married45.filter((f) => f.childIds.length === 0).length;
  s["fertility.childlessMarriedPct"] = (100 * childless) / Math.max(1, married45.length);

  // ---- marriage ----
  const firstMarriageAge: Record<"M" | "F", number[]> = { M: [], F: [] };
  const firstMarriageTick = new Map<number, number>();
  let remarriages = 0;
  for (const e of h.events) {
    if (e.type !== "marriage") continue;
    for (const p of e.participants) {
      const f = figs[p.id];
      if (firstMarriageTick.has(f.id)) {
        remarriages++;
        continue;
      }
      firstMarriageTick.set(f.id, e.tick);
      if (e.tick > 0) firstMarriageAge[f.sex].push(age(f, e.tick));
    }
  }
  s["marriage.firstAgeM"] = mean(firstMarriageAge.M);
  s["marriage.firstAgeF"] = mean(firstMarriageAge.F);
  s["marriage.remarriages"] = remarriages;
  const reached30 = born.filter((f) => (f.deathTick ?? end) - f.birthTick >= 30 * TICKS_PER_YEAR);
  s["marriage.neverMarriedAt30Pct"] =
    (100 *
      reached30.filter((f) => {
        const t = firstMarriageTick.get(f.id);
        return t === undefined || t - f.birthTick > 30 * TICKS_PER_YEAR;
      }).length) /
    Math.max(1, reached30.length);
  s["marriage.withCommonerPct"] = (100 * s["figures.commoners"]) / Math.max(1, s["events.marriage"] ?? 0);

  // ---- houses & lineages ----
  const living = new Set(figs.filter((f) => f.deathTick === null).map((f) => f.houseId));
  const houseSize = new Map<number, number>();
  for (const f of figs) houseSize.set(f.houseId, (houseSize.get(f.houseId) ?? 0) + 1);
  s["houses.total"] = h.houses.length;
  s["houses.livingAtEnd"] = living.size;
  s["houses.with10plusMembers"] = [...houseSize.values()].filter((n) => n >= 10).length;
  s["houses.largest"] = Math.max(0, ...houseSize.values());
  const depth: number[] = new Array(figs.length).fill(0);
  for (const f of figs) {
    const pd = Math.max(f.fatherId !== null ? depth[f.fatherId] : -1, f.motherId !== null ? depth[f.motherId] : -1);
    depth[f.id] = pd + 1; // parents always have lower ids
  }
  s["lineage.maxGenerations"] = Math.max(0, ...depth);

  // ---- per-decade series ----
  const nDec = Math.max(1, Math.ceil(end / DECADE)); // decade buckets [d*10y, (d+1)*10y)
  const births = new Array(nDec).fill(0);
  const deaths = new Array(nDec).fill(0);
  for (const e of h.events) {
    const d = Math.min(nDec - 1, Math.floor(Math.max(0, e.tick - 1) / DECADE)); // sim ticks are 1..end
    if (e.type === "birth") births[d]++;
    if (e.type === "death") deaths[d]++;
  }

  return {
    scalars: s,
    series: { population: pop, births, deaths }, // population: at each decade boundary (n+1 points)
    distributions: { deathCausesPct: causePct },
  };
}
