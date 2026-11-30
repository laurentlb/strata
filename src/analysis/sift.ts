// Story sifting: find narrative arcs in the event graph and score them.
// (The idea and term come from James Ryan's work on curating simulated storyworlds.)

import { History, Id, TICKS_PER_YEAR, WorldEvent } from "../core/types";

export type Archetype =
  | "blood_feud"
  | "tragic_misunderstanding"
  | "hidden_crime"
  | "usurpation"
  | "war"
  | "rise_and_fall"
  | "hidden_parentage"
  | "betrayal"
  | "chain";

export interface Story {
  id: number;
  archetype: Archetype;
  title: string;
  score: number;
  fromTick: number;
  toTick: number;
  eventIds: Id[]; // chronological
  protagonists: Id[]; // figure ids
}

const VIOLENT = new Set(["murdered", "slain", "executed", "battle"]);

export function sift(h: History): Story[] {
  const stories: Omit<Story, "id">[] = [];
  const consequences: Id[][] = h.events.map(() => []);
  for (const e of h.events) for (const c of e.causes) consequences[c].push(e.id);
  const name = (id: Id) => `${h.figures[id].givenName} ${h.houses[h.figures[id].houseId].name}`;
  const year = (t: number) => h.meta.config.startYear + Math.floor(t / TICKS_PER_YEAR);
  const fig = (e: WorldEvent, role: string) => e.participants.find((p) => p.role === role && p.kind === "figure")?.id ?? null;
  const descendants = (root: Id, filter: (e: WorldEvent) => boolean, maxDepth = 30): Id[] => {
    const out = new Set<Id>();
    const stack: [Id, number][] = [[root, 0]];
    while (stack.length) {
      const [id, d] = stack.pop()!;
      if (out.has(id) || d > maxDepth) continue;
      out.add(id);
      for (const c of consequences[id]) if (filter(h.events[c])) stack.push([c, d + 1]);
    }
    return [...out].sort((a, b) => a - b);
  };
  const people = (ids: Id[]) => {
    const s = new Set<Id>();
    for (const id of ids) for (const p of h.events[id].participants) if (p.kind === "figure") s.add(p.id);
    return [...s];
  };

  // Blood feuds: everything violent between the two houses (one story per pair of houses).
  const feudPairs = new Set<string>();
  for (const e of h.events.filter((x) => x.type === "feud")) {
    const [ha, hb] = e.participants.map((p) => p.id);
    const pairKey = ha < hb ? `${ha}:${hb}` : `${hb}:${ha}`;
    if (feudPairs.has(pairKey)) continue;
    feudPairs.add(pairKey);
    const between = (x: WorldEvent) => {
      const ids = x.participants.filter((p) => p.kind === "figure").map((p) => h.figures[p.id].houseId);
      return ids.includes(ha) && ids.includes(hb);
    };
    const evs = h.events.filter(
      (x) =>
        (["vengeance", "duel", "murder", "rivalry", "accusation"].includes(x.type) && between(x)) ||
        (x.type === "reconciliation" && x.participants.some((p) => p.kind === "house" && p.id === ha) && x.participants.some((p) => p.kind === "house" && p.id === hb)) ||
        x.id === e.id,
    );
    const deaths = h.events.filter((x) => x.type === "death" && VIOLENT.has(String(x.data?.cause)) && x.data?.killer !== undefined && between({ ...x, participants: [...x.participants, { kind: "figure", id: Number(x.data!.killer), role: "k" }] }));
    const ids = [...new Set([...evs.map((x) => x.id), ...deaths.map((x) => x.id)])].sort((a, b) => a - b);
    if (deaths.length < 2) continue;
    const from = h.events[ids[0]].tick;
    const to = h.events[ids[ids.length - 1]].tick;
    const span = (to - from) / TICKS_PER_YEAR;
    const ended = evs.some((x) => x.type === "reconciliation");
    stories.push({
      archetype: "blood_feud",
      title: `The feud of the ${h.houses[ha].name} and the ${h.houses[hb].name} (${year(from)}–${year(to)})${ended ? ", ended by marriage" : ""}`,
      score: deaths.length * 12 + Math.min(80, span) + (ended ? 15 : 0),
      fromTick: from,
      toTick: to,
      eventIds: ids,
      protagonists: people(ids).slice(0, 12),
    });
  }

  // Tragic misunderstandings: a false accusation leads to the death of an innocent.
  for (const e of h.events.filter((x) => x.type === "accusation" && !x.data?.true)) {
    const accused = fig(e, "accused")!;
    const chain = descendants(e.id, (x) => ["vengeance", "death", "feud", "duel"].includes(x.type), 6);
    const innocentDied = chain.some((id) => {
      const x = h.events[id];
      return x.type === "death" && x.participants[0].id === accused;
    });
    const murder = h.events[e.causes[0]];
    const ids = [...new Set([...murder.causes, murder.id, ...h.events.filter((x) => x.type === "death" && x.causes.includes(murder.id)).map((x) => x.id), ...chain])].sort((a, b) => a - b);
    stories.push({
      archetype: "tragic_misunderstanding",
      title: `The wrongful accusation of ${name(accused)} (${year(e.tick)})`,
      score: 40 + (innocentDied ? 50 : 0) + chain.length * 3,
      fromTick: h.events[ids[0]].tick,
      toTick: h.events[ids[ids.length - 1]].tick,
      eventIds: ids,
      protagonists: people(ids),
    });
  }

  // Hidden crimes: secret murders whose true author was never named.
  const trulyAccused = new Set(h.events.filter((x) => x.type === "accusation" && x.data?.true).map((x) => x.causes[0]));
  for (const e of h.events.filter((x) => x.type === "murder" && x.data?.secret && !trulyAccused.has(x.id))) {
    const victim = fig(e, "victim")!;
    const ids = [...new Set([...e.causes, e.id, ...descendants(e.id, (x) => ["death", "title", "succession", "usurpation", "accusation"].includes(x.type), 2)])].sort((a, b) => a - b);
    const gainedTitle = ids.some((id) => h.events[id].type === "title" && fig(h.events[id], "holder") === fig(e, "murderer"));
    stories.push({
      archetype: "hidden_crime",
      title: `The death of ${name(victim)} (${year(e.tick)}), never avenged`,
      score: 35 + (gainedTitle ? 30 : 0) + (String(e.data?.motive).includes("Kingdom") ? 25 : 0),
      fromTick: h.events[ids[0]].tick,
      toTick: h.events[ids[ids.length - 1]].tick,
      eventIds: ids,
      protagonists: people(ids),
    });
  }

  // Usurpations and what came of them.
  for (const e of h.events.filter((x) => x.type === "usurpation")) {
    const chain = descendants(e.id, (x) => ["vengeance", "death", "feud", "title", "duel", "murder", "plot"].includes(x.type), 5);
    const ids = [...new Set([e.causes[0], ...chain])].sort((a, b) => a - b);
    const avenged = chain.some((id) => h.events[id].type === "vengeance" && h.events[id].data?.outcome === "killed");
    stories.push({
      archetype: "usurpation",
      title: `${name(fig(e, "usurper")!)} seizes the ${String(e.data?.title).replace("Lordship", "lordship").replace("Kingdom", "crown")} (${year(e.tick)})`,
      score: 30 + chain.length * 4 + (avenged ? 30 : 0) + (String(e.data?.title).includes("Kingdom") ? 30 : 0),
      fromTick: h.events[ids[0]].tick,
      toTick: h.events[ids[ids.length - 1]].tick,
      eventIds: ids,
      protagonists: people(ids),
    });
  }

  // Wars.
  for (const e of h.events.filter((x) => x.type === "war")) {
    const chain = descendants(e.id, (x) => ["battle", "conquest", "peace", "death"].includes(x.type), 4);
    const battles = chain.filter((id) => h.events[id].type === "battle").length;
    const conquests = chain.filter((id) => h.events[id].type === "conquest").length;
    const deadIds = chain.filter((id) => h.events[id].type === "death").map((id) => h.events[id].participants[0].id);
    // Fallen lords and kings matter more than the count of dead.
    const greatDead = deadIds.filter((id) => h.titles.some((t) => t.holders.some((hd) => hd.figureId === id))).length;
    if (battles === 0) continue;
    const end = chain.map((id) => h.events[id].tick).reduce((a, b) => Math.max(a, b), e.tick);
    stories.push({
      archetype: "war",
      title: `The war of ${String(e.data?.attacker).replace("Kingdom of ", "")} against ${String(e.data?.defender).replace("Kingdom of ", "")} (${year(e.tick)}–${year(end)})`,
      score: Math.min(battles, 5) * 4 + conquests * 15 + greatDead * 8 + Math.min(deadIds.length, 20),
      fromTick: e.tick,
      toTick: end,
      eventIds: chain,
      protagonists: people([e.id, ...chain.filter((id) => h.events[id].type === "conquest")]),
    });
  }

  // Rise and fall: a family that rose from nothing, won a title, and died out.
  for (const house of h.houses) {
    if (house.origin !== "upstart" && house.origin !== "commoner") continue;
    const members = new Set(h.figures.filter((f) => f.houseId === house.id).map((f) => f.id));
    const titleEvents = h.events.filter((x) => (x.type === "title" || x.type === "usurpation") && members.has(fig(x, "holder") ?? fig(x, "usurper") ?? -1));
    if (titleEvents.length === 0) continue;
    const ext = h.events.find((x) => x.type === "extinction" && x.participants[0].id === house.id);
    const rise = h.events.find((x) => x.type === "rise" && x.participants[0].id === house.id);
    const ids = [rise?.id, ...titleEvents.map((x) => x.id), ext?.id].filter((x): x is number => x !== undefined).sort((a, b) => a - b);
    stories.push({
      archetype: "rise_and_fall",
      title: `The ${ext ? "rise and fall" : "rise"} of the House of ${house.name}`,
      score: 20 + new Set(titleEvents.map((x) => String(x.data?.title))).size * 12 + (ext ? 20 : 0),
      fromTick: house.foundedTick,
      toTick: h.events[ids[ids.length - 1]].tick,
      eventIds: ids,
      protagonists: [house.founderId, ...titleEvents.map((x) => fig(x, "holder") ?? fig(x, "usurper")!)],
    });
  }

  // Hidden parentage: a child of an affair, passed off as the husband's; worth most if the child inherits.
  for (const f of h.figures) {
    if (f.biologicalFatherId === null) continue;
    const birth = h.events.find((x) => x.type === "birth" && x.participants[0].id === f.id)!;
    const titles = h.events.filter((x) => (x.type === "title" || x.type === "usurpation") && (fig(x, "holder") === f.id || fig(x, "usurper") === f.id));
    const headed = h.events.filter((x) => x.type === "succession" && fig(x, "heir") === f.id);
    if (titles.length === 0 && headed.length === 0) continue;
    const ids = [...new Set([...birth.causes, birth.id, ...headed.map((x) => x.id), ...titles.map((x) => x.id)])].sort((a, b) => a - b);
    stories.push({
      archetype: "hidden_parentage",
      title: `The secret blood of ${name(f.id)}`,
      score: 30 + titles.length * 25 + headed.length * 15,
      fromTick: h.events[ids[0]].tick,
      toTick: h.events[ids[ids.length - 1]].tick,
      eventIds: ids,
      protagonists: [f.id, f.biologicalFatherId, f.fatherId].filter((x): x is number => x !== null),
    });
  }

  // Betrayal by a friend, and what followed.
  for (const e of h.events.filter((x) => x.type === "betrayal" && x.data?.friend)) {
    const chain = descendants(e.id, (x) => ["vengeance", "death", "duel", "feud", "murder"].includes(x.type), 6);
    const friendship = h.events.find((x) => x.type === "friendship" && x.participants.some((p) => p.id === fig(e, "betrayed")) && x.participants.some((p) => p.id === fig(e, "lover")));
    const ids = [...new Set([...(friendship ? [friendship.id] : []), ...e.causes, ...chain])].sort((a, b) => a - b);
    const bloody = chain.some((id) => h.events[id].type === "death");
    stories.push({
      archetype: "betrayal",
      title: `The betrayal of ${name(fig(e, "betrayed")!)} by his friend ${name(fig(e, "lover")!)} (${year(e.tick)})`,
      score: 35 + (bloody ? 35 : 0) + chain.length * 3,
      fromTick: h.events[ids[0]].tick,
      toTick: h.events[ids[ids.length - 1]].tick,
      eventIds: ids,
      protagonists: people(ids),
    });
  }

  stories.sort((a, b) => b.score - a.score || a.fromTick - b.fromTick);
  return stories.map((s, i) => ({ ...s, id: i }));
}
