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
  | "forbidden_love"
  | "lost_love"
  | "rebellion"
  | "scheming_mother"
  | "queen"
  | "fortune"
  | "ruin"
  | "conspiracy"
  | "confession"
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
      score: 30 + Math.min(3, new Set(titles.map((x) => x.tick)).size) * 25 + Math.min(1, headed.length) * 15 + (titles.some((x) => String(x.data?.title).startsWith("Kingdom")) ? 30 : 0),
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

  // Forbidden love: lovers of feuding houses or unequal rank — eloped, or parted.
  for (const e of h.events.filter((x) => x.type === "love" && x.data?.forbidden)) {
    const chain = descendants(e.id, (x) => ["elopement", "marriage", "heartbreak", "vengeance", "death", "feud", "reconciliation", "affair", "betrayal"].includes(x.type), 5);
    const eloped = chain.some((id) => h.events[id].type === "elopement");
    const parted = chain.some((id) => h.events[id].type === "heartbreak");
    if (!eloped && !parted) continue;
    const bloody = chain.some((id) => h.events[id].type === "vengeance");
    const ids = [...new Set([...e.causes, ...chain])].sort((a, b) => a - b);
    const [a, b] = [fig(e, "lover")!, fig(e, "beloved")!];
    stories.push({
      archetype: "forbidden_love",
      title: `${name(a)} and ${name(b)}: a forbidden love (${year(e.tick)})`,
      score: 35 + (eloped ? 20 : 0) + (parted ? 15 : 0) + (bloody ? 30 : 0) + (e.data?.forbidden === "feud" ? 20 : 0) + chain.length * 2,
      fromTick: h.events[ids[0]].tick,
      toTick: h.events[ids[ids.length - 1]].tick,
      eventIds: ids,
      protagonists: people(ids).slice(0, 10),
    });
  }

  // Lost love: parted lovers who find each other again in secret, years later.
  for (const e of h.events.filter((x) => x.type === "affair" && x.data?.rekindled)) {
    const hb = h.events[e.causes[0]];
    if (!hb || hb.type !== "heartbreak") continue;
    const loveEv = hb.causes.map((c) => h.events[c]).find((x) => x.type === "love");
    const after = descendants(e.id, (x) => ["betrayal", "birth", "vengeance", "death", "duel"].includes(x.type), 4);
    const ids = [...new Set([...(loveEv ? [loveEv.id] : []), ...hb.causes, hb.id, e.id, ...after])].sort((a, b) => a - b);
    const child = after.some((id) => h.events[id].type === "birth");
    stories.push({
      archetype: "lost_love",
      title: `The old love of ${name(fig(e, "wife")!)} and ${name(fig(e, "lover")!)}`,
      score: 40 + (child ? 25 : 0) + after.length * 4,
      fromTick: h.events[ids[0]].tick,
      toTick: h.events[ids[ids.length - 1]].tick,
      eventIds: ids,
      protagonists: people(ids).slice(0, 8),
    });
  }

  // Rebellions and their outcome.
  for (const e of h.events.filter((x) => x.type === "rebellion")) {
    const chain = descendants(e.id, (x) => ["battle", "deposition", "independence", "submission", "death", "title", "execution"].includes(x.type), 3);
    const outcome = chain.map((id) => h.events[id]).find((x) => ["deposition", "independence", "submission"].includes(x.type));
    const ids = [...new Set([...e.causes, e.id, ...chain])].sort((a, b) => a - b);
    const leader = fig(e, "leader")!;
    const verb = outcome?.type === "deposition" ? "overthrows" : outcome?.type === "independence" ? "breaks away from" : "rises against";
    stories.push({
      archetype: "rebellion",
      title: `${name(leader)} ${verb} ${name(fig(e, "king")!)} (${year(e.tick)})`,
      score: 40 + (outcome?.type === "deposition" ? 50 : outcome?.type === "independence" ? 45 : 10) + (e.causes.length ? 10 : 0) + chain.filter((id) => h.events[id].type === "battle").length * 4,
      fromTick: h.events[ids[0]].tick,
      toTick: h.events[ids[ids.length - 1]].tick,
      eventIds: ids,
      protagonists: people(ids).slice(0, 10),
    });
  }

  // The scheming mother: a woman murders the heir who stands before her own son.
  for (const e of h.events.filter((x) => x.type === "murder" && String(x.data?.motive).startsWith("her son's claim"))) {
    const chain = descendants(e.id, (x) => ["death", "title", "succession", "accusation", "vengeance", "usurpation"].includes(x.type), 3);
    const ids = [...new Set([e.id, ...chain])].sort((a, b) => a - b);
    const mother = fig(e, "murderer")!;
    const sonInherited = chain.some((id) => {
      const x = h.events[id];
      return x.type === "title" && h.figures[fig(x, "holder") ?? 0]?.motherId === mother;
    });
    stories.push({
      archetype: "scheming_mother",
      title: `${name(mother)} and the death of ${name(fig(e, "victim")!)} (${year(e.tick)})`,
      score: 50 + (sonInherited ? 30 : 0) + (e.data?.secret ? 15 : 0),
      fromTick: e.tick,
      toTick: h.events[ids[ids.length - 1]].tick,
      eventIds: ids,
      protagonists: people(ids).slice(0, 8),
    });
  }

  // Queens and ladies who held power: heiresses and regents who faced usurpers or rebels.
  for (const e of h.events.filter((x) => (x.type === "title" && x.data?.how === "daughter" && String(x.data?.title).startsWith("Kingdom")) || x.type === "regency")) {
    const woman = fig(e, e.type === "regency" ? "regent" : "holder")!;
    const later = h.events.filter((x) => x.tick >= e.tick && x.tick <= e.tick + 30 * TICKS_PER_YEAR && x.participants.some((p) => p.id === woman) && ["rebellion", "war", "usurpation", "alliance", "marriage", "deposition", "submission", "execution", "vengeance"].includes(x.type)).map((x) => x.id);
    if (later.length === 0 && e.type === "regency") continue;
    const ids = [...new Set([e.id, ...later])].sort((a, b) => a - b);
    stories.push({
      archetype: "queen",
      title: e.type === "regency" ? `The regency of ${name(woman)} (${year(e.tick)})` : `${name(woman)}, queen in her own right (${year(e.tick)})`,
      score: (e.type === "regency" ? 25 : 45) + later.length * 6,
      fromTick: e.tick,
      toTick: h.events[ids[ids.length - 1]].tick,
      eventIds: ids,
      protagonists: [woman, ...people(ids).filter((p) => p !== woman).slice(0, 6)],
    });
  }

  // Fortune: a merchant house buys (or seizes) its way into the landed nobility.
  for (const e of h.events.filter((x) => x.type === "sale")) {
    const before: Id[] = [];
    const walk = (id: Id, depth: number) => {
      if (depth > 3) return;
      for (const c of h.events[id].causes) {
        before.push(c);
        walk(c, depth + 1);
      }
    };
    walk(e.id, 0);
    const after = descendants(e.id, (x) => ["ennoblement", "vengeance", "rivalry", "feud"].includes(x.type), 3);
    const ids = [...new Set([...before, ...after])].sort((a, b) => a - b);
    const buyer = fig(e, "buyer")!;
    stories.push({
      archetype: "fortune",
      title: `${name(buyer)} ${e.data?.how === "seized for debt" ? "seizes" : "buys"} the ${String(e.data?.title).replace("Lordship", "lordship")} (${year(e.tick)})`,
      score: 40 + (after.some((id) => h.events[id].type === "ennoblement") ? 15 : 0) + (e.data?.how === "seized for debt" ? 15 : 0) + after.length * 4,
      fromTick: h.events[ids[0]].tick,
      toTick: h.events[ids[ids.length - 1]].tick,
      eventIds: ids,
      protagonists: people(ids).slice(0, 8),
    });
  }
  // Ruin: a house brought down by debt.
  for (const e of h.events.filter((x) => x.type === "ruin" && x.data?.siteId === undefined)) {
    const houseId = e.participants[0].id;
    const related = h.events.filter((x) => (x.type === "loan" || x.type === "default" || x.type === "sale") && x.participants.some((p) => p.kind === "house" && p.id === houseId) && x.tick <= e.tick).map((x) => x.id);
    if (related.length < 2) continue;
    // Only the last steps of the fall make the story (a century of loans is not a tale).
    const ids = [...new Set([...related.slice(-4), e.id])].sort((a, b) => a - b);
    stories.push({
      archetype: "ruin",
      title: `The ruin of the House of ${h.houses[houseId].name} (${year(e.tick)})`,
      score: 30 + Math.min(4, related.length) * 5,
      fromTick: h.events[ids[0]].tick,
      toTick: e.tick,
      eventIds: ids,
      protagonists: people(ids).slice(0, 6),
    });
  }

  // Conspiracies: from the first secret meeting to the coup or the informer.
  for (const e of h.events.filter((x) => x.type === "conspiracy" && x.data?.stage === "formed")) {
    const chain = descendants(e.id, (x) => ["coup", "conspiracy", "death", "execution", "title", "usurpation", "vengeance"].includes(x.type), 4);
    if (chain.length < 2) continue;
    const ids = [...new Set([...e.causes, ...chain])].sort((a, b) => a - b);
    const coup = chain.map((id) => h.events[id]).find((x) => x.type === "coup");
    const exposed = chain.some((id) => h.events[id].type === "conspiracy" && h.events[id].data?.stage === "exposed");
    stories.push({
      archetype: "conspiracy",
      title: (() => {
        const [l, t] = [fig(e, "leader")!, fig(e, "target")!];
        const same = name(l) === name(t);
        const nm = (id: Id) => name(id) + (same && h.figures[id].epithet ? ` ${h.figures[id].epithet}` : "");
        return same && nm(l) === nm(t) ? `The conspiracy against ${name(t)} (${year(e.tick)})` : `The conspiracy of ${nm(l)} against ${nm(t)} (${year(e.tick)})`;
      })(),
      score: 45 + (coup?.data?.outcome === "killed" ? 40 : 0) + (exposed ? 25 : 0) + chain.length * 2,
      fromTick: h.events[ids[0]].tick,
      toTick: h.events[ids[ids.length - 1]].tick,
      eventIds: ids,
      protagonists: people(ids).slice(0, 10),
    });
  }
  // Confessions and revelations: an old secret and what it set loose.
  for (const e of h.events.filter((x) => x.type === "confession" || x.type === "revelation")) {
    const origin = h.events[e.causes[0]];
    if (!origin) continue;
    const after = descendants(e.id, (x) => ["vengeance", "challenge", "death", "feud", "duel", "usurpation"].includes(x.type), 4);
    const ids = [...new Set([...origin.causes, origin.id, e.id, ...after])].sort((a, b) => a - b);
    const span = (e.tick - origin.tick) / TICKS_PER_YEAR;
    stories.push({
      archetype: "confession",
      title: e.type === "confession" ? `The deathbed confession of ${name(fig(e, "penitent")!)} (${year(e.tick)})` : `What ${name(fig(e, "revealer")!)} revealed (${year(e.tick)})`,
      score: 35 + Math.min(30, span) + after.length * 5 + (String(e.data?.kind) === "murder" ? 15 : 0),
      fromTick: origin.tick,
      toTick: h.events[ids[ids.length - 1]].tick,
      eventIds: ids,
      protagonists: people(ids).slice(0, 8),
    });
  }

  stories.sort((a, b) => b.score - a.score || a.fromTick - b.fromTick);
  return stories.map((s, i) => ({ ...s, id: i, protagonists: [...new Set(s.protagonists)] }));
}
