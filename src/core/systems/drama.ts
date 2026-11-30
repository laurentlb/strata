// Drama: rivalries, duels, murder plots (some secret), accusations (true or
// false), vengeance driven by grudges, blood feuds between houses,
// reconciliation marriages. Characters act on what they *believe*: a grudge
// targets the believed culprit, who may be innocent.

import { DeathCause, Id, TICKS_PER_YEAR, Tick } from "../types";
import { World } from "../world";
import { die, wed } from "./demography";
import { addSecret, secretOut } from "./intrigue";
import { leftRecord, relation, successor } from "./houses";
import { holderOf, realmOf } from "./titles";

const ADULT = 16;

/** Adult women who wield power: ladies and queens in their own right, and regents. */
function powerfulWoman(w: World, id: Id, tick: Tick): boolean {
  const f = w.figures[id];
  if (!w.isActive(id) || f.sex !== "F" || w.ageYears(f, tick) < ADULT) return false;
  if ((w.titlesOf.get(id) ?? []).length) return true;
  for (const r of w.regents.values()) if (r.regent === id) return true;
  return false;
}

function isAdultMale(w: World, id: Id, tick: Tick): boolean {
  const f = w.figures[id];
  return w.isActive(id) && f.sex === "M" && w.ageYears(f, tick) >= ADULT;
}

/** "Players": adult men who head a house, hold a title, or are heir to a house head. */
function players(w: World, tick: Tick): Id[] {
  const set = new Set<Id>();
  for (const h of w.houses) {
    const head = w.currentHead(h.id);
    if (head === null) continue;
    if (isAdultMale(w, head, tick)) set.add(head);
    const heir = successor(w, head, head);
    if (heir !== null && isAdultMale(w, heir, tick)) set.add(heir);
  }
  for (const [id, titles] of w.titlesOf) if (titles.length && (isAdultMale(w, id, tick) || powerfulWoman(w, id, tick))) set.add(id);
  for (const r of w.regents.values()) if (powerfulWoman(w, r.regent, tick)) set.add(r.regent);
  return [...set].sort((a, b) => a - b);
}

/** Vengeful close kin of a victim: father, adult sons, brothers, widow. */
export function avengers(w: World, victim: Id, tick: Tick): Id[] {
  const f = w.figures[victim];
  const out: Id[] = [];
  const add = (id: Id | null) => {
    if (id === null || !w.isActive(id) || out.includes(id)) return;
    const k = w.figures[id];
    if (w.ageYears(k, tick) < 12) return;
    out.push(id);
  };
  add(f.fatherId);
  for (const c of f.childIds) if (w.figures[c].sex === "M") add(c);
  if (f.fatherId !== null) for (const b of w.figures[f.fatherId].childIds) if (b !== victim && w.figures[b].sex === "M") add(b);
  for (const sp of f.spouseIds) add(sp);
  // Friends may take up the cause.
  const rng = w.rng("friend-avenge");
  for (const fr of w.friendsOf(victim)) if (rng.int(100) < w.content.social.friendAvengesPct) add(fr);
  return out;
}

export function grudgeFromKilling(w: World, tick: Tick, victim: Id, culprit: Id, causeEventId: Id): void {
  for (const a of avengers(w, victim, tick)) {
    if (w.figures[a].traits.vengefulness > -20) {
      w.addGrudge(a, { target: culprit, causeEventId, sinceTick: tick, victim });
      w.markDrama(tick, a);
    }
  }
}

/** Death by violence: logs it, then succession etc. via `die`. */
export function killBy(w: World, tick: Tick, victim: Id, killer: Id, cause: DeathCause, causeEventId: Id, extra?: Record<string, string | number>): Id | null {
  const before = w.events.length;
  die(w, tick, victim, cause, [causeEventId], { killer, ...extra });
  return w.events.length > before ? before : null; // death event id
}

/** Feud bookkeeping: two houses with a killing between them. */
function noteFeudKill(w: World, tick: Tick, a: Id, b: Id, causeEventId: Id): void {
  const ha = w.figures[a].houseId;
  const hb = w.figures[b].houseId;
  if (ha === hb) return;
  const key = w.pairKey(ha, hb);
  const feud = w.feuds.get(key);
  if (feud) {
    feud.kills++;
    feud.lastKillTick = tick;
    return;
  }
  const ev = w.addEvent({
    tick,
    type: "feud",
    place: w.state[a].settlementId,
    participants: [
      { kind: "house", id: ha, role: "house" },
      { kind: "house", id: hb, role: "house" },
    ],
    causes: [causeEventId],
  });
  w.feuds.set(key, { eventId: ev.id, lastKillTick: tick, kills: 1 });
}

// ---- monthly ----

export function drama(w: World, tick: Tick): void {
  const d = w.content.drama;
  const ps = players(w, tick);
  rivalries(w, tick, ps);
  duels(w, tick);
  plots(w, tick, ps);
  motherPlots(w, tick);
  accusations(w, tick);
  vengeance(w, tick);
  if (tick % TICKS_PER_YEAR === 0) {
    reconciliations(w, tick);
    expireGrudges(w, tick, d.grudgeYears * TICKS_PER_YEAR);
  }
}

const RIVALRY_REASONS = ["land", "precedence", "an insult", "a woman", "a debt", "hunting rights"] as const;

function rivalries(w: World, tick: Tick, ps: Id[]): void {
  const d = w.content.drama;
  const rng = w.rng("rivalry");
  const bySettlement = new Map<Id, Id[]>();
  for (const p of ps) {
    const s = w.state[p].settlementId;
    bySettlement.set(s, [...(bySettlement.get(s) ?? []), p]);
  }
  for (const p of ps) {
    const tr = w.figures[p].traits;
    const ppm = Math.trunc((d.rivalryPpmPerMonth * (100 + tr.ambition + Math.trunc(tr.boldness / 2))) / 100);
    if (!rng.chance(ppm)) continue;
    const s = w.state[p].settlementId;
    const pool: Id[] = [];
    for (const nb of [s, ...w.neighbors[s].map((n) => n.to)])
      for (const q of bySettlement.get(nb) ?? [])
        if (q !== p && w.figures[q].houseId !== w.figures[p].houseId && !w.rivalries.has(w.pairKey(p, q)) && !w.related(p, q)) pool.push(q);
    if (pool.length === 0) continue;
    const q = rng.pick(pool);
    const ev = w.addEvent({
      tick,
      type: "rivalry",
      place: s,
      participants: [
        { kind: "figure", id: p, role: "instigator" },
        { kind: "figure", id: q, role: "rival" },
      ],
      causes: [],
      data: { over: rng.pick(RIVALRY_REASONS) },
    });
    w.rivalries.set(w.pairKey(p, q), ev.id);
    w.markDrama(tick, p, q);
  }
}

function duels(w: World, tick: Tick): void {
  const d = w.content.drama;
  const rng = w.rng("duel");
  for (const [key, rivalryEvent] of [...w.rivalries.entries()]) {
    const [a, b] = key.split(":").map(Number);
    if (!w.isActive(a) || !w.isActive(b)) {
      w.rivalries.delete(key);
      continue;
    }
    const fa = w.figures[a];
    const fb = w.figures[b];
    if (fa.sex === "F" || fb.sex === "F") continue; // ladies do not duel; their rivalries play out in plots
    const bold = Math.max(fa.traits.boldness, fb.traits.boldness);
    if (!rng.chance(Math.trunc((d.duelPpmPerMonth * (100 + bold)) / 200))) continue;
    // Prime fighting age and boldness help.
    const strength = (id: Id) => {
      const age = w.ageYears(w.figures[id], tick);
      const prime = age < 18 ? 60 : age <= 40 ? 100 : Math.max(20, 100 - (age - 40) * 3);
      return prime + Math.trunc(w.figures[id].traits.boldness / 4) + 30;
    };
    const sa = strength(a);
    const sb = strength(b);
    const winner = rng.int(sa + sb) < sa ? a : b;
    const loser = winner === a ? b : a;
    const fatal = rng.int(100) < d.duelDeathPct;
    const ev = w.addEvent({
      tick,
      type: "duel",
      place: w.state[a].settlementId,
      participants: [
        { kind: "figure", id: winner, role: "winner" },
        { kind: "figure", id: loser, role: "loser" },
      ],
      causes: [rivalryEvent],
      data: { fatal: fatal ? 1 : 0 },
    });
    w.markDrama(tick, a, b);
    if (fatal) {
      const deathId = killBy(w, tick, loser, winner, "slain", ev.id, { by: "duel" });
      w.rivalries.delete(key);
      if (deathId !== null) grudgeFromKilling(w, tick, loser, winner, deathId);
    }
  }
}

/** Who stands between `p` and a title? Returns [target, titleId] or null. */
function plotTarget(w: World, p: Id, tick: Tick): [Id, Id] | null {
  // Titles held by p's house head line: p wants a title he is 2nd in line for (or 1st if very ambitious).
  for (const t of w.titles) {
    const holder = holderOf(w, t.id);
    if (holder === null || holder === p) continue;
    if (w.figures[holder].houseId !== w.figures[p].houseId) continue;
    const heir1 = successor(w, holder, holder);
    if (heir1 === p && w.figures[p].traits.ambition > 70) return [holder, t.id];
    if (heir1 !== null && heir1 !== p) {
      // Is p next after heir1?
      const heir2 = successorExcluding(w, holder, [holder, heir1]);
      if (heir2 === p) return [heir1, t.id];
    }
  }
  return null;
}

export function successorExcluding(w: World, root: Id, excl: Id[]): Id | null {
  // Temporarily treat excluded as inactive by searching manually (agnatic primogeniture).
  const houseId = w.figures[root].houseId;
  const down = (id: Id, depth: number): Id | null => {
    if (depth > 10) return null;
    for (const c of w.figures[id].childIds) {
      const cf = w.figures[c];
      if (cf.sex !== "M" || cf.houseId !== houseId) continue;
      if (!excl.includes(c) && w.isActive(c)) return c;
      const r = down(c, depth + 1);
      if (r !== null) return r;
    }
    return null;
  };
  let cur: Id | null = root;
  for (let g = 0; cur !== null && g < 10; g++) {
    const r = down(cur, 0);
    if (r !== null) return r;
    const fa: Id | null = w.figures[cur].fatherId;
    if (fa === null || w.figures[fa].houseId !== houseId) break;
    if (!excl.includes(fa) && w.isActive(fa)) return fa;
    cur = fa;
  }
  return null;
}

const SECRET_COVERS = ["a sudden fever", "a fall from his horse", "a bad dish of eels", "a hunting accident", "a wasting sickness"];

function plots(w: World, tick: Tick, ps: Id[]): void {
  const d = w.content.drama;
  const rng = w.rng("plot");
  for (const p of ps) {
    if (!w.isActive(p)) continue;
    const tr = w.figures[p].traits;
    if (tr.ambition < 30 || tr.honesty > 0) continue;
    const ppm = Math.trunc((d.plotPpmPerMonth * (tr.ambition - tr.honesty)) / 100);
    if (!rng.chance(ppm)) continue;
    let target = plotTarget(w, p, tick);
    let motive = target ? w.titles[target[1]].name : "";
    if (!target) {
      // Otherwise: do away with a rival.
      const rivals: Id[] = [];
      for (const key of w.rivalries.keys()) {
        const [x, y] = key.split(":").map(Number);
        if (x === p && w.isActive(y)) rivals.push(y);
        if (y === p && w.isActive(x)) rivals.push(x);
      }
      if (rivals.length === 0) continue;
      const r = rng.pick(rivals);
      target = [r, -1];
      motive = `his rivalry with ${w.figures[r].givenName}`;
    }
    const [victim, titleId] = target;
    if (!w.isActive(victim)) continue;
    const place = w.state[victim].settlementId;
    w.markDrama(tick, p, victim);
    if (rng.int(100) >= d.plotSuccessPct) {
      // Discovered.
      const ev = w.addEvent({
        tick,
        type: "plot",
        place,
        participants: [
          { kind: "figure", id: p, role: "plotter" },
          { kind: "figure", id: victim, role: "target" },
        ],
        causes: titleId < 0 ? [w.rivalries.get(w.pairKey(p, victim)) ?? -1].filter((x) => x >= 0) : [],
        data: { title: motive },
      });
      w.addGrudge(victim, { target: p, causeEventId: ev.id, sinceTick: tick, victim: null });
      punish(w, tick, p, ev.id, place);
      continue;
    }
    const secret = rng.int(100) < d.plotSecretPct;
    const ev = w.addEvent({
      tick,
      type: "murder",
      place,
      participants: [
        { kind: "figure", id: p, role: "murderer" },
        { kind: "figure", id: victim, role: "victim" },
      ],
      causes: titleId < 0 ? [w.rivalries.get(w.pairKey(p, victim)) ?? -1].filter((x) => x >= 0) : [],
      data: { motive, secret: secret ? 1 : 0, method: secret ? rng.pick(SECRET_COVERS) : "openly" },
    });
    const deathId = killBy(w, tick, victim, p, "murdered", ev.id, secret ? { apparent: String(ev.data!.method) } : undefined);
    if (deathId === null) continue;
    if (secret) {
      addSecret(w, tick, "murder", p, victim, null, ev.id);
      if (rng.int(100) < d.suspicionPct)
        w.pendingAccusations.push({ atTick: tick + rng.range(1, 36), murderEventId: ev.id, victim, killer: p });
    } else {
      grudgeFromKilling(w, tick, victim, p, deathId);
      punish(w, tick, p, ev.id, place);
    }
  }
}

/** The liege of the place may execute (or the culprit flees into exile). */
export function punish(w: World, tick: Tick, culprit: Id, causeEventId: Id, place: Id): void {
  if (!w.isActive(culprit)) return;
  const rng = w.rng("justice");
  const realm = realmOf(w, place);
  const king = realm !== null ? holderOf(w, realm) : null;
  if (king === null || king === culprit) return;
  if (rng.int(100) < w.content.drama.executionPct) {
    const ev = w.addEvent({
      tick,
      type: "execution",
      place,
      participants: [
        { kind: "figure", id: culprit, role: "condemned" },
        { kind: "figure", id: king, role: "judge" },
      ],
      causes: [causeEventId],
    });
    w.markDrama(tick, king);
    const before = w.events.length;
    die(w, tick, culprit, "executed", [ev.id], { by: "the king's justice", killer: king });
    if (w.events.length > before) grudgeFromKilling(w, tick, culprit, king, before);
  } else {
    w.fade(tick, culprit, "exiled", [causeEventId]);
    onExile(w, tick, culprit, causeEventId);
  }
}

/** The wicked stepmother, the scheming mother: she clears her son's path to a title by poison. */
function motherPlots(w: World, tick: Tick): void {
  const rng = w.rng("mother-plot");
  for (const t of w.titles) {
    const holder = holderOf(w, t.id);
    if (holder === null) continue;
    const wife = w.state[holder].spouseId;
    if (wife === null || w.figures[wife].sex !== "F") continue;
    const tr = w.figures[wife].traits;
    if (tr.ambition < 40 || tr.honesty > -10) continue;
    if (!rng.chance(Math.trunc((w.content.women.motherPlotPpmPerMonth * (tr.ambition - tr.honesty)) / 150))) continue;
    const heir1 = successor(w, holder, holder);
    if (heir1 === null || w.figures[heir1].motherId === wife) continue; // her own son is already first
    const next = successorExcluding(w, holder, [holder, heir1]);
    if (next === null || w.figures[next].motherId !== wife) continue;
    const secret = rng.int(100) < 80;
    const ev = w.addEvent({
      tick,
      type: "murder",
      place: w.state[heir1].settlementId,
      participants: [
        { kind: "figure", id: wife, role: "murderer" },
        { kind: "figure", id: heir1, role: "victim" },
      ],
      causes: [],
      data: { motive: `her son's claim to the ${t.name}`, secret: secret ? 1 : 0, method: secret ? "a sudden fever" : "poison" },
    });
    w.markDrama(tick, wife, heir1);
    const deathId = killBy(w, tick, heir1, wife, "murdered", ev.id, secret ? { apparent: "a sudden fever" } : undefined);
    if (deathId === null) continue;
    if (secret) {
      addSecret(w, tick, "murder", wife, heir1, null, ev.id);
      if (rng.int(100) < w.content.drama.suspicionPct) w.pendingAccusations.push({ atTick: tick + rng.range(1, 36), murderEventId: ev.id, victim: heir1, killer: wife });
    } else grudgeFromKilling(w, tick, heir1, wife, deathId);
  }
}

function onExile(w: World, tick: Tick, id: Id, cause: Id): void {
  leftRecord(w, tick, id, cause);
}

function accusations(w: World, tick: Tick): void {
  if (w.pendingAccusations.length === 0) return;
  const d = w.content.drama;
  const rng = w.rng("accusation");
  const due = w.pendingAccusations.filter((a) => a.atTick <= tick);
  w.pendingAccusations = w.pendingAccusations.filter((a) => a.atTick > tick);
  for (const a of due) {
    const accusers = avengers(w, a.victim, tick);
    if (accusers.length === 0) continue;
    let accused = a.killer;
    if (rng.int(100) >= d.accusationTruePct) {
      // Suspicion falls on an enemy of the victim, or on a stranger in the household's orbit.
      const enemies: Id[] = [];
      for (const [key] of w.rivalries) {
        const [x, y] = key.split(":").map(Number);
        if (x === a.victim && w.isActive(y)) enemies.push(y);
        if (y === a.victim && w.isActive(x)) enemies.push(x);
      }
      if (enemies.length) accused = rng.pick(enemies);
      else {
        const sid = w.figures[a.victim].birthSettlementId;
        const pool = w.active.filter(
          (id) => isAdultMale(w, id, tick) && w.state[id].settlementId === sid && w.figures[id].houseId !== w.figures[a.victim].houseId,
        );
        if (pool.length) accused = rng.pick(pool);
      }
    }
    if (!w.isActive(accused)) continue;
    // A bold widow speaks for her murdered husband herself.
    const widow = accusers.find((x) => w.figures[x].sex === "F" && w.figures[a.victim].spouseIds.includes(x) && w.figures[x].traits.boldness > 0);
    const accuser = widow ?? accusers[0];
    const ev = w.addEvent({
      tick,
      type: "accusation",
      place: w.state[accuser].settlementId,
      participants: [
        { kind: "figure", id: accuser, role: "accuser" },
        { kind: "figure", id: accused, role: "accused" },
        { kind: "figure", id: a.victim, role: "victim" },
      ],
      causes: [a.murderEventId],
      data: { true: accused === a.killer ? 1 : 0 },
    });
    if (accused === a.killer) secretOut(w, a.murderEventId, tick, accuser);
    w.markDrama(tick, accuser, accused);
    for (const k of accusers) {
      if (w.figures[k].traits.vengefulness > -20) w.addGrudge(k, { target: accused, causeEventId: ev.id, sinceTick: tick, victim: a.victim });
    }
  }
}

function vengeance(w: World, tick: Tick): void {
  const d = w.content.drama;
  const rng = w.rng("vengeance");
  const holders = [...w.grudges.keys()].sort((a, b) => a - b);
  for (const h of holders) {
    if (!w.isActive(h)) {
      w.grudges.delete(h);
      continue;
    }
    const list = w.grudges.get(h)!;
    const f = w.figures[h];
    if (f.sex === "F" && f.traits.vengefulness > 60 && f.traits.boldness > 0 && w.ageYears(f, tick) >= 16 && tick % TICKS_PER_YEAR === 6) {
      // Some women do not wait for a son: poison.
      const g = list.find((x) => w.isActive(x.target));
      if (g && rng.int(100) < w.content.women.poisonVengeancePct) {
        const ok = rng.int(100) < 50;
        const ev = w.addEvent({
          tick,
          type: "vengeance",
          place: w.state[g.target].settlementId,
          participants: [
            { kind: "figure", id: h, role: "avenger" },
            { kind: "figure", id: g.target, role: "target" },
            ...(g.victim !== null ? [{ kind: "figure" as const, id: g.victim, role: "avenged" }] : []),
          ],
          causes: [g.causeEventId],
          data: { outcome: ok ? "killed" : "failed", method: "poison", secret: 1 },
        });
        w.markDrama(tick, h, g.target);
        list.splice(list.indexOf(g), 1);
        if (ok) {
          killBy(w, tick, g.target, h, "murdered", ev.id, { apparent: rng.pick(SECRET_COVERS) });
          addSecret(w, tick, "murder", h, g.target, null, ev.id);
        }
        continue;
      }
    }
    if (f.sex === "F") {
      // A mother raises her sons to avenge: once a son is grown, the grudge is his.
      if (tick % TICKS_PER_YEAR === 0) {
        const son = f.childIds.find((c) => isAdultMale(w, c, tick) && w.figures[c].traits.vengefulness > -40);
        if (son !== undefined) {
          for (const g of list) if (w.isActive(g.target) && g.target !== son) w.addGrudge(son, { ...g, sinceTick: tick });
          w.markDrama(tick, son);
          w.grudges.delete(h);
        }
      }
      continue;
    }
    if (w.ageYears(f, tick) < ADULT) continue; // boys wait
    for (const g of list.slice()) {
      if (!w.isActive(g.target)) {
        // Blood feud: very vengeful men turn on the culprit's son or house head.
        const tf = w.figures[g.target];
        const heirOfTarget = tf.childIds.find((c) => isAdultMale(w, c, tick)) ?? w.currentHead(tf.houseId);
        list.splice(list.indexOf(g), 1);
        if (f.traits.vengefulness > 60 && heirOfTarget !== null && heirOfTarget !== h && rng.int(100) < 50)
          list.push({ ...g, target: heirOfTarget });
        continue;
      }
      const tr = f.traits;
      const ppm = Math.trunc((d.vengeancePpmPerMonth * (100 + tr.vengefulness) * (100 + tr.boldness)) / 40000);
      if (!rng.chance(ppm)) continue;
      const roll = rng.int(100);
      const outcome = roll < d.vengeanceKillPct ? "killed" : roll < d.vengeanceKillPct + d.vengeanceAttackerDiesPct ? "attacker_died" : "failed";
      const ev = w.addEvent({
        tick,
        type: "vengeance",
        place: w.state[g.target].settlementId,
        participants: [
          { kind: "figure", id: h, role: "avenger" },
          { kind: "figure", id: g.target, role: "target" },
          ...(g.victim !== null ? [{ kind: "figure" as const, id: g.victim, role: "avenged" }] : []),
        ],
        causes: [g.causeEventId],
        data: { outcome },
      });
      w.markDrama(tick, h, g.target);
      list.splice(list.indexOf(g), 1);
      if (outcome === "killed") {
        const deathId = killBy(w, tick, g.target, h, "slain", ev.id, { by: "vengeance" });
        if (deathId !== null) {
          grudgeFromKilling(w, tick, g.target, h, deathId);
          noteFeudKill(w, tick, h, g.target, deathId);
        }
      } else if (outcome === "attacker_died") {
        const deathId = killBy(w, tick, h, g.target, "slain", ev.id, { by: "defending himself" });
        if (deathId !== null) {
          grudgeFromKilling(w, tick, h, g.target, deathId);
          noteFeudKill(w, tick, g.target, h, deathId);
        }
        break;
      } else {
        // A failed attempt deepens the quarrel: the target now holds a grudge too.
        w.addGrudge(g.target, { target: h, causeEventId: ev.id, sinceTick: tick, victim: null });
        list.push(g); // tries again later
      }
    }
  }
}

/** When a grudge holder dies with grudges unsettled, a son may inherit them. */
export function inheritGrudges(w: World, tick: Tick, dead: Id): void {
  const list = w.grudges.get(dead);
  if (!list || list.length === 0) return;
  w.grudges.delete(dead);
  const rng = w.rng("grudges");
  const sons = w.figures[dead].childIds.filter((c) => w.isActive(c) && w.figures[c].sex === "M");
  if (sons.length === 0) return;
  const heir = sons[0];
  for (const g of list) {
    if (w.isActive(g.target) && rng.int(100) < w.content.drama.grudgeInheritPct && w.figures[heir].traits.vengefulness > -40) {
      w.addGrudge(heir, g);
    }
  }
}

function expireGrudges(w: World, tick: Tick, maxAge: number): void {
  for (const [h, list] of w.grudges) {
    const kept = list.filter((g) => tick - g.sinceTick < maxAge);
    if (kept.length) w.grudges.set(h, kept);
    else w.grudges.delete(h);
  }
}

/** Feuding houses may make peace by marrying their children. */
function reconciliations(w: World, tick: Tick): void {
  const d = w.content.drama;
  const rng = w.rng("reconciliation");
  for (const [key, feud] of [...w.feuds.entries()]) {
    const [ha, hb] = key.split(":").map(Number);
    const a = w.currentHead(ha);
    const b = w.currentHead(hb);
    if (a === null || b === null) {
      w.feuds.delete(key);
      continue;
    }
    // Long quiet feuds die out on their own.
    if (tick - feud.lastKillTick > 40 * TICKS_PER_YEAR) {
      w.feuds.delete(key);
      continue;
    }
    const meek = 200 - w.figures[a].traits.vengefulness - w.figures[b].traits.vengefulness; // 0..400
    // A forgiving wife or mother of either head may broker the peace (and doubles its chances).
    const women = [a, b].flatMap((x) => [w.state[x].spouseId, w.figures[x].motherId]).filter((x): x is Id => x !== null && w.isActive(x) && w.figures[x].traits.vengefulness < -20);
    const peacemaker = women.length ? women.sort((x, y) => w.figures[x].traits.vengefulness - w.figures[y].traits.vengefulness)[0] : null;
    if (rng.int(100 * 400) >= d.reconciliationPctPerYear * meek * (peacemaker !== null ? 2 : 1)) continue;
    // Find an unmarried son of one and daughter of the other.
    // Any unmarried young member of each house will do.
    const kids = (head: Id, sex: "M" | "F") =>
      w.active.filter((c) => {
        const cf = w.figures[c];
        const age = w.ageYears(cf, tick);
        return (
          cf.houseId === w.figures[head].houseId &&
          w.canMarry(c, tick) &&
          cf.sex === sex &&
          age >= 14 &&
          age <= 30
        );
      });
    let groom: Id | undefined;
    let bride: Id | undefined;
    for (const [x, y] of [[a, b], [b, a]]) {
      for (const g of kids(x, "M")) {
        const br = kids(y, "F").find((c) => !w.related(g, c));
        if (br !== undefined) {
          groom = g;
          bride = br;
          break;
        }
      }
      if (groom !== undefined) break;
    }
    if (groom === undefined || bride === undefined) continue;
    const marriageId = wed(w, tick, groom, bride, [feud.eventId], { reconciliation: 1 });
    w.addEvent({
      tick,
      type: "reconciliation",
      place: w.state[groom].settlementId,
      participants: [
        { kind: "house", id: ha, role: "house" },
        { kind: "house", id: hb, role: "house" },
        { kind: "figure", id: groom, role: "groom" },
        { kind: "figure", id: bride, role: "bride" },
        ...(peacemaker !== null ? [{ kind: "figure" as const, id: peacemaker, role: "peacemaker" }] : []),
      ],
      causes: [feud.eventId, marriageId],
    });
    w.markDrama(tick, a, b, groom, bride, ...(peacemaker !== null ? [peacemaker] : []));
    // Grudges between the two houses are laid to rest.
    for (const [h, list] of w.grudges) {
      const hh = w.figures[h].houseId;
      if (hh !== ha && hh !== hb) continue;
      const kept = list.filter((g) => {
        const th = w.figures[g.target].houseId;
        return !((hh === ha && th === hb) || (hh === hb && th === ha));
      });
      if (kept.length) w.grudges.set(h, kept);
      else w.grudges.delete(h);
    }
    w.feuds.delete(key);
  }
}

export { relation };
