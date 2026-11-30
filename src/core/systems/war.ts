// Wars between neighboring realms: declaration (ambition, grudges between
// rulers, lost lands), battles at border lordships, conquest (the lordship
// changes realm; its lord submits, flees or is replaced), peace.

import { Id, TICKS_PER_YEAR, Tick } from "../types";
import { World } from "../world";
import { die } from "./demography";
import { onBattleWon } from "./artifacts";
import { legendOnBattle } from "./legends";
import { battlefieldFor, slightCastle } from "./sites";
import { hasClaim } from "./politics";
import { holderOf, realmOf, setTitleHolder } from "./titles";

export interface War {
  eventId: Id;
  attacker: Id; // realm title id
  defender: Id;
  startTick: Tick;
  endTick: Tick; // planned end (exhaustion)
  battles: number;
  conquests: number;
}

const wars: WeakMap<World, War[]> = new WeakMap();
const lostLands: WeakMap<World, Map<Id, Id>> = new WeakMap(); // lordship → realm that lost it
const battleCount: WeakMap<World, Map<Id, number>> = new WeakMap(); // battles fought at each settlement

function warsOf(w: World): War[] {
  let list = wars.get(w);
  if (!list) wars.set(w, (list = []));
  return list;
}

function realms(w: World): Id[] {
  return w.titles.filter((t) => t.kind === "realm").map((t) => t.id);
}

function lordshipsOf(w: World, realm: Id): Id[] {
  return w.titles.filter((t) => t.kind === "lordship" && realmOf(w, t.id) === realm).map((t) => t.id);
}

/** Lordships of `defender` adjacent (by route) to lordships of `attacker`. */
function borderTargets(w: World, attacker: Id, defender: Id): Id[] {
  const out = new Set<Id>();
  for (const l of lordshipsOf(w, defender)) {
    for (const nb of w.neighbors[w.titles[l].seat]) if (realmOf(w, nb.to) === attacker) out.add(l);
  }
  return [...out].sort((a, b) => a - b);
}

function strength(w: World, realm: Id): number {
  return lordshipsOf(w, realm).reduce((a, l) => a + w.bgPop[w.titles[l].seat], 0);
}

export function warSystem(w: World, tick: Tick): void {
  const list = warsOf(w);
  for (const war of list.slice()) monthOfWar(w, tick, war);
  if (tick % TICKS_PER_YEAR === 0) declarations(w, tick);
}

function atWar(w: World, a: Id, b: Id): boolean {
  return warsOf(w).some((x) => (x.attacker === a && x.defender === b) || (x.attacker === b && x.defender === a));
}

function declarations(w: World, tick: Tick): void {
  const rng = w.rng("war");
  const d = w.content.drama;
  const rs = realms(w);
  for (const a of rs) {
    const king = holderOf(w, a);
    if (king === null || lordshipsOf(w, a).length === 0) continue;
    if (warsOf(w).some((x) => x.attacker === a || x.defender === a)) continue;
    const tr = w.figures[king].traits;
    // War odds are per realm, not per neighbor: a realm with many neighbors is not more warlike.
    const neighbors = rs.filter((b) => b !== a && borderTargets(w, a, b).length > 0).length;
    for (const b of rs) {
      if (a === b || atWar(w, a, b) || w.alliances.has(w.pairKey(a, b))) continue;
      const targets = borderTargets(w, a, b);
      if (targets.length === 0) continue;
      const enemy = holderOf(w, b);
      let motive = "ambition";
      let ppm = Math.trunc((d.warPpmPerYear * Math.max(0, 50 + tr.ambition + Math.trunc(tr.boldness / 2))) / 100);
      // Grudge between kings, or lands lost to this realm, make war far likelier.
      const grudge = enemy !== null && (w.grudges.get(king) ?? []).some((g) => g.target === enemy);
      const lost = [...(lostLands.get(w) ?? new Map()).entries()].some(([l, r]) => r === a && realmOf(w, l) === b);
      if (hasClaim(w, king, b) && enemy !== king) {
        ppm *= 3;
        motive = `his claim to the crown of ${w.settlements[w.titles[b].seat].name}`;
      } else if (grudge) {
        ppm *= 4;
        motive = "a grudge between the kings";
      } else if (lost) {
        ppm *= 3;
        motive = "the recovery of lost lands";
      }
      // Kings war more readily on other peoples.
      if (enemy !== null && w.figures[enemy].culture !== w.figures[king].culture) ppm = Math.trunc((ppm * 13) / 10);
      // Weakness invites attack.
      if (strength(w, b) * 3 < strength(w, a) * 2) ppm = Math.trunc((ppm * 3) / 2);
      ppm = Math.trunc(ppm / Math.max(1, neighbors));
      if (!rng.chance(ppm)) continue;
      const ev = w.addEvent({
        tick,
        type: "war",
        place: w.titles[b].seat,
        participants: [
          { kind: "figure", id: king, role: "aggressor" },
          ...(enemy !== null ? [{ kind: "figure" as const, id: enemy, role: "defender" }] : []),
        ],
        causes: [],
        data: { attacker: w.titles[a].name, defender: w.titles[b].name, motive },
      });
      w.markDrama(tick, king, ...(enemy !== null ? [enemy] : []));
      warsOf(w).push({
        eventId: ev.id,
        attacker: a,
        defender: b,
        startTick: tick,
        endTick: tick + rng.range(2, 9) * TICKS_PER_YEAR,
        battles: 0,
        conquests: 0,
      });
      break;
    }
  }
}

/** Fighting men of a realm near a place: adult men (16–55) of houses whose head lives in the realm. */
function levy(w: World, realm: Id, near: Id, tick: Tick, max: number): Id[] {
  const zone = new Set([near, ...w.neighbors[near].map((n) => n.to)]);
  const pool: Id[] = [];
  for (const id of w.active) {
    if (!w.isActive(id)) continue;
    const f = w.figures[id];
    const age = w.ageYears(f, tick);
    if (f.sex !== "M" || age < 16 || age > 55) continue;
    const s = w.state[id].settlementId;
    if (realmOf(w, s) !== realm) continue;
    if (!zone.has(s) && !(w.titlesOf.get(id) ?? []).length) continue;
    pool.push(id);
  }
  const rng = w.rng("levy");
  const out: Id[] = [];
  while (out.length < max && pool.length > 0) out.push(pool.splice(rng.int(pool.length), 1)[0]);
  return out.sort((a, b) => a - b);
}

function monthOfWar(w: World, tick: Tick, war: War): void {
  const d = w.content.drama;
  const rng = w.rng("battle");
  const attackerKing = holderOf(w, war.attacker);
  if (tick >= war.endTick || attackerKing === null || lordshipsOf(w, war.defender).length === 0) {
    endWar(w, tick, war);
    return;
  }
  if (!rng.chance(d.battlePpmPerMonth)) return;
  const targets = borderTargets(w, war.attacker, war.defender);
  if (targets.length === 0) {
    endWar(w, tick, war);
    return;
  }
  const target = rng.pick(targets);
  const seat = w.titles[target].seat;
  const att = levy(w, war.attacker, w.neighbors[seat].find((n) => realmOf(w, n.to) === war.attacker)?.to ?? seat, tick, 8);
  const def = levy(w, war.defender, seat, tick, 8);
  const sa = strength(w, war.attacker) + rng.int(Math.max(1, strength(w, war.attacker)));
  const sd = Math.trunc((strength(w, war.defender) * 13) / 10) + rng.int(Math.max(1, strength(w, war.defender))); // defenders' advantage
  const attackerWon = sa > sd;
  const lord = holderOf(w, target);
  const nth = (battleCount.get(w)?.get(seat) ?? 0) + 1;
  if (!battleCount.get(w)) battleCount.set(w, new Map());
  battleCount.get(w)!.set(seat, nth);
  const ORD = ["", "", "Second ", "Third ", "Fourth ", "Fifth ", "Sixth ", "Seventh "];
  const battleName = `${ORD[nth] ?? `${nth}th `}Battle of ${w.settlements[seat].name}`;
  const ev = w.addEvent({
    tick,
    type: "battle",
    place: seat,
    participants: [
      ...att.map((id) => ({ kind: "figure" as const, id, role: "attacker" })),
      ...def.map((id) => ({ kind: "figure" as const, id, role: "defender" })),
    ],
    causes: [war.eventId],
    data: { name: battleName, victor: attackerWon ? w.titles[war.attacker].name : w.titles[war.defender].name },
  });
  war.battles++;
  ev.data!.siteId = battlefieldFor(w, tick, seat, ev.id);
  w.markDrama(tick, ...att, ...def);
  for (const id of [...att, ...def]) {
    const losing = attackerWon ? def.includes(id) : att.includes(id);
    if (rng.int(100) < (losing ? d.battleDeathPctLoser : d.battleDeathPctWinner)) die(w, tick, id, "battle", [ev.id], { battle: String(ev.data!.name) });
  }
  onBattleWon(w, tick, ev.id, attackerWon ? att : def);
  const fallen = w.events.filter((x, i) => i > ev.id && x.type === "death" && x.causes[0] === ev.id).length;
  legendOnBattle(w, tick, ev.id, fallen, seat);
  if (attackerWon && rng.int(100) < d.conquestPct) conquer(w, tick, war, target, ev.id, lord);
}

function conquer(w: World, tick: Tick, war: War, lordship: Id, battleId: Id, formerLord: Id | null): void {
  const rng = w.rng("conquest");
  const t = w.titles[lordship];
  t.lieges.push({ realmId: war.attacker, fromTick: tick });
  let ll = lostLands.get(w);
  if (!ll) lostLands.set(w, (ll = new Map()));
  ll.set(lordship, war.defender);
  war.conquests++;
  const king = holderOf(w, war.attacker)!;
  let fate = "submitted";
  if (formerLord !== null && w.isActive(formerLord) && rng.int(100) < 50) {
    // The conqueror gives the lordship to one of his own men.
    const sons = w.figures[king].childIds.filter((c) => w.isActive(c) && w.figures[c].sex === "M" && w.ageYears(w.figures[c], tick) >= 16);
    const newLord = sons.length > 1 ? sons[1] : king;
    setTitleHolder(w, lordship, newLord, tick, "conquest");
    fate = "dispossessed";
    w.addGrudge(formerLord, { target: king, causeEventId: battleId, sinceTick: tick, victim: null });
  }
  const conquestEv = w.addEvent({
    tick,
    type: "conquest",
    place: t.seat,
    participants: [
      { kind: "figure", id: king, role: "conqueror" },
      ...(formerLord !== null ? [{ kind: "figure" as const, id: formerLord, role: "former_lord" }] : []),
    ],
    causes: [battleId],
    data: { title: t.name, from: w.titles[war.defender].name, to: w.titles[war.attacker].name, fate },
  });
  slightCastle(w, tick, t.seat, conquestEv.id);
  // Taking the enemy's capital takes his crown.
  if (w.content.politics.seatConquestTakesCrown && t.seat === w.titles[war.defender].seat) {
    const oldKing = holderOf(w, war.defender);
    if (oldKing !== null && oldKing !== king) {
      setTitleHolder(w, war.defender, king, tick, "conquest");
      w.addEvent({
        tick,
        type: "deposition",
        place: t.seat,
        participants: [
          { kind: "figure", id: oldKing, role: "deposed" },
          { kind: "figure", id: king, role: "new_king" },
        ],
        causes: [conquestEv.id],
        data: { realm: w.titles[war.defender].name, fate: "lost his crown", conquest: 1 },
      });
      w.addGrudge(oldKing, { target: king, causeEventId: conquestEv.id, sinceTick: tick, victim: null });
    }
  }
}

function endWar(w: World, tick: Tick, war: War): void {
  const list = warsOf(w);
  list.splice(list.indexOf(war), 1);
  const a = holderOf(w, war.attacker);
  const b = holderOf(w, war.defender);
  w.addEvent({
    tick,
    type: "peace",
    place: w.titles[war.defender].seat,
    participants: [
      ...(a !== null ? [{ kind: "figure" as const, id: a, role: "party" }] : []),
      ...(b !== null ? [{ kind: "figure" as const, id: b, role: "party" }] : []),
    ],
    causes: [war.eventId],
    data: { attacker: w.titles[war.attacker].name, defender: w.titles[war.defender].name, battles: war.battles, conquests: war.conquests },
  });
}
