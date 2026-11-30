// Love: young people fall in love; families allow a love match, or forbid it
// (feuding houses, too great a difference of rank). Forbidden lovers may
// elope. Lovers parted by an arranged marriage or by death are heartbroken;
// old loves may rekindle as affairs years later; some die of grief.

import { Id, TICKS_PER_YEAR, Tick } from "../types";
import { World } from "../world";

const MIN_AGE = 15;
const MAX_AGE = 30;

function houseOf(w: World, id: Id): Id {
  return w.figures[id].houseId;
}

/** Ranked houses: those holding a title. */
function titled(w: World, id: Id): boolean {
  const h = houseOf(w, id);
  for (const [fig, titles] of w.titlesOf) if (titles.length && w.figures[fig].houseId === h) return true;
  return false;
}

/** Why a match would be forbidden, if it is. */
export function obstacle(w: World, a: Id, b: Id): "feud" | "rank" | null {
  const key = w.pairKey(houseOf(w, a), houseOf(w, b));
  if (w.feuds.has(key)) return "feud";
  const ra = titled(w, a);
  const rb = titled(w, b);
  const lowly = (id: Id) => ["commoner", "upstart"].includes(w.houses[houseOf(w, id)].origin) && !titled(w, id);
  if ((ra && lowly(b)) || (rb && lowly(a))) return "rank";
  return null;
}

function endLove(w: World, a: Id): void {
  const l = w.loves.get(a);
  if (!l) return;
  w.loves.delete(a);
  w.loves.delete(l.partner);
}

/** Called when someone marries: a beloved left behind is heartbroken. */
export function onMarriage(w: World, tick: Tick, spouseA: Id, spouseB: Id, marriageEventId: Id): void {
  for (const x of [spouseA, spouseB]) {
    const l = w.loves.get(x);
    if (!l) continue;
    const other = x === spouseA ? spouseB : spouseA;
    if (l.partner === other) {
      // A love match.
      w.loveMatches.add(w.pairKey(spouseA, spouseB));
      endLove(w, x);
      continue;
    }
    // x married someone else: their beloved is heartbroken.
    const left = l.partner;
    endLove(w, x);
    heartbreak(w, tick, left, x, "married another", [l.eventId, marriageEventId]);
  }
}

function heartbreak(w: World, tick: Tick, who: Id, beloved: Id, why: string, causes: Id[]): void {
  if (!w.isActive(who)) return;
  const ev = w.addEvent({
    tick,
    type: "heartbreak",
    place: w.state[who].settlementId,
    participants: [
      { kind: "figure", id: who, role: "heartbroken" },
      { kind: "figure", id: beloved, role: "beloved" },
    ],
    causes,
    data: { why },
  });
  w.markDrama(tick, who);
  w.oldFlames.set(who, { partner: beloved, eventId: ev.id });
  if (w.isActive(beloved) && why === "married another") w.oldFlames.set(beloved, { partner: who, eventId: ev.id });
  const rng = w.rng("heartbreak");
  if (w.state[who].spouseId === null && rng.int(100) < w.content.love.heartbreakVowsPct) w.state[who].celibate = true; // never marries
}

/** Called when someone dies: their beloved or loving spouse grieves. */
export function onDeathLove(w: World, tick: Tick, dead: Id, deathEventId: Id): void {
  const l = w.loves.get(dead);
  if (l) {
    endLove(w, dead);
    heartbreak(w, tick, l.partner, dead, "died", [l.eventId, deathEventId]);
  }
  // Grief: the survivor of a love match.
  const f = w.figures[dead];
  for (const sp of f.spouseIds) {
    if (!w.isActive(sp) || !w.loveMatches.has(w.pairKey(dead, sp))) continue;
    if (w.rng("grief").int(100) >= w.content.love.griefDeathPct) continue;
    const list = pendingGrief.get(w) ?? [];
    list.push({ who: sp, atTick: tick + w.rng("grief").range(3, 24), cause: deathEventId });
    pendingGrief.set(w, list);
  }
}

const pendingGrief: WeakMap<World, { who: Id; atTick: Tick; cause: Id }[]> = new WeakMap();
export function takeGriefDeaths(w: World, tick: Tick): { who: Id; cause: Id }[] {
  const list = pendingGrief.get(w);
  if (!list || list.length === 0) return [];
  const due = list.filter((g) => g.atTick <= tick);
  pendingGrief.set(w, list.filter((g) => g.atTick > tick));
  return due.filter((g) => w.isActive(g.who) && w.state[g.who].spouseId === null);
}

export function love(w: World, tick: Tick, marry: (a: Id, b: Id, causes: Id[], data: Record<string, number>) => void): void {
  const lc = w.content.love;
  const rng = w.rng("love");
  // Falling in love.
  const singles = new Map<number, Id[]>(); // settlement*2 + sex
  for (const id of w.active) {
    const f = w.figures[id];
    if (!w.canMarry(id, tick)) continue;
    const age = w.ageYears(f, tick);
    if (age < MIN_AGE || age > MAX_AGE) continue;
    const key = w.state[id].settlementId * 2 + (f.sex === "F" ? 1 : 0);
    let list = singles.get(key);
    if (!list) singles.set(key, (list = []));
    list.push(id);
  }
  for (const [key, list] of [...singles.entries()].sort((a, b) => a[0] - b[0])) {
    if (key % 2 === 1) continue; // iterate from the men's side
    for (const id of list) {
      if (w.loves.has(id)) continue;
      const f = w.figures[id];
      if (!rng.chance(Math.trunc((lc.lovePpmPerMonth * (100 + Math.trunc(f.traits.boldness / 2))) / 100))) continue;
      const sid = w.state[id].settlementId;
      const pool: Id[] = [];
      for (const s of w.nearby[sid]) for (const o of singles.get(s * 2 + 1) ?? []) {
        if (w.loves.has(o) || w.related(id, o)) continue;
        if (Math.abs(w.ageYears(w.figures[o], tick) - w.ageYears(f, tick)) > 10) continue;
        pool.push(o);
      }
      if (pool.length === 0) continue;
      const o = rng.pick(pool);
      const forbidden = obstacle(w, id, o);
      const ev = w.addEvent({
        tick,
        type: "love",
        place: sid,
        participants: [
          { kind: "figure", id, role: "lover" },
          { kind: "figure", id: o, role: "beloved" },
        ],
        causes: forbidden === "feud" ? [w.feuds.get(w.pairKey(houseOf(w, id), houseOf(w, o)))!.eventId] : [],
        data: forbidden ? { forbidden } : {},
      });
      w.loves.set(id, { partner: o, eventId: ev.id, sinceTick: tick });
      w.loves.set(o, { partner: id, eventId: ev.id, sinceTick: tick });
      w.markDrama(tick, id, o);
    }
  }
  // Love takes its course (iterate each pair once, from the man).
  for (const [a, l] of [...w.loves.entries()].sort((x, y) => x[0] - y[0])) {
    if (w.figures[a].sex !== "M" || !w.loves.has(a)) continue;
    const b = l.partner;
    if (!w.isActive(a) || !w.isActive(b)) {
      endLove(w, a);
      continue;
    }
    if (tick - l.sinceTick > lc.loveYears * TICKS_PER_YEAR) {
      endLove(w, a); // young love fades
      continue;
    }
    if (!w.canMarry(a, tick) || !w.canMarry(b, tick)) continue;
    // A younger son must wait until he has the means to marry, even for love.
    const fa = w.figures[a];
    if (w.ageYears(fa, tick) < w.content.demography.marriage.youngMenUntilAge && fa.fatherId !== null) {
      const eldest = w.figures[fa.fatherId].childIds.find((c) => w.figures[c].sex === "M" && w.isActive(c));
      if (eldest !== a) continue;
    }
    const forbidden = obstacle(w, a, b);
    if (!forbidden) {
      if (rng.int(100) < lc.loveMarriagePctPerMonth) marry(a, b, [l.eventId], { love: 1 });
      continue;
    }
    const bold = Math.max(w.figures[a].traits.boldness, w.figures[b].traits.boldness);
    if (rng.int(10000) < Math.trunc((lc.elopePctPerMonth * 100 * (100 + bold)) / 100)) {
      const ev = w.addEvent({
        tick,
        type: "elopement",
        place: w.state[a].settlementId,
        participants: [
          { kind: "figure", id: a, role: "groom" },
          { kind: "figure", id: b, role: "bride" },
        ],
        causes: [l.eventId],
        data: { against: forbidden },
      });
      marry(a, b, [ev.id], { love: 1, eloped: 1 });
      w.markDrama(tick, a, b);
      // The bride's family takes it ill — or, in a feud, it may bring the houses together.
      const brideFather = w.figures[b].fatherId;
      const elder = brideFather !== null && w.isActive(brideFather) ? brideFather : w.currentHead(houseOf(w, b));
      if (elder !== null && elder !== a && w.figures[elder].traits.vengefulness > 20)
        w.addGrudge(elder, { target: a, causeEventId: ev.id, sinceTick: tick, victim: null });
    }
  }
}
