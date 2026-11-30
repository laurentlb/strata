// World statistics for the Atlas: decade-by-decade series (population, life,
// death, wealth, realms, peoples, turmoil, families) and a hall of records.

import { Figure, History, Id, TICKS_PER_YEAR } from "../core/types";
import { Narrator } from "../narrate/biography";

const DECADE = 10 * TICKS_PER_YEAR;
const VIOLENT = new Set(["murdered", "slain", "executed", "battle"]);
const NATURAL = new Set(["childhood_illness", "illness", "accident", "old_age", "childbirth", "grief"]);

export function worldStats(h: History, n: Narrator) {
  const end = h.meta.endTick;
  const nDec = Math.floor(end / DECADE) + 1; // boundaries 0, 10y, …
  const years = Array.from({ length: nDec }, (_, d) => h.meta.config.startYear + d * 10);
  const figs = h.figures;
  const inRecord = (f: Figure, t: number) => f.birthTick <= t && (f.deathTick === null || f.deathTick > t) && (f.fadeTick === null || f.fadeTick > t);
  const bucket = (tick: number) => Math.min(nDec - 1, Math.floor(tick / DECADE));
  const zeros = () => new Array(nDec).fill(0);

  // ---- population & life ----
  const background = years.map((_, d) => h.settlements.reduce((a, s) => a + (s.populationByDecade[d] ?? 0), 0));
  const notables = years.map((_, d) => figs.filter((f) => inRecord(f, d * DECADE)).length);
  const births = zeros();
  const deaths = zeros();
  const infantDeaths = zeros();
  const adultAges: number[][] = years.map(() => []);
  const causes = { natural: zeros(), violence: zeros(), famine: zeros(), plague: zeros() };
  for (const e of h.events) {
    const d = bucket(e.tick);
    if (e.type === "birth") births[d]++;
    if (e.type === "death") {
      deaths[d]++;
      const c = String(e.data?.cause);
      const age = Number(e.data?.age);
      if (age < 1) infantDeaths[d]++;
      if (age >= 15) adultAges[d].push(age);
      if (VIOLENT.has(c)) causes.violence[d]++;
      else if (c === "famine") causes.famine[d]++;
      else if (c === "plague") causes.plague[d]++;
      else if (NATURAL.has(c)) causes.natural[d]++;
    }
  }
  const avg = (xs: number[]) => (xs.length ? Math.round((xs.reduce((a, b) => a + b, 0) / xs.length) * 10) / 10 : null);
  const adultAgeAtDeath = adultAges.map(avg);
  const infantMortalityPct = births.map((b, d) => (b ? Math.round((1000 * infantDeaths[d]) / b) / 10 : null));

  // ---- wealth ----
  const occs = ["landed", "knight", "merchant", "craftsman", "steward", "yeoman", "peasant"];
  const wealthByClass: Record<string, number[]> = Object.fromEntries(occs.map((o) => [o, zeros()]));
  const gini = zeros();
  const top10 = zeros();
  const houseAliveAt = (hId: Id, t: number) => {
    const house = h.houses[hId];
    let cur: Id | null = null;
    for (const hd of house.heads) if (hd.fromTick <= t) cur = hd.figureId;
    return cur !== null && inRecord(figs[cur], t);
  };
  for (let d = 0; d < nDec; d++) {
    const ws: number[] = [];
    for (const house of h.houses) {
      if (!house.heads.length || !houseAliveAt(house.id, d * DECADE)) continue;
      const wl = house.wealthByDecade[d] ?? 0;
      ws.push(Math.max(0, wl));
      if (wealthByClass[house.occupation]) wealthByClass[house.occupation][d] += Math.max(0, wl);
    }
    ws.sort((a, b) => a - b);
    const tot = ws.reduce((a, b) => a + b, 0);
    let num = 0;
    ws.forEach((x, i) => (num += (2 * (i + 1) - ws.length - 1) * x));
    gini[d] = tot > 0 ? Math.round((100 * num) / (ws.length * tot)) / 100 : 0;
    top10[d] = tot > 0 ? Math.round((100 * ws.slice(Math.floor(ws.length * 0.9)).reduce((a, b) => a + b, 0)) / tot) : 0;
  }
  const income = years.map((_, d) => h.settlements.reduce((a, s) => a + (s.prosperityByDecade[d] ?? 0), 0));

  // ---- realms, peoples ----
  const realms = h.titles.filter((t) => t.kind === "realm");
  const realmOfAt = (lordship: Id, t: number) => {
    let r: Id | null = null;
    for (const l of h.titles[lordship].lieges) if (l.fromTick <= t) r = l.realmId;
    return r;
  };
  const realmSeries = realms.map((r) => ({ id: r.id, name: r.name.replace("Kingdom of ", ""), towns: zeros(), population: zeros(), income: zeros() }));
  const ri = new Map(realms.map((r, i) => [r.id, i]));
  for (let d = 0; d < nDec; d++) {
    for (const s of h.settlements) {
      const r = realmOfAt(s.id, d * DECADE);
      if (r === null) continue;
      const x = realmSeries[ri.get(r)!];
      x.towns[d]++;
      x.population[d] += s.populationByDecade[d] ?? 0;
      x.income[d] += s.prosperityByDecade[d] ?? 0;
    }
  }
  const cultureSeries = h.cultures.map((c) => ({ id: c.id, name: c.name, towns: zeros(), population: zeros() }));
  for (let d = 0; d < nDec; d++)
    for (const s of h.settlements) {
      const c = s.cultureByDecade[d];
      if (c === undefined) continue;
      cultureSeries[c].towns[d]++;
      cultureSeries[c].population[d] += s.populationByDecade[d] ?? 0;
    }

  // ---- turmoil & families ----
  const turmoilTypes = ["war", "battle", "rebellion", "murder", "duel", "execution", "feud", "famine", "plague"] as const;
  const turmoil: Record<string, number[]> = Object.fromEntries(turmoilTypes.map((t) => [t, zeros()]));
  const rises = zeros();
  const extinctions = zeros();
  const legendsBorn = zeros();
  const artifactsMade = zeros();
  const marriages = zeros();
  const loveMatches = zeros();
  for (const e of h.events) {
    const d = bucket(e.tick);
    if (turmoil[e.type]) turmoil[e.type][d]++;
    if (e.type === "rise") rises[d]++;
    if (e.type === "extinction") extinctions[d]++;
    if (e.type === "legend") legendsBorn[d]++;
    if (e.type === "artifact" && e.data?.action === "made") artifactsMade[d]++;
    if (e.type === "marriage") {
      marriages[d]++;
      if (e.data?.love) loveMatches[d]++;
    }
  }
  const housesAlive = years.map((_, d) => h.houses.filter((x) => x.heads.length && houseAliveAt(x.id, d * DECADE)).length);

  // ---- hall of records ----
  type Rec = { label: string; text: string };
  const records: Rec[] = [];
  const life = (f: Figure) => ((f.deathTick ?? end) - f.birthTick) / TICKS_PER_YEAR;
  const born = figs.filter((f) => f.origin === "born" && f.deathTick !== null);
  const oldest = born.slice().sort((a, b) => life(b) - life(a))[0];
  if (oldest) records.push({ label: "Longest life", text: `${n.name(oldest.id)}, ${Math.floor(life(oldest))} years` });
  const mostKids = figs.slice().sort((a, b) => b.childIds.length - a.childIds.length)[0];
  records.push({ label: "Most children", text: `${n.name(mostKids.id)}, ${mostKids.childIds.length}` });
  let longest: { fig: Id; title: string; years: number } | null = null;
  for (const t of h.titles)
    t.holders.forEach((hd, i) => {
      const next = t.holders[i + 1];
      const f = figs[hd.figureId];
      const stop = Math.min(next ? next.fromTick : end, f.deathTick ?? end, f.fadeTick ?? end);
      const yrs = (stop - hd.fromTick) / TICKS_PER_YEAR;
      if (!longest || yrs > longest.years) longest = { fig: hd.figureId, title: t.name, years: yrs };
    });
  if (longest) {
    const l = longest as { fig: Id; title: string; years: number };
    records.push({ label: "Longest reign", text: `${n.name(l.fig)}, ${Math.floor(l.years)} years (${l.title})` });
  }
  const richest = h.houses.filter((x) => x.wealthByDecade.some((v) => v !== null)).map((x) => [x, Math.max(...x.wealthByDecade.filter((v): v is number => v !== null))] as const).sort((a, b) => b[1] - a[1])[0];
  if (richest) records.push({ label: "Greatest fortune", text: `the House of ${n.houseName(richest[0].id)}, ${richest[1]} marks` });
  const longestHouse = h.houses.filter((x) => x.heads.length).map((x) => [x, x.heads.length] as const).sort((a, b) => b[1] - a[1])[0];
  if (longestHouse) records.push({ label: "Most generations of heads", text: `the House of ${n.houseName(longestHouse[0].id)}, ${longestHouse[1]} heads` });
  const kills = new Map<Id, number>();
  for (const e of h.events)
    if ((e.type === "duel" && e.data?.fatal) || (e.type === "vengeance" && e.data?.outcome === "killed")) {
      const k = e.participants.find((p) => p.role === "winner" || p.role === "avenger")!.id;
      kills.set(k, (kills.get(k) ?? 0) + 1);
    }
  const killer = [...kills.entries()].sort((a, b) => b[1] - a[1])[0];
  if (killer) records.push({ label: "Deadliest blade", text: `${n.name(killer[0])}, ${killer[1]} men killed in duels and vengeance` });
  const battles = h.events.filter((e) => e.type === "battle").map((b) => [b, h.events.filter((x) => x.type === "death" && x.causes[0] === b.id).length] as const);
  const bloodiest = battles.sort((a, b) => b[1] - a[1])[0];
  if (bloodiest) records.push({ label: "Bloodiest battle", text: `the ${bloodiest[0].data?.name} (${h.meta.config.startYear + Math.floor(bloodiest[0].tick / TICKS_PER_YEAR)}), ${bloodiest[1]} notable dead` });
  const biggest = h.settlements.map((s) => [s, Math.max(...s.populationByDecade)] as const).sort((a, b) => b[1] - a[1])[0];
  records.push({ label: "Greatest town", text: `${n.place(biggest[0].id)}, ${biggest[1]} souls at its height` });
  const richTown = h.settlements.map((s) => [s, Math.max(...s.prosperityByDecade)] as const).sort((a, b) => b[1] - a[1])[0];
  records.push({ label: "Richest town", text: `${n.place(richTown[0].id)}, ${richTown[1]} marks a year` });
  const travelled = h.artifacts.slice().sort((a, b) => b.owners.length - a.owners.length)[0];
  if (travelled) records.push({ label: "Most-handed treasure", text: `${n.artifactName(travelled.id)}, ${travelled.owners.length} owners` });
  const bigRealm = realmSeries.map((r) => [r, Math.max(...r.towns)] as const).sort((a, b) => b[1] - a[1])[0];
  if (bigRealm) records.push({ label: "Largest kingdom", text: `${bigRealm[0].name}, ${bigRealm[1]} towns at its height` });

  return {
    years,
    population: { background, notables, births, deaths },
    life: { adultAgeAtDeath, infantMortalityPct },
    causes,
    wealth: { byClass: wealthByClass, gini, top10, income },
    realms: realmSeries,
    cultures: cultureSeries,
    turmoil,
    families: { housesAlive, rises, extinctions, marriages, loveMatches },
    culture: { legendsBorn, artifactsMade },
    records,
  };
}
