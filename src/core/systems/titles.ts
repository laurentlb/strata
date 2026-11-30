// Lordships (one per settlement) grouped into realms. Succession: agnatic
// primogeniture within the holder's house, then the female line, then a grant
// by the liege (or an election among the realm's lords). Usurpation when the
// heir is weak and a kinsman or neighbor is ambitious and bold.

import { Id, SuccessionLaw, TICKS_PER_YEAR, Tick, Title, TitleHow } from "../types";
import { World } from "../world";
import { regaliaFollow } from "./artifacts";
import { createHousehold, relation, successor } from "./houses";

export function holderOf(w: World, titleId: Id): Id | null {
  const t = w.titles[titleId];
  if (t.holders.length === 0) return null;
  const id = t.holders[t.holders.length - 1].figureId;
  return w.isActive(id) ? id : null;
}

export function realmOf(w: World, lordshipId: Id, tick?: Tick): Id | null {
  const t = w.titles[lordshipId];
  let r: Id | null = null;
  for (const l of t.lieges) if (tick === undefined || l.fromTick <= tick) r = l.realmId;
  return r;
}

export function lordshipOfSettlement(w: World, sid: Id): Id {
  return sid; // lordship ids == settlement ids (created first, in order)
}

export function setTitleHolder(w: World, titleId: Id, figureId: Id, tick: Tick, how: TitleHow): void {
  const t = w.titles[titleId];
  const prev = t.holders.length ? t.holders[t.holders.length - 1].figureId : null;
  if (prev !== null) {
    const list = (w.titlesOf.get(prev) ?? []).filter((x) => x !== titleId);
    w.titlesOf.set(prev, list);
  }
  t.holders.push({ figureId, fromTick: tick, how });
  w.titlesOf.set(figureId, [...(w.titlesOf.get(figureId) ?? []), titleId]);
  regaliaFollow(w, tick, titleId, figureId, how);
}

/** Farthest-point sampling of realm capitals, then assignment by route distance. */
export function setupTitles(w: World, tick: Tick): void {
  const n = w.settlements.length;
  // Lordships.
  for (const s of w.settlements) {
    w.titles.push({ id: s.id, name: `Lordship of ${s.name}`, kind: "lordship", seat: s.id, holders: [], lieges: [], law: null, foundedTick: tick });
  }
  // Realm capitals.
  const nRealms = Math.max(1, Math.round((n * w.content.drama.realmsPer10Settlements) / 10));
  const dist = allPairs(w);
  const capitals: Id[] = [];
  let first = 0;
  for (const s of w.settlements) if (s.capacity > w.settlements[first].capacity) first = s.id;
  capitals.push(first);
  while (capitals.length < nRealms) {
    let best = -1;
    let bestD = -1;
    for (let s = 0; s < n; s++) {
      const d = Math.min(...capitals.map((c) => dist[c][s]));
      if (d !== Infinity && d > bestD) {
        bestD = d;
        best = s;
      }
    }
    if (best < 0) break;
    capitals.push(best);
  }
  const lawRng = w.rng("laws");
  for (const c of capitals) {
    w.titles.push({
      id: w.titles.length,
      name: `Kingdom of ${w.settlements[c].name}`,
      kind: "realm",
      seat: c,
      holders: [],
      lieges: [],
      law: w.content.cultures[w.settlementCulture[c]]?.law ?? (lawRng.int(100) < w.content.women.malePreferenceRealmsPct ? "male_preference" : "agnatic"),
      foundedTick: tick,
    });
  }
  const realmIds = capitals.map((_, i) => n + i);
  for (let s = 0; s < n; s++) {
    let best = 0;
    for (let i = 1; i < capitals.length; i++) if (dist[capitals[i]][s] < dist[capitals[best]][s]) best = i;
    w.titles[s].lieges.push({ realmId: realmIds[best], fromTick: tick });
  }
  // Holders: the head of the largest founder household in each settlement.
  for (const s of w.settlements) {
    let lord: Id | null = null;
    let bestSize = -1;
    for (const h of w.houses) {
      const head = w.currentHead(h.id);
      if (head === null || h.origin !== "founder" || w.state[head].settlementId !== s.id) continue;
      if ((w.titlesOf.get(head) ?? []).length > 0) continue;
      const size = w.figures[head].childIds.length;
      if (size > bestSize) {
        bestSize = size;
        lord = head;
      }
    }
    if (lord === null) {
      const hid = createHousehold(w, tick, s.id, "founder", []);
      lord = w.houses[hid].founderId;
    }
    setTitleHolder(w, s.id, lord, tick, "founding");
  }
  for (let i = 0; i < capitals.length; i++) setTitleHolder(w, realmIds[i], holderOf(w, capitals[i])!, tick, "founding");
}

function allPairs(w: World): number[][] {
  const n = w.settlements.length;
  const out: number[][] = [];
  for (let s = 0; s < n; s++) {
    const dist = new Array(n).fill(Infinity);
    dist[s] = 0;
    const done = new Array(n).fill(false);
    for (;;) {
      let u = -1;
      for (let i = 0; i < n; i++) if (!done[i] && dist[i] < Infinity && (u < 0 || dist[i] < dist[u])) u = i;
      if (u < 0) break;
      done[u] = true;
      for (const nb of w.neighbors[u]) if (dist[u] + nb.cost < dist[nb.to]) dist[nb.to] = dist[u] + nb.cost;
    }
    out.push(dist);
  }
  return out;
}

/** Heir through daughters (eldest daughter's eldest son first), then sisters' sons. */
function femaleLineHeir(w: World, dead: Id): Id | null {
  const sonsOf = (id: Id) => w.figures[id].childIds.filter((c) => w.figures[c].sex === "M" && w.isActive(c));
  for (const d of w.figures[dead].childIds) {
    if (w.figures[d].sex !== "F") continue;
    const s = sonsOf(d);
    if (s.length) return s[0];
  }
  const father = w.figures[dead].fatherId;
  if (father !== null) {
    for (const sib of w.figures[father].childIds) {
      if (sib === dead || w.figures[sib].sex !== "F") continue;
      const s = sonsOf(sib);
      if (s.length) return s[0];
    }
  }
  return null;
}

/** Succession law: realms have their own; lordships follow their realm. */
export function lawOf(w: World, titleId: Id): SuccessionLaw {
  const t = w.titles[titleId];
  if (t.kind === "realm") return t.law ?? "agnatic";
  const r = realmOf(w, titleId);
  return r !== null ? (w.titles[r].law ?? "agnatic") : "agnatic";
}

function eldestChild(w: World, id: Id, sex: "M" | "F"): Id | null {
  return w.figures[id].childIds.find((c) => w.figures[c].sex === sex && w.isActive(c)) ?? null;
}

export function titleHolders(w: World): Map<Id, Id> {
  const m = new Map<Id, Id>();
  for (const t of w.titles) {
    const h = holderOf(w, t.id);
    if (h !== null) m.set(t.id, h);
  }
  return m;
}

/** Called after a holder leaves the record (death, exile). */
export function onTitleHolderGone(w: World, tick: Tick, id: Id, causeEventId: Id): void {
  const held = (w.titlesOf.get(id) ?? []).slice().sort((a, b) => a - b);
  for (const titleId of held) succeedTitle(w, tick, titleId, id, causeEventId);
}

function succeedTitle(w: World, tick: Tick, titleId: Id, dead: Id, causeEventId: Id): void {
  const t = w.titles[titleId];
  const dc = w.content.drama;
  const rng = w.rng("titles");
  const law = lawOf(w, titleId);
  let heir: Id | null;
  let how: TitleHow = "inheritance";
  if (w.figures[dead].sex === "F") {
    // A lady or queen: her sons (of her husband's house) come first, then her daughters.
    heir = eldestChild(w, dead, "M") ?? (law === "male_preference" ? eldestChild(w, dead, "F") : null);
  } else if (law === "elective") {
    // Tanistry: the house chooses its ablest grown man (sons, brothers, nephews, cousins).
    const houseId = w.figures[dead].houseId;
    let best: Id | null = null;
    let bestScore = -Infinity;
    for (const id of w.active) {
      const f = w.figures[id];
      if (id === dead || !w.isActive(id) || f.sex !== "M" || f.houseId !== houseId || w.ageYears(f, tick) < 18 || f.office !== null) continue;
      const score = f.traits.ambition + f.traits.boldness + Math.min(40, w.ageYears(f, tick)) + (f.fatherId === dead ? 15 : 0);
      if (score > bestScore) [best, bestScore] = [id, score];
    }
    heir = best ?? successor(w, dead, dead);
    if (best !== null && w.figures[best].fatherId !== dead) how = "election";
  } else {
    heir = successor(w, dead, dead);
    // Male preference: a daughter comes before brothers, nephews and cousins.
    if (law === "male_preference" && (heir === null || !["son", "grandson"].includes(relation(w, dead, heir)))) {
      const daughter = eldestChild(w, dead, "F");
      if (daughter !== null) {
        heir = daughter;
        how = "daughter";
      }
    }
  }
  if (heir === null) {
    heir = femaleLineHeir(w, dead);
    how = "female_line";
  }
  // Usurpation: a weak claim invites the ambitious.
  const heirWeak =
    heir === null ||
    w.ageYears(w.figures[heir], tick) < 16 ||
    how === "female_line" ||
    how === "daughter" ||
    !["son", "grandson", "daughter"].includes(relation(w, dead, heir));
  // A minor heir's mother may govern as regent and stand against usurpers.
  const mother = heir !== null && w.ageYears(w.figures[heir], tick) < 16 ? w.figures[heir].motherId : null;
  const regent = mother !== null && w.isActive(mother) ? mother : null;
  if (heirWeak) {
    const candidates = usurpers(w, tick, t, dead, heir);
    let best: Id | null = null;
    let bestScore = 0;
    for (const c of candidates) {
      const tr = w.figures[c].traits;
      const score = tr.ambition + tr.boldness - tr.honesty / 2;
      if (score > bestScore) {
        bestScore = score;
        best = c;
      }
    }
    let odds = Math.trunc((bestScore * dc.usurpationScale) / 100);
    if (regent !== null) {
      const rt = w.figures[regent].traits;
      const protection = Math.trunc((w.content.women.regentProtectionPct * Math.max(0, 100 + rt.ambition + rt.boldness)) / 300);
      odds = Math.trunc((odds * (100 - Math.min(95, protection))) / 100);
    }
    if (best !== null && rng.int(400) < odds) {
      setTitleHolder(w, titleId, best, tick, "usurpation");
      const ev = w.addEvent({
        tick,
        type: "usurpation",
        place: t.seat,
        participants: [
          { kind: "figure", id: best, role: "usurper" },
          ...(heir !== null ? [{ kind: "figure" as const, id: heir, role: "rightful_heir" }] : []),
          { kind: "figure", id: dead, role: "predecessor" },
        ],
        causes: [causeEventId],
        data: { title: t.name, titleId },
      });
      w.markDrama(tick, best, ...(heir !== null ? [heir] : []));
      if (heir !== null) {
        w.addGrudge(heir, { target: best, causeEventId: ev.id, sinceTick: tick, victim: null });
        const mother = w.figures[heir].motherId;
        if (mother !== null && w.isActive(mother)) w.addGrudge(mother, { target: best, causeEventId: ev.id, sinceTick: tick, victim: null });
      }
      return;
    }
  }
  if (heir === null) {
    // No heir at all: realms elect the strongest lord; lordships are granted by the liege.
    if (t.kind === "realm") {
      heir = strongestLord(w, titleId, dead);
      how = "election";
    } else {
      const realm = realmOf(w, titleId);
      const king = realm !== null ? holderOf(w, realm) : null;
      heir = grantee(w, tick, titleId, king);
      how = "grant";
    }
  }
  if (heir === null) return; // title lapses (rare)
  setTitleHolder(w, titleId, heir, tick, how);
  const titleEv = w.addEvent({
    tick,
    type: "title",
    place: t.seat,
    participants: [
      { kind: "figure", id: heir, role: "holder" },
      { kind: "figure", id: dead, role: "predecessor" },
    ],
    causes: [causeEventId],
    data: { title: t.name, titleId, how },
  });
  if (regent !== null && !w.regents.has(heir)) {
    const age = w.ageYears(w.figures[heir], tick);
    const ev = w.addEvent({
      tick,
      type: "regency",
      place: t.seat,
      participants: [
        { kind: "figure", id: regent, role: "regent" },
        { kind: "figure", id: heir, role: "ward" },
      ],
      causes: [titleEv.id],
      data: { title: t.name, years: 16 - age },
    });
    w.regents.set(heir, { regent, untilTick: tick + (16 - age) * TICKS_PER_YEAR, eventId: ev.id });
    w.markDrama(tick, regent, heir);
  }
}

/** Adult men who might seize a title: kinsmen of the dead holder, and neighboring lords of the same realm. */
function usurpers(w: World, tick: Tick, t: Title, dead: Id, heir: Id | null): Id[] {
  const out: Id[] = [];
  const houseId = w.figures[dead].houseId;
  for (const id of w.active) {
    if (id === dead || id === heir || !w.isActive(id)) continue;
    const f = w.figures[id];
    if (f.sex !== "M" || w.ageYears(f, tick) < 18) continue;
    if (f.houseId === houseId) out.push(id);
  }
  if (t.kind === "lordship") {
    const realm = realmOf(w, t.id);
    for (const nb of w.neighbors[t.seat]) {
      const h = holderOf(w, nb.to);
      if (h !== null && h !== dead && h !== heir && realmOf(w, nb.to) === realm) out.push(h);
    }
  }
  return out;
}

function strongestLord(w: World, realmId: Id, exclude: Id): Id | null {
  const count = new Map<Id, number>();
  for (const t of w.titles) {
    if (t.kind !== "lordship" || realmOf(w, t.id) !== realmId) continue;
    const h = holderOf(w, t.id);
    if (h !== null && h !== exclude) count.set(h, (count.get(h) ?? 0) + 1 + (t.seat === w.titles[realmId].seat ? 2 : 0));
  }
  let best: Id | null = null;
  let bestN = 0;
  for (const [h, n] of [...count.entries()].sort((a, b) => a[0] - b[0])) if (n > bestN) [best, bestN] = [h, n];
  return best;
}

/** The king grants a vacant lordship: to a younger son of a loyal house, or a local house head without title. */
export function grantee(w: World, tick: Tick, titleId: Id, king: Id | null): Id | null {
  const seat = w.titles[titleId].seat;
  const rng = w.rng("titles");
  const pool: Id[] = [];
  for (const h of w.houses) {
    const head = w.currentHead(h.id);
    if (head === null || head === king) continue;
    if ((w.titlesOf.get(head) ?? []).length > 0) continue;
    if (w.state[head].settlementId === seat || w.nearby[seat].includes(w.state[head].settlementId)) pool.push(head);
  }
  if (pool.length > 0) return rng.pick(pool);
  return king;
}

/** Holders of any title are anchored in the record. */
export function titleAnchors(w: World): Id[] {
  return [...titleHolders(w).values()];
}

export const YEAR = TICKS_PER_YEAR;
