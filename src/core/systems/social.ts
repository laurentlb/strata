// Positive bonds and private lives: friendships (friends avenge friends),
// secret affairs (sometimes with the husband's friend), hidden parentage.

import { Id, Tick } from "../types";
import { World } from "../world";
import { addSecret, secretOut } from "./intrigue";

const ADULT = 16;

export function social(w: World, tick: Tick): void {
  friendships(w, tick);
  affairs(w, tick);
}

function friendships(w: World, tick: Tick): void {
  const sc = w.content.social;
  const rng = w.rng("friendship");
  // Adults by settlement and sex (friendships are same-sex, as recorded in chronicles of the time).
  const groups = new Map<number, Id[]>();
  for (const id of w.active) {
    const f = w.figures[id];
    if (!w.isActive(id) || w.ageYears(f, tick) < ADULT) continue;
    const key = w.state[id].settlementId * 2 + (f.sex === "F" ? 1 : 0);
    groups.set(key, [...(groups.get(key) ?? []), id]);
  }
  for (const id of w.active) {
    const f = w.figures[id];
    if (!w.isActive(id) || w.ageYears(f, tick) < ADULT) continue;
    if (w.friendsOf(id).length >= sc.maxFriends) continue;
    const warmth = 100 + Math.trunc((f.traits.honesty - f.traits.greed) / 2);
    if (!rng.chance(Math.trunc((sc.friendshipPpmPerMonth * warmth) / 100))) continue;
    const pool = (groups.get(w.state[id].settlementId * 2 + (f.sex === "F" ? 1 : 0)) ?? []).filter(
      (o) =>
        o !== id &&
        w.isActive(o) &&
        !w.friendships.has(w.pairKey(id, o)) &&
        !w.rivalries.has(w.pairKey(id, o)) &&
        w.friendsOf(o).length < sc.maxFriends &&
        Math.abs(w.ageYears(w.figures[o], tick) - w.ageYears(f, tick)) <= 15 &&
        w.figures[o].houseId !== f.houseId,
    );
    if (pool.length === 0) continue;
    const o = rng.pick(pool);
    const ev = w.addEvent({
      tick,
      type: "friendship",
      place: w.state[id].settlementId,
      participants: [
        { kind: "figure", id, role: "friend" },
        { kind: "figure", id: o, role: "friend" },
      ],
      causes: [],
    });
    w.addFriendship(id, o, ev.id);
  }
  // Friendships end with death.
  if (tick % 12 === 0)
    for (const key of [...w.friendships.keys()]) {
      const [a, b] = key.split(":").map(Number);
      if (!w.isActive(a) || !w.isActive(b)) w.endFriendship(a, b);
    }
}

function affairs(w: World, tick: Tick): void {
  const sc = w.content.social;
  const rng = w.rng("affair");
  // End or expose ongoing affairs.
  for (const [woman, a] of [...w.affairs.entries()]) {
    const husband = w.state[woman].spouseId;
    if (!w.isActive(woman) || !w.isActive(a.lover) || husband === null || tick >= a.untilTick) {
      w.affairs.delete(woman);
      continue;
    }
    if (!rng.chance(sc.affairDiscoveryPpmPerMonth)) continue;
    w.affairs.delete(woman);
    secretOut(w, a.eventId, tick, husband);
    const wasFriend = w.friendships.has(w.pairKey(husband, a.lover));
    const ev = w.addEvent({
      tick,
      type: "betrayal",
      place: w.state[woman].settlementId,
      participants: [
        { kind: "figure", id: husband, role: "betrayed" },
        { kind: "figure", id: a.lover, role: "lover" },
        { kind: "figure", id: woman, role: "wife" },
      ],
      causes: [a.eventId],
      data: { friend: wasFriend ? 1 : 0 },
    });
    if (wasFriend) w.endFriendship(husband, a.lover);
    w.markDrama(tick, husband, a.lover, woman);
    // The husband nurses a grudge (and a rivalry, if he is the type).
    if (w.figures[husband].traits.vengefulness > -30) w.addGrudge(husband, { target: a.lover, causeEventId: ev.id, sinceTick: tick, victim: null });
    else if (!w.rivalries.has(w.pairKey(husband, a.lover))) w.rivalries.set(w.pairKey(husband, a.lover), ev.id);
  }
  // New affairs.
  let menBySettlement: Map<Id, Id[]> | null = null;
  const men = (sid: Id): Id[] => {
    if (!menBySettlement) {
      menBySettlement = new Map();
      for (const x of w.active) {
        const xf = w.figures[x];
        if (xf.sex !== "M" || !w.isActive(x) || w.ageYears(xf, tick) < 18) continue;
        const s = w.state[x].settlementId;
        menBySettlement.set(s, [...(menBySettlement.get(s) ?? []), x]);
      }
    }
    return menBySettlement.get(sid) ?? [];
  };
  for (const id of w.active) {
    const f = w.figures[id];
    if (f.sex !== "F" || !w.isActive(id) || w.affairs.has(id)) continue;
    const husband = w.state[id].spouseId;
    if (husband === null) continue;
    const age = w.ageYears(f, tick);
    if (age < 16 || age > 40) continue;
    const temptation = Math.max(0, (100 - f.traits.piety) * (100 - f.traits.honesty));
    if (!rng.chance(Math.trunc((sc.affairPpmPerMonth * temptation) / 10000))) continue;
    const sid = w.state[id].settlementId;
    const friends = w.friendsOf(husband).filter((x) => w.isActive(x) && w.figures[x].sex === "M" && w.state[x].settlementId === sid && !w.related(id, x));
    let lover: Id | undefined;
    let rekindled = false;
    const flame = w.oldFlames.get(id);
    if (flame && w.isActive(flame.partner) && w.figures[flame.partner].sex === "M" && w.nearby[sid].includes(w.state[flame.partner].settlementId) && rng.int(100) < w.content.love.oldFlameAffairPct) {
      lover = flame.partner;
      rekindled = true;
    } else if (friends.length && rng.int(100) < sc.affairWithFriendPct) lover = rng.pick(friends);
    else {
      const pool = men(sid).filter((x) => x !== husband && !w.related(id, x));
      if (pool.length) lover = rng.pick(pool);
    }
    if (lover === undefined) continue;
    const ev = w.addEvent({
      tick,
      type: "affair",
      place: sid,
      participants: [
        { kind: "figure", id, role: "wife" },
        { kind: "figure", id: lover, role: "lover" },
        { kind: "figure", id: husband, role: "husband" },
      ],
      causes: rekindled ? [flame!.eventId] : [],
      data: { secret: 1, withFriend: friends.includes(lover) ? 1 : 0, rekindled: rekindled ? 1 : 0 },
    });
    w.affairs.set(id, { lover, eventId: ev.id, untilTick: tick + rng.range(sc.affairMonthsMin, sc.affairMonthsMax) });
    addSecret(w, tick, "affair", lover, husband, id, ev.id);
  }
}

/** For births: the biological father if the mother is in an affair and the child is the lover's. */
export function biologicalFather(w: World, mother: Id): { lover: Id; affairEventId: Id } | null {
  const a = w.affairs.get(mother);
  if (!a || !w.isActive(a.lover)) return null;
  if (w.rng("paternity").int(100) >= w.content.social.affairChildPct) return null;
  return { lover: a.lover, affairEventId: a.eventId };
}
