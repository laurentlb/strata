// Statistics over a History. Pure functions, usable by the CLI and later by the Atlas.
//
// Metrics are flat `name -> number` so they can be aggregated across seeds,
// compared against a baseline, and checked against plausibility targets.
// Mortality uses a life table with censoring (faded / still alive figures
// leave observation without dying).

import { Figure, History, TICKS_PER_YEAR } from "../core/types";

export interface Stats {
  scalars: Record<string, number>;
  series: Record<string, number[]>; // per decade
  distributions: Record<string, Record<string, number>>;
}

const DECADE = 10 * TICKS_PER_YEAR;

/** Safe max/min for large arrays (spread into Math.max overflows the stack). */
export function maxOf(xs: Iterable<number>, dflt = 0): number {
  let m = -Infinity;
  for (const x of xs) if (x > m) m = x;
  return m === -Infinity ? dflt : m;
}
export function minOf(xs: Iterable<number>, dflt = 0): number {
  let m = Infinity;
  for (const x of xs) if (x < m) m = x;
  return m === Infinity ? dflt : m;
}

export function mean(xs: number[]): number {
  return xs.length === 0 ? NaN : xs.reduce((a, b) => a + b, 0) / xs.length;
}

export function inRecordAt(f: Figure, tick: number): boolean {
  return f.birthTick <= tick && (f.deathTick === null || f.deathTick > tick) && (f.fadeTick === null || f.fadeTick > tick);
}

/** Life table from born figures. Returns survivorship l[a] (fraction surviving to exact age a). */
function lifeTable(born: Figure[], end: number): number[] {
  const MAXA = 111;
  const deaths = new Array(MAXA).fill(0);
  const exits = new Array(MAXA).fill(0); // censored (fade or end of sim) in year of age a
  for (const f of born) {
    const stop = f.deathTick ?? f.fadeTick ?? end;
    const a = Math.min(MAXA - 1, Math.floor((stop - f.birthTick) / TICKS_PER_YEAR));
    if (f.deathTick !== null) deaths[a]++;
    else exits[a]++;
  }
  const l = new Array(MAXA + 1).fill(0);
  l[0] = 1;
  let atRisk = born.length;
  for (let a = 0; a < MAXA; a++) {
    // Censored figures count as half-exposed in their last year.
    const exposed = atRisk - exits[a] / 2;
    const q = exposed > 0 ? deaths[a] / exposed : 1;
    l[a + 1] = l[a] * (1 - Math.min(1, q));
    atRisk -= deaths[a] + exits[a];
  }
  return l;
}

function lifeExpectancy(l: number[], from: number): number {
  if (l[from] <= 0) return NaN;
  let years = 0;
  for (let a = from; a < l.length - 1; a++) years += (l[a] + l[a + 1]) / 2;
  return years / l[from];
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
  s["figures.faded"] = figs.filter((f) => f.fadeTick !== null).length;
  s["figures.fadedPct"] = (100 * s["figures.faded"]) / Math.max(1, figs.length);
  s["events.total"] = h.events.length;
  for (const e of h.events) s[`events.${e.type}`] = (s[`events.${e.type}`] ?? 0) + 1;

  // ---- notable population (in the record) ----
  const notables: number[] = [];
  for (let t = 0; t <= end; t += DECADE) notables.push(figs.filter((f) => inRecordAt(f, t)).length);
  const n0 = notables[0];
  const nEnd = figs.filter((f) => inRecordAt(f, end)).length;
  s["notables.start"] = n0;
  s["notables.end"] = nEnd;
  s["notables.peak"] = maxOf(notables);
  s["notables.min"] = minOf(notables);
  s["notables.growthPctPerYear"] = n0 > 0 && nEnd > 0 ? (Math.pow(nEnd / n0, 1 / years) - 1) * 100 : -100;
  const mid = notables[Math.floor(notables.length / 2)];
  s["notables.growthSecondHalfPctPerYear"] =
    mid > 0 && nEnd > 0 ? (Math.pow(nEnd / mid, 1 / (years - Math.floor(notables.length / 2) * 10)) - 1) * 100 : -100;
  // Stability: coefficient of variation over the second half of the run.
  const half = notables.slice(Math.floor(notables.length / 2));
  const hm = mean(half);
  s["notables.cvSecondHalfPct"] = (100 * Math.sqrt(mean(half.map((x) => (x - hm) ** 2)))) / Math.max(1, hm);

  // ---- background population ----
  const nDecPts = minOf(h.settlements.map((x) => x.populationByDecade.length));
  const bg: number[] = [];
  for (let d = 0; d < nDecPts; d++) bg.push(h.settlements.reduce((a, x) => a + x.populationByDecade[d], 0));
  const cap = h.settlements.reduce((a, x) => a + x.capacity, 0);
  s["background.start"] = bg[0] ?? 0;
  s["background.end"] = bg[bg.length - 1] ?? 0;
  s["background.endPctOfCapacity"] = (100 * s["background.end"]) / Math.max(1, cap);
  s["background.growthPctPerYear"] =
    bg.length > 1 && bg[0] > 0 ? (Math.pow(bg[bg.length - 1] / bg[0], 1 / years) - 1) * 100 : 0;
  s["geo.settlements"] = h.settlements.length;
  s["geo.routes"] = h.routes.length;
  s["geo.seaRoutes"] = h.routes.filter((r) => r.sea).length;
  s["geo.landPct"] = (100 * h.terrain.biome.filter((b) => b !== 0).length) / h.terrain.biome.length;
  s["geo.riverCells"] = h.terrain.river.reduce((a, b) => a + b, 0);

  // ---- mortality (born figures, life table) ----
  const l = lifeTable(born, end);
  s["mortality.e0"] = lifeExpectancy(l, 0);
  s["mortality.e15"] = lifeExpectancy(l, 15);
  s["mortality.infantPct"] = 100 * (1 - l[1]);
  s["mortality.under5Pct"] = 100 * (1 - l[5]);
  s["mortality.reached60Pct"] = l[15] > 0 ? (100 * l[60]) / l[15] : NaN;
  const dead = figs.filter((f) => f.deathTick !== null);
  const lifespan = (f: Figure) => ((f.deathTick ?? end) - f.birthTick) / TICKS_PER_YEAR;
  s["mortality.maxAge"] = maxOf(dead.map(lifespan));
  const causes: Record<string, number> = {};
  for (const f of dead) causes[f.deathCause!] = (causes[f.deathCause!] ?? 0) + 1;
  const causePct: Record<string, number> = {};
  for (const [c, n] of Object.entries(causes)) causePct[c] = (100 * n) / dead.length;
  for (const c of ["childbirth", "famine", "plague", "accident"]) s[`deaths.${c}Pct`] = causePct[c] ?? 0;

  // ---- fertility (women observed to 45 without fading) ----
  const age = (f: Figure, t: number) => (t - f.birthTick) / TICKS_PER_YEAR;
  const completed = figs.filter(
    (f) =>
      f.sex === "F" &&
      f.birthTick + 45 * TICKS_PER_YEAR <= end &&
      (f.fadeTick === null || age(f, f.fadeTick) >= 45) &&
      (f.deathTick === null || age(f, f.deathTick) >= 45),
  );
  s["fertility.completedWomen"] = completed.length;
  const married45 = completed.filter((f) => f.spouseIds.length > 0);
  s["fertility.childrenPerMarriedWoman45"] = mean(married45.map((f) => f.childIds.length));
  s["fertility.childlessMarriedPct"] =
    (100 * married45.filter((f) => f.childIds.length === 0).length) / Math.max(1, married45.length);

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
      if (e.tick > 0 && f.origin === "born") firstMarriageAge[f.sex].push(age(f, e.tick));
    }
  }
  s["marriage.firstAgeM"] = mean(firstMarriageAge.M);
  s["marriage.firstAgeF"] = mean(firstMarriageAge.F);
  s["marriage.remarriages"] = remarriages;
  const reached30 = born.filter((f) => {
    const stop = f.deathTick ?? f.fadeTick ?? end;
    return stop - f.birthTick >= 30 * TICKS_PER_YEAR;
  });
  s["marriage.neverMarriedAt30Pct"] =
    (100 *
      reached30.filter((f) => {
        const t = firstMarriageTick.get(f.id);
        return t === undefined || t - f.birthTick > 30 * TICKS_PER_YEAR;
      }).length) /
    Math.max(1, reached30.length);
  s["marriage.withCommonerPct"] = (100 * s["figures.commoners"]) / Math.max(1, s["events.marriage"] ?? 0);

  // ---- houses & lineages ----
  const headed = h.houses.filter((x) => x.heads.length > 0);
  const lastHeadInRecord = (x: (typeof h.houses)[number]) => inRecordAt(figs[x.heads[x.heads.length - 1].figureId], end);
  s["houses.headed"] = headed.length;
  s["houses.livingHeadedAtEnd"] = headed.filter(lastHeadInRecord).length;
  const founders = headed.filter((x) => x.origin === "founder");
  s["houses.foundersSurvivingPct"] = (100 * founders.filter(lastHeadInRecord).length) / Math.max(1, founders.length);
  const houseSize = new Map<number, number>();
  for (const f of figs) houseSize.set(f.houseId, (houseSize.get(f.houseId) ?? 0) + 1);
  s["houses.with10plusMembers"] = [...houseSize.values()].filter((n) => n >= 10).length;
  s["houses.largest"] = maxOf(houseSize.values());
  s["houses.maxHeads"] = maxOf(h.houses.map((x) => x.heads.length));
  s["houses.meanHeadsOfFounderHouses"] = mean(founders.map((x) => x.heads.length));
  const depth: number[] = new Array(figs.length).fill(0);
  for (const f of figs) {
    const pd = Math.max(f.fatherId !== null ? depth[f.fatherId] : -1, f.motherId !== null ? depth[f.motherId] : -1);
    depth[f.id] = pd + 1; // parents always have lower ids
  }
  s["lineage.maxGenerations"] = maxOf(depth);
  const succ = h.events.filter((e) => e.type === "succession");
  const rel: Record<string, number> = {};
  for (const e of succ) rel[String(e.data?.relation)] = (rel[String(e.data?.relation)] ?? 0) + 1;
  for (const r of ["son", "grandson", "brother", "nephew", "uncle", "kinsman"])
    s[`succession.${r}Pct`] = (100 * (rel[r] ?? 0)) / Math.max(1, succ.length);
  s["succession.minorHeirPct"] = (100 * succ.filter((e) => Number(e.data?.age) < 16).length) / Math.max(1, succ.length);

  // ---- record depth: how much is known per adult life ----
  const evCount = new Array(figs.length).fill(0);
  for (const e of h.events) for (const p of e.participants) if (p.kind === "figure") evCount[p.id]++;
  const adultsInRecord = figs.filter((f) => {
    const stop = f.deathTick ?? f.fadeTick ?? end;
    return stop - f.birthTick >= 16 * TICKS_PER_YEAR;
  });
  s["record.eventsPerAdult"] = mean(adultsInRecord.map((f) => evCount[f.id]));
  s["record.causedEventsPct"] = (100 * h.events.filter((e) => e.causes.length > 0).length) / Math.max(1, h.events.length);

  // ---- drama & story structure ----
  const count = (t: string) => h.events.filter((e) => e.type === t).length;
  const murders = h.events.filter((e) => e.type === "murder");
  s["drama.murders"] = murders.length;
  s["drama.secretMurderPct"] = (100 * murders.filter((e) => e.data?.secret).length) / Math.max(1, murders.length);
  const acc = h.events.filter((e) => e.type === "accusation");
  s["drama.accusations"] = acc.length;
  s["drama.falseAccusationPct"] = (100 * acc.filter((e) => !e.data?.true).length) / Math.max(1, acc.length);
  const veng = h.events.filter((e) => e.type === "vengeance");
  s["drama.vengeanceAttempts"] = veng.length;
  s["drama.vengeanceKills"] = veng.filter((e) => e.data?.outcome === "killed").length;
  s["drama.feuds"] = count("feud");
  s["drama.reconciliations"] = count("reconciliation");
  s["drama.usurpations"] = count("usurpation");
  s["drama.executions"] = count("execution");
  s["drama.duels"] = count("duel");
  s["drama.rivalries"] = count("rivalry");
  s["war.wars"] = count("war");
  s["war.battles"] = count("battle");
  s["war.conquests"] = count("conquest");
  s["war.battleDeaths"] = dead.filter((f) => f.deathCause === "battle").length;
  const adultMaleDeaths = dead.filter((f) => f.sex === "M" && lifespan(f) >= 16);
  s["drama.violentAdultMaleDeathPct"] =
    (100 * adultMaleDeaths.filter((f) => ["murdered", "slain", "executed", "battle"].includes(f.deathCause!)).length) /
    Math.max(1, adultMaleDeaths.length);
  s["social.friendships"] = count("friendship");
  s["social.affairs"] = count("affair");
  s["social.affairsDiscoveredPct"] = (100 * count("betrayal")) / Math.max(1, count("affair"));
  s["social.hiddenParentage"] = figs.filter((f) => f.biologicalFatherId !== null).length;
  s["social.hiddenParentageHeadsOrLords"] = figs.filter(
    (f) =>
      f.biologicalFatherId !== null &&
      (h.titles.some((t) => t.holders.some((x) => x.figureId === f.id)) || h.houses.some((x) => x.heads.some((y) => y.figureId === f.id))),
  ).length;
  for (const k of ["chapel", "abbey", "castle", "battlefield"]) s[`sites.${k}`] = h.sites.filter((x) => x.kind === k).length;
  s["sites.ruined"] = h.sites.filter((x) => x.ruinedTick !== null).length;
  s["sites.burials"] = h.sites.reduce((a, x) => a + x.burials.length, 0);
  const lords = new Set(h.titles.flatMap((t) => t.holders.map((x) => x.figureId)));
  const deadLords = [...lords].filter((id) => figs[id].deathTick !== null);
  s["sites.lordsWithKnownTombPct"] = (100 * deadLords.filter((id) => figs[id].burialSiteId !== null).length) / Math.max(1, deadLords.length);
  // ---- love, women, politics ----
  const marriages = h.events.filter((e) => e.type === "marriage");
  s["love.loves"] = count("love");
  s["love.forbiddenPct"] = (100 * h.events.filter((e) => e.type === "love" && e.data?.forbidden).length) / Math.max(1, count("love"));
  s["love.loveMatchPct"] = (100 * marriages.filter((e) => e.data?.love).length) / Math.max(1, marriages.length);
  s["love.arrangedPct"] = (100 * marriages.filter((e) => e.data?.arranged || e.data?.alliance).length) / Math.max(1, marriages.length);
  s["love.elopements"] = count("elopement");
  s["love.heartbreaks"] = count("heartbreak");
  s["love.griefDeaths"] = dead.filter((f) => f.deathCause === "grief").length;
  s["love.rekindledAffairs"] = h.events.filter((e) => e.type === "affair" && e.data?.rekindled).length;
  const holdersF = new Set(h.titles.flatMap((t) => t.holders.filter((x) => h.figures[x.figureId].sex === "F").map((x) => x.figureId)));
  s["women.titleHolders"] = holdersF.size;
  s["women.queens"] = new Set(h.titles.filter((t) => t.kind === "realm").flatMap((t) => t.holders.filter((x) => h.figures[x.figureId].sex === "F").map((x) => x.figureId))).size;
  s["women.regencies"] = count("regency");
  s["women.murderers"] = h.events.filter((e) => (e.type === "murder" || (e.type === "vengeance" && e.data?.method === "poison")) && h.figures[e.participants[0].id].sex === "F").length;
  s["women.abbesses"] = figs.filter((f) => f.office?.startsWith("Abbess")).length;
  s["women.inConflictPct"] = 0; // set below
  s["politics.rebellions"] = count("rebellion");
  s["politics.depositions"] = count("deposition");
  s["politics.independence"] = count("independence");
  s["intrigue.discoveries"] = count("discovery");
  s["intrigue.blackmail"] = count("blackmail");
  s["intrigue.revelations"] = count("revelation");
  s["intrigue.confessions"] = count("confession");
  s["intrigue.conspiracies"] = h.events.filter((e) => e.type === "conspiracy" && e.data?.stage === "formed").length;
  s["intrigue.conspiraciesExposed"] = h.events.filter((e) => e.type === "conspiracy" && e.data?.stage !== "formed").length;
  s["intrigue.coups"] = count("coup");
  const vil = h.villages ?? [];
  const vev = h.events.filter((e) => e.type === "village");
  s["villages.founded"] = vev.filter((e) => e.data?.action === "founded").length;
  s["villages.deserted"] = vev.filter((e) => e.data?.action === "abandoned").length;
  s["villages.desertedPct"] = (100 * vil.filter((v) => v.abandonedTick !== null).length) / Math.max(1, vil.length);
  s["villages.resettled"] = vev.filter((e) => e.data?.action === "resettled").length;
  s["villages.burned"] = vev.filter((e) => e.data?.action === "burned").length;
  s["knowledge.knowersPerSecret"] = (h.secrets ?? []).reduce((a, x) => a + x.known.length, 0) / Math.max(1, (h.secrets ?? []).length);
  s["knowledge.rumours"] = (h.secrets ?? []).reduce((a, x) => a + x.rumours.length, 0);
  s["goals.total"] = (h.goals ?? []).length;
  s["goals.mistaken"] = (h.goals ?? []).filter((g) => g.mistaken).length;
  s["goals.vengeanceAchievedPct"] = (100 * (h.goals ?? []).filter((g) => g.kind === "avenge" && g.outcome === "achieved").length) / Math.max(1, (h.goals ?? []).filter((g) => g.kind === "avenge" && g.outcome !== "ongoing").length);
  s["intrigue.coupsKilledPct"] = (100 * h.events.filter((e) => e.type === "coup" && e.data?.outcome === "killed").length) / Math.max(1, count("coup"));
  s["politics.crushed"] = count("submission");
  s["politics.alliances"] = count("alliance");
  s["politics.realmsAtEnd"] = h.titles.filter((t) => t.kind === "realm" && h.titles.some((l) => l.kind === "lordship" && l.lieges.length && l.lieges[l.lieges.length - 1].realmId === t.id)).length;
  s["politics.epithets"] = figs.filter((f) => f.epithet && !["the Younger", "the Elder"].includes(f.epithet)).length;
  // ---- economy ----
  const lastW = (x: (typeof h.houses)[number]): number => (x.wealthByDecade.length ? (x.wealthByDecade[x.wealthByDecade.length - 1] ?? 0) : 0);
  const liveHouses = headed.filter(lastHeadInRecord);
  const wealths = liveHouses.map(lastW).sort((a, b) => a - b);
  const pos = wealths.map((x) => Math.max(0, x));
  const totalW = pos.reduce((a, b) => a + b, 0);
  let giniNum = 0;
  pos.forEach((x, i) => (giniNum += (2 * (i + 1) - pos.length - 1) * x));
  s["economy.gini"] = totalW > 0 ? giniNum / (pos.length * totalW) : 0;
  s["economy.indebtedPct"] = (100 * wealths.filter((x) => x < 0).length) / Math.max(1, wealths.length);
  s["economy.poorPct"] = (100 * wealths.filter((x) => x >= 0 && x < 15).length) / Math.max(1, wealths.length);
  s["economy.richPct"] = (100 * wealths.filter((x) => x >= 250).length) / Math.max(1, wealths.length);
  s["economy.top10PctShare"] = totalW > 0 ? (100 * pos.slice(Math.floor(pos.length * 0.9)).reduce((a, b) => a + b, 0)) / totalW : 0;
  for (const occ of ["landed", "knight", "merchant", "craftsman", "yeoman", "peasant"]) {
    const xs = liveHouses.filter((x) => x.occupation === occ).map(lastW);
    s[`economy.meanWealth.${occ}`] = xs.length ? mean(xs) : 0;
  }
  // Concentration of wealth in places: share of income produced by the richest fifth of settlements.
  const prosp = h.settlements.map((x) => (x.prosperityByDecade.length ? x.prosperityByDecade[x.prosperityByDecade.length - 1] : 0)).sort((a, b) => b - a);
  const totalP = prosp.reduce((a, b) => a + b, 0);
  s["economy.top20PctPlacesShare"] = totalP > 0 ? (100 * prosp.slice(0, Math.max(1, Math.floor(prosp.length / 5))).reduce((a, b) => a + b, 0)) / totalP : 0;
  s["economy.loans"] = count("loan");
  s["economy.defaults"] = count("default");
  s["economy.landSales"] = count("sale");
  s["economy.ennoblements"] = count("ennoblement");
  s["economy.ruins"] = h.events.filter((e) => e.type === "ruin" && e.participants.some((p) => p.kind === "house")).length;
  s["economy.moneyMarriages"] = marriages.filter((e) => e.data?.money).length;
  // Life expectancy at 20 by the wealth of a figure's house at the time of death.
  const wealthAt = (f: Figure) => {
    const hs = h.houses[f.houseId].wealthByDecade;
    const d = Math.min(hs.length - 1, Math.floor(((f.deathTick ?? end) as number) / DECADE));
    return d >= 0 ? (hs[d] ?? 0) : 0;
  };
  const adultDeaths = dead.filter((f) => lifespan(f) >= 20 && f.origin === "born");
  const richD = adultDeaths.filter((f) => wealthAt(f) >= 250).map(lifespan);
  const poorD = adultDeaths.filter((f) => wealthAt(f) < 15).map(lifespan);
  s["economy.ageAtDeathRich"] = richD.length ? mean(richD) : NaN;
  s["economy.ageAtDeathPoor"] = poorD.length ? mean(poorD) : NaN;

  // ---- cultures ----
  const cultureEnd = h.settlements.map((x) => x.cultureByDecade[x.cultureByDecade.length - 1]);
  const cultureStart = h.settlements.map((x) => x.cultureByDecade[0]);
  s["cultures.present"] = new Set(cultureStart).size;
  s["cultures.atEnd"] = new Set(cultureEnd).size;
  s["cultures.townsChangedPct"] = (100 * cultureEnd.filter((c, i) => c !== cultureStart[i]).length) / Math.max(1, cultureEnd.length);
  s["cultures.mixedMarriagePct"] =
    (100 * marriages.filter((e) => { const [a, b] = e.participants.map((p) => figs[p.id].culture); return a !== b; }).length) / Math.max(1, marriages.length);
  s["cultures.foreignLordPct"] = (() => {
    let n = 0, f = 0;
    for (const t of h.titles) if (t.kind === "lordship") for (const hd of t.holders) {
      n++;
      const d = Math.min(h.settlements[t.seat].cultureByDecade.length - 1, Math.floor(hd.fromTick / DECADE));
      if (figs[hd.figureId].culture !== h.settlements[t.seat].cultureByDecade[d]) f++;
    }
    return (100 * f) / Math.max(1, n);
  })();
  s["cultures.elections"] = h.events.filter((e) => e.type === "title" && e.data?.how === "election").length;

  // ---- artifacts ----
  const arts = h.artifacts ?? [];
  s["artifacts.total"] = arts.length;
  s["artifacts.meanOwners"] = mean(arts.map((a) => a.owners.length));
  s["artifacts.maxOwners"] = maxOf(arts.map((a) => a.owners.length));
  for (const k of ["held", "buried", "treasury", "lost", "hoard", "unknown"]) s[`artifacts.fate.${k}`] = arts.filter((a) => a.fate.kind === k).length;
  const actions = h.events.filter((e) => e.type === "artifact");
  for (const k of ["looted", "stolen", "sold", "donated", "lost"]) s[`artifacts.${k}`] = actions.filter((e) => e.data?.action === k).length;
  s["artifacts.crossedHouses"] = arts.filter((a) => new Set(a.owners.filter((o) => o.figureId !== null).map((o) => h.figures[o.figureId!].houseId)).size >= 3).length;
  s["legends.cursed"] = (h.legends ?? []).filter((l) => l.kind === "cursed").length;
  const legends = h.legends ?? [];
  s["legends.total"] = legends.length;
  for (const k of ["hero", "ghost", "saint", "haunted_field", "curse"]) s[`legends.${k}`] = legends.filter((l) => l.kind === k).length;
  s["legends.meanVersions"] = mean(legends.map((l) => l.versions.length));
  s["legends.drifted Pct".replace(" ", "")] = (100 * legends.filter((l) => l.versions.length > 1).length) / Math.max(1, legends.length);
  s["legends.falseNowPct"] = (100 * legends.filter((l) => l.versions[l.versions.length - 1].truth !== "true").length) / Math.max(1, legends.length);
  // Causal depth: longest chain of causes leading to each event, and the time it spans.
  const depthE = new Array(h.events.length).fill(0);
  const rootTick = h.events.map((e) => e.tick);
  for (const e of h.events)
    for (const c of e.causes) {
      depthE[e.id] = Math.max(depthE[e.id], depthE[c] + 1);
      rootTick[e.id] = Math.min(rootTick[e.id], rootTick[c]);
    }
  s["story.maxCausalDepth"] = maxOf(depthE);
  s["story.eventsDepth4plus"] = depthE.filter((x) => x >= 4).length;
  const DRAMA = new Set(["rivalry", "duel", "plot", "murder", "accusation", "vengeance", "feud", "reconciliation", "execution", "usurpation", "war", "battle", "conquest", "friendship", "affair", "betrayal", "foundation", "love", "elopement", "heartbreak", "regency", "vows", "alliance", "rebellion", "deposition", "independence"]);
  const dramaEvents = h.events.filter((e) => DRAMA.has(e.type));
  s["story.maxChainYears"] = maxOf(dramaEvents.map((e) => (e.tick - rootTick[e.id]) / TICKS_PER_YEAR));
  s["story.generationalChains"] = dramaEvents.filter((e) => e.tick - rootTick[e.id] >= 25 * TICKS_PER_YEAR).length;
  const inDrama = new Set<number>();
  for (const e of dramaEvents) for (const p of e.participants) if (p.kind === "figure") inDrama.add(p.id);
  const CONFLICT = new Set(["rivalry", "duel", "plot", "murder", "accusation", "vengeance", "feud", "execution", "usurpation", "battle", "conquest", "betrayal", "rebellion", "deposition", "elopement", "regency"]);
  const inConflict = new Set<number>();
  for (const e of h.events) if (CONFLICT.has(e.type)) for (const p of e.participants) if (p.kind === "figure") inConflict.add(p.id);
  s["story.adultsInConflictPct"] = (100 * adultsInRecord.filter((f) => inConflict.has(f.id)).length) / Math.max(1, adultsInRecord.length);
  const adultWomen = adultsInRecord.filter((f) => f.sex === "F");
  s["women.inConflictPct"] = (100 * adultWomen.filter((f) => inConflict.has(f.id)).length) / Math.max(1, adultWomen.length);
  s["women.inDramaPct"] = (100 * adultWomen.filter((f) => inDrama.has(f.id)).length) / Math.max(1, adultWomen.length);
  s["women.peacemakers"] = h.events.filter((e) => e.type === "reconciliation" && e.participants.some((p) => p.role === "peacemaker")).length;
  s["story.adultsInDramaPct"] = (100 * adultsInRecord.filter((f) => inDrama.has(f.id)).length) / Math.max(1, adultsInRecord.length);

  const fadeReasons: Record<string, number> = {};
  for (const f of figs) if (f.fadeReason) fadeReasons[f.fadeReason] = (fadeReasons[f.fadeReason] ?? 0) + 1;

  // ---- per-decade series ----
  const nDec = Math.max(1, Math.ceil(end / DECADE));
  const births = new Array(nDec).fill(0);
  const deaths = new Array(nDec).fill(0);
  const fades = new Array(nDec).fill(0);
  for (const e of h.events) {
    const d = Math.min(nDec - 1, Math.floor(Math.max(0, e.tick - 1) / DECADE));
    if (e.type === "birth") births[d]++;
    if (e.type === "death") deaths[d]++;
    if (e.type === "fade") fades[d]++;
  }
  const housesAlive: number[] = [];
  for (let t = 0; t <= end; t += DECADE) {
    housesAlive.push(
      headed.filter((x) => {
        let cur: number | null = null;
        for (const hd of x.heads) if (hd.fromTick <= t) cur = hd.figureId;
        return cur !== null && inRecordAt(figs[cur], t);
      }).length,
    );
  }

  return {
    scalars: s,
    series: { notables, background: bg, housesAlive, births, deaths, fades },
    distributions: { deathCausesPct: causePct, fadeReasons },
  };
}
