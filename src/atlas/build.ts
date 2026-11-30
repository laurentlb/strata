// Atlas build: History → static site with chunked JSON (nothing big is loaded up front).
//
//   data/world.json     meta, terrain (base64), settlements, routes, titles, houses, sites, chunk table
//   data/index.json     compact figure index (for names, search, family links)
//   data/stories.json   sifted stories, pre-rendered prose
//   data/legends.json   legends: versions + what the record shows
//   data/fig/K.json     figure details + biography, FIG_CHUNK figures per file
//   data/ev/K.json      events with pre-rendered text, causes, consequences, EV_CHUNK per file
//   data/place/S.json   notable events of a settlement
//
// Text markup: {{f:ID|Name}} figure link, {{s:ID|Name}} place, {{h:ID|Name}} house, [[...]] hidden truth.

import { goalLines, knowledgeLines } from "../narrate/mind";
import { worldHistory } from "../narrate/history";
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { sift } from "../analysis/sift";
import { History, Id, TICKS_PER_YEAR, TRAIT_NAMES, WorldEvent } from "../core/types";
import { Narrator, biography } from "../narrate/biography";
import { artifactScore, eventSentence, tellStory } from "../narrate/story";
import { buildCases } from "./cases";
import { worldStats } from "./worldstats";

export const FIG_CHUNK = 250;
export const EV_CHUNK = 500;

/** Bracketed hidden truths → [[...]] secret markup. */
export function secretize(text: string): string {
  return text
    .replace(/\[Hidden truth\] ([^[]*?\.)(?=\s|$)/g, "[[$1]]")
    .replace(/(?<!\[)\[(?!\[)(?:Hidden truth: )?([^[\]]+)\](?!\])/g, "[[$1]]");
}

const NOTABLE = new Set([
  "rivalry", "duel", "plot", "murder", "accusation", "vengeance", "feud", "reconciliation", "execution", "usurpation",
  "war", "battle", "conquest", "peace", "betrayal", "foundation", "ruin", "legend", "famine", "plague", "rise", "extinction", "title", "migration",
  "love", "elopement", "heartbreak", "regency", "vows", "alliance", "rebellion", "deposition", "independence", "submission",
  "village", "conspiracy", "coup", "revelation", "confession", "challenge",
]);

function b64(bytes: number[]): string {
  return Buffer.from(Uint8Array.from(bytes)).toString("base64");
}

export function eventText(n: Narrator, e: WorldEvent): string {
  const s = eventSentence(n, e);
  if (s) return secretize(s);
  const f = (role: string) => e.participants.find((p) => p.role === role && p.kind === "figure")?.id ?? null;
  const N = (role: string) => {
    const id = f(role);
    return id === null ? "someone" : n.name(id);
  };
  const place = n.place(e.place);
  switch (e.type) {
    case "birth":
      return `${N("child")} was born at ${place} to ${N("mother")} and ${N("father")}.`;
    case "death": {
      const who = n.name(e.participants[0].id);
      const killer = e.data?.killer !== undefined ? Number(e.data.killer) : null;
      if (e.data?.apparent) return `${who} died at ${place}, aged ${e.data?.age}, of ${e.data.apparent}. [[In truth, murdered by ${killer !== null ? n.name(killer) : "an unknown hand"}.]]`;
      const how: Record<string, string> = {
        murdered: "was murdered", slain: "was slain", executed: "was executed", battle: "fell in battle",
        childhood_illness: "died of a childhood illness", illness: "died of illness", accident: "died in an accident",
        old_age: "died of old age", childbirth: "died in childbirth", famine: "died in the famine", plague: "died of the plague",
      };
      return `${who} ${how[String(e.data?.cause)] ?? "died"} at ${place}, aged ${e.data?.age}${killer !== null ? `, by the hand of ${n.name(killer)}` : ""}.`;
    }
    case "marriage":
      return `${N("husband")} married ${N("wife")} at ${place}.`;
    case "famine":
      return `Famine struck ${place}.`;
    case "plague":
      return `Plague broke out at ${place} and spread to ${e.participants.length} settlements.`;
    case "fade":
      return `${N("subject")} leaves the record (${String(e.data?.reason).replace("_", " ")}).`;
    case "cadet":
      return `${N("founder")} founded a cadet branch, the House of ${n.houseName(e.participants.find((p) => p.role === "house")!.id)}.`;
    case "migration": {
      const from = e.participants.find((p) => p.role === "from")!.id;
      return `${N("leader")} led his household from ${n.place(from)} to ${place}, fleeing famine.`;
    }
    case "succession":
      return `${N("heir")} became head of the House of ${n.houseName(e.participants[0].id)}.`;
    default:
      return `${e.type} at ${place}.`;
  }
}

export function buildAtlas(h: History, outDir: string, webDir: string): { files: number; bytes: number } {
  const n = new Narrator(h);
  n.links = true;
  const year = (t: number) => h.meta.config.startYear + Math.floor(t / TICKS_PER_YEAR);
  if (existsSync(outDir)) rmSync(outDir, { recursive: true });
  mkdirSync(join(outDir, "data", "fig"), { recursive: true });
  mkdirSync(join(outDir, "data", "ev"), { recursive: true });
  mkdirSync(join(outDir, "data", "place"), { recursive: true });
  cpSync(webDir, outDir, { recursive: true });
  const buildId = `${h.meta.config.seed}-${Date.now().toString(36)}`;
  for (const f of ["index.html", "app.js"]) {
    const p = join(outDir, f);
    writeFileSync(p, readFileSync(p, "utf8").split("__BUILD__").join(buildId));
  }
  let files = 0;
  let bytes = 0;
  const write = (rel: string, data: unknown) => {
    const text = JSON.stringify(data);
    writeFileSync(join(outDir, "data", rel), text);
    files++;
    bytes += text.length;
  };

  // ---- consequences & per-figure/per-place indexes ----
  const consequences: Id[][] = h.events.map(() => []);
  for (const e of h.events) for (const c of e.causes) consequences[c].push(e.id);
  const byFigure: Id[][] = h.figures.map(() => []);
  const byPlace: Id[][] = h.settlements.map(() => []);
  for (const e of h.events) {
    for (const p of e.participants) if (p.kind === "figure") byFigure[p.id].push(e.id);
    if (e.place !== null && NOTABLE.has(e.type)) byPlace[e.place].push(e.id);
  }
  const stories = sift(h).slice(0, 300);
  const inStory = new Set<Id>();
  for (const s of stories) for (const p of s.protagonists) inStory.add(p);

  // ---- world.json ----
  const t = h.terrain;
  const lordshipHolders = (tid: Id) => h.titles[tid].holders.map((x) => [x.figureId, year(x.fromTick), x.how]);
  const evChunkFirstYear: number[] = [];
  for (let i = 0; i < h.events.length; i += EV_CHUNK) evChunkFirstYear.push(year(h.events[i].tick));
  const density: number[] = new Array(Math.ceil(h.meta.endTick / (10 * TICKS_PER_YEAR)) + 1).fill(0);
  for (const e of h.events) if (NOTABLE.has(e.type)) density[Math.floor(e.tick / (10 * TICKS_PER_YEAR))]++;
  write("world.json", {
    meta: {
      seed: h.meta.config.seed,
      startYear: h.meta.config.startYear,
      endYear: year(h.meta.endTick),
      generator: `${h.meta.generator} ${h.meta.generatorVersion}`,
      counts: { figures: h.figures.length, events: h.events.length, houses: h.houses.length, legends: h.legends.length, sites: h.sites.length },
      figChunk: FIG_CHUNK,
      evChunk: EV_CHUNK,
      evChunkFirstYear,
    },
    terrain: {
      w: t.width,
      h: t.height,
      cell: t.cellSize,
      biome: b64(t.biome),
      elev: b64(t.elevation.map((e) => Math.min(255, Math.trunc((e * 255) / 1000)))),
      river: b64(t.river),
    },
    cultures: h.cultures,
    settlements: h.settlements.map((s) => ({ id: s.id, name: s.name, x: s.x, y: s.y, cap: s.capacity, pop: s.populationByDecade, res: s.resources, trade: s.trade, prosperity: s.prosperityByDecade, cult: s.cultureByDecade })),
    routes: h.routes.map((r) => [r.a, r.b, r.sea ? 1 : 0]),
    realms: h.titles.filter((x) => x.kind === "realm").map((x) => ({ id: x.id, name: x.name, seat: x.seat, holders: lordshipHolders(x.id), law: x.law, founded: year(x.foundedTick) })),
    lordships: h.titles.filter((x) => x.kind === "lordship").map((x) => ({ id: x.id, name: x.name, seat: x.seat, holders: lordshipHolders(x.id), lieges: x.lieges.map((l) => [l.realmId, year(l.fromTick)]) })),
    houses: h.houses.map((x) => {
      const ext = h.events.find((e) => e.type === "extinction" && e.participants[0].id === x.id);
      return { id: x.id, name: x.name, origin: x.origin, occ: x.occupation, founder: x.founderId, parent: x.parentHouseId, founded: year(x.foundedTick), heads: x.heads.map((hd) => [hd.figureId, year(hd.fromTick)]), ext: ext ? year(ext.tick) : null, ...(x.heads.length ? { wealth: x.wealthByDecade } : {}) };
    }),
    sites: h.sites.map((s) => ({ id: s.id, kind: s.kind, name: s.name, s: s.settlementId, founded: year(s.foundedTick), founder: s.founderId, house: s.houseId, ruined: s.ruinedTick === null ? null : year(s.ruinedTick), burials: s.burials.map((b) => [b.figureId, year(b.tick)]) })),
    villages: (h.villages ?? []).map((v) => {
      const evs = h.events.filter((e) => e.type === "village" && Number(e.data?.villageId) === v.id);
      // Inhabited periods: [from, to|null].
      const periods: [number, number | null, string | null][] = [];
      for (const e of evs) {
        if (e.data?.action === "founded" || e.data?.action === "resettled") periods.push([year(e.tick), null, null]);
        if (e.data?.action === "abandoned" && periods.length) {
          periods[periods.length - 1][1] = year(e.tick);
          periods[periods.length - 1][2] = String(e.data?.cause);
        }
      }
      return {
        id: v.id,
        name: v.name,
        t: v.parentId,
        x: v.x,
        y: v.y,
        q: v.quality,
        founder: v.founderId,
        named: v.namedFor !== null,
        periods,
        cause: v.abandonedCause,
        pop: v.populationByDecade,
        ev: evs.map((e) => e.id),
      };
    }),
    density,
  });

  // ---- index.json: [given, houseId, birthYear, endYear|null, sex 0/1, flags] per figure id ----
  const lords = new Set(h.titles.flatMap((x) => x.holders.map((y) => y.figureId)));
  const legendSubjects = new Set(h.legends.filter((l) => l.subjectKind === "figure").map((l) => l.subjectId));
  write(
    "index.json",
    h.figures.map((f) => {
      const end = f.deathTick ?? f.fadeTick;
      const flags = (lords.has(f.id) ? 1 : 0) | (inStory.has(f.id) ? 2 : 0) | (legendSubjects.has(f.id) ? 4 : 0) | (f.fadeTick !== null ? 8 : 0);
      return [f.givenName, f.houseId, year(f.birthTick), end === null ? null : year(end), f.sex === "F" ? 1 : 0, flags, f.epithet];
    }),
  );

  // ---- stories.json ----
  write(
    "stories.json",
    stories.map((s) => {
      let body = tellStory(n, s).split("\n").slice(3);
      let hook: string | undefined;
      let source: string | undefined;
      if (/^\*.*\*$/.test(body[0] ?? "")) {
        hook = body[0].slice(1, -1);
        body = body.slice(1);
      }
      const last = body[body.length - 1] ?? "";
      if (last.startsWith("*From the annals")) {
        source = last.slice(1, -1);
        body = body.slice(0, -1);
      }
      const text = body.join("\n").trim();
      const places = [...new Set(s.eventIds.map((id) => h.events[id].place).filter((p): p is number => p !== null))];
      return { id: s.id, arch: s.archetype, title: s.title, score: Math.round(s.score), from: year(s.fromTick), to: year(s.toTick), hook, source, text: secretize(text), events: s.eventIds, people: s.protagonists, places };
    }),
  );

  // ---- legends.json ----
  write(
    "legends.json",
    h.legends.map((l) => {
      const record = l.originEventIds.filter((id) => h.events[id]).map((id) => `${year(h.events[id].tick)}: ${eventText(n, h.events[id])}`);
      if (l.scapegoatId !== null) record.push(`The plague was a plague. ${n.name(l.scapegoatId)} was blamed for it.`);
      const subject = l.subjectKind === "figure" ? n.name(l.subjectId) : l.subjectKind === "artifact" ? n.artifactName(l.subjectId) : String(h.events[l.subjectId].data?.name ?? `the plague of ${year(h.events[l.subjectId].tick)}`);
      return { id: l.id, kind: l.kind, subjectKind: l.subjectKind, subjectId: l.subjectId, subject, place: l.place, versions: l.versions.map((v) => [year(v.tick), v.text, v.truth]), record };
    }),
  );

  // ---- artifacts ----
  const ownedBy: Id[][] = [];
  for (const a of h.artifacts) for (const o of a.owners) if (o.figureId !== null) (ownedBy[o.figureId] ??= []).includes(a.id) || ownedBy[o.figureId].push(a.id);
  write(
    "artifacts.json",
    h.artifacts.map((a) => ({
      id: a.id,
      kind: a.kind,
      name: a.name,
      material: a.material,
      desc: secretize(a.description),
      maker: a.makerId,
      makerName: a.makerName,
      made: year(a.madeTick),
      at: a.madeAt,
      value: a.value,
      owners: a.owners.map((o) => [year(o.tick), o.figureId, o.siteId, o.how, o.eventId]),
      fate: a.fate,
      score: artifactScore(h, a),
      cursed: h.legends.find((l) => l.kind === "cursed" && l.subjectId === a.id)?.id ?? null,
    })),
  );

  // ---- the history book ----
  write("history.json", worldHistory(n, stories.map((s) => ({ id: s.id, title: s.title, from: year(s.fromTick), score: s.score, archetype: s.archetype }))));

  // ---- world statistics ----
  write("stats.json", worldStats(h, n));

  // ---- open cases ----
  write("cases.json", buildCases(h, n, eventText));

  // ---- figure chunks ----
  const lifeEnd = (f: History["figures"][number]) => {
    const t = f.deathTick ?? f.fadeTick;
    return t === null ? null : year(t);
  };
  for (let k = 0; k * FIG_CHUNK < h.figures.length; k++) {
    const chunk = h.figures.slice(k * FIG_CHUNK, (k + 1) * FIG_CHUNK).map((f) => {
      const bio = secretize(biography(n, f.id).split("\n").slice(2).join("\n").trim());
      return {
        id: f.id,
        style: n.styleOf(f.id).replace(/\{\{.\:\d+\|([^}]*)\}\}/g, "$1"),
        origin: f.origin,
        office: f.office,
        culture: f.culture,
        cause: f.deathCause,
        fade: f.fadeReason,
        father: f.fatherId,
        mother: f.motherId,
        spouses: f.spouseIds,
        children: f.childIds,
        bioFather: f.biologicalFatherId,
        burial: f.burialSiteId,
        traits: TRAIT_NAMES.map((tn) => f.traits[tn]),
        place: f.birthSettlementId,
        events: byFigure[f.id],
        owned: ownedBy[f.id] ?? [],
        bio,
        goals: goalLines(n, f.id).map((g) => [g.from, g.to, g.secret ? `[[${g.text}]]` : g.text]),
        knows: knowledgeLines(n, f.id).map((g) => [g.from, lifeEnd(f), g.secret ? `[[${g.text}]]` : g.text]),
      };
    });
    write(`fig/${k}.json`, chunk);
  }

  // ---- event chunks ----
  for (let k = 0; k * EV_CHUNK < h.events.length; k++) {
    const chunk = h.events.slice(k * EV_CHUNK, (k + 1) * EV_CHUNK).map((e) => ({
      id: e.id,
      y: year(e.tick),
      m: ((e.tick % 12) + 12) % 12,
      type: e.type,
      place: e.place,
      text: eventText(n, e),
      causes: e.causes,
      cons: consequences[e.id],
      people: e.participants.filter((p) => p.kind === "figure").map((p) => p.id),
    }));
    write(`ev/${k}.json`, chunk);
  }

  // ---- eras: a summary of each quarter-century ----
  const WEIGHT: Record<string, number> = {
    deposition: 10, independence: 10, rebellion: 8, usurpation: 8, war: 7, conquest: 6, murder: 6, plague: 6, alliance: 5,
    execution: 4, feud: 4, reconciliation: 4, elopement: 4, legend: 4, regency: 3, extinction: 3, submission: 4, betrayal: 3, battle: 2,
  };
  const ERA = 25;
  const eras: unknown[] = [];
  const startY = h.meta.config.startYear;
  const endY = year(h.meta.endTick);
  for (let from = startY; from < endY; from += ERA) {
    const to = Math.min(endY, from + ERA - 1);
    const inEra = h.events.filter((e) => year(e.tick) >= from && year(e.tick) <= to);
    const scored = inEra
      .map((e) => {
        let w = WEIGHT[e.type] ?? 0;
        if (e.type === "death" && h.titles.some((t) => t.kind === "realm" && t.holders.some((x) => x.figureId === e.participants[0].id))) w = 6;
        if (e.type === "foundation" && ["abbey", "convent"].includes(String(e.data?.kind))) w = 3;
        if (e.type === "murder" && e.data?.secret) w += 1;
        return [w, e.id] as [number, number];
      })
      .filter(([w]) => w > 0)
      .sort((a, b) => b[0] - a[0] || a[1] - b[1])
      .slice(0, 24)
      .map(([, id]) => id)
      .sort((a, b) => a - b);
    const rulers: [Id, Id, number][] = [];
    for (const t of h.titles) {
      if (t.kind !== "realm") continue;
      t.holders.forEach((hd, i) => {
        const start = year(hd.fromTick);
        const next = t.holders[i + 1];
        const f = h.figures[hd.figureId];
        const gone = f.deathTick ?? f.fadeTick;
        const stop = Math.min(next ? year(next.fromTick) : endY, gone !== null ? year(gone) : endY);
        if (start <= to && stop >= from) rulers.push([t.id, hd.figureId, start]);
      });
    }
    const count = (type: string) => inEra.filter((e) => e.type === type).length;
    eras.push({ from, to, events: scored, rulers, counts: { births: count("birth"), deaths: count("death"), battles: count("battle"), murders: count("murder"), marriages: count("marriage"), legends: count("legend") } });
  }
  write("eras.json", eras);

  // ---- place files ----
  h.settlements.forEach((s) => write(`place/${s.id}.json`, { events: byPlace[s.id] }));

  return { files, bytes };
}
