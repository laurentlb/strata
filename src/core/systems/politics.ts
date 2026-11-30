// Politics inside and between realms:
// - loyalty of each lord to his king (kinship, friendship, grudges, ambition,
//   a usurper or child king on the throne, a claim of his own);
// - rebellions of the discontented: the king may be deposed, the rebels may
//   proclaim a new kingdom, or the rising is crushed and lands confiscated;
// - royal marriages that bind two realms in alliance (and later give claims).

import { Id, TICKS_PER_YEAR, Tick } from "../types";
import { World } from "../world";
import { die } from "./demography";
import { leftRecord } from "./houses";
import { bury, battlefieldFor } from "./sites";
import { onBattleWon } from "./artifacts";
import { householdOf, tierIndex } from "./economy";
import { routeDistance } from "./geography";
import { grantee, holderOf, realmOf, setTitleHolder } from "./titles";

type WedFn = (a: Id, b: Id, causes: Id[], data: Record<string, number>) => Id;

function realmIds(w: World): Id[] {
  return w.titles.filter((t) => t.kind === "realm").map((t) => t.id);
}

function lordshipsOf(w: World, realm: Id): Id[] {
  return w.titles.filter((t) => t.kind === "lordship" && realmOf(w, t.id) === realm).map((t) => t.id);
}

/** Did a mother or maternal grandfather of `id` hold `realm`? (claims through blood) */
export function hasClaim(w: World, id: Id, realm: Id): boolean {
  const holders = new Set(w.titles[realm].holders.map((h) => h.figureId));
  const mother = w.figures[id].motherId;
  if (mother === null) return false;
  if (holders.has(mother)) return true;
  const mf = w.figures[mother].fatherId;
  return mf !== null && holders.has(mf);
}

function howKingGotIt(w: World, realm: Id): string {
  const hs = w.titles[realm].holders;
  return hs.length ? hs[hs.length - 1].how : "founding";
}

export function loyalty(w: World, lord: Id, king: Id, realm: Id, tick: Tick): number {
  const f = w.figures[lord];
  let s = 10;
  if (f.houseId === w.figures[king].houseId) s += 40;
  else if (w.related(lord, king)) s += 20;
  if ((w.grudges.get(lord) ?? []).some((g) => g.target === king)) s -= 60;
  if (w.friendsOf(lord).includes(king)) s += 30;
  s -= Math.trunc(f.traits.ambition / 2);
  s += Math.trunc(f.traits.honesty / 5);
  // A greedy king taxes hard; a king who hoards lordships leaves less for his vassals.
  const kt = w.figures[king].traits;
  s -= Math.max(0, Math.trunc(kt.greed / 4));
  const hoard = (w.titlesOf.get(king) ?? []).filter((t) => w.titles[t].kind === "lordship").length;
  s -= Math.max(0, hoard - 2) * 4;
  // Far from court, far from the king's eye.
  const seatOfLord = w.state[lord].settlementId;
  const d = routeDistance(w, seatOfLord, w.titles[realm].seat);
  if (d !== Infinity) s -= Math.min(25, Math.trunc(d / 40));
  // A lord of another people than his king.
  if (f.culture !== w.figures[king].culture) s -= 20;
  // A rich vassal needs his king less.
  if (tierIndex(w, householdOf(w, lord)) >= 4) s -= 10;
  if (["usurpation", "rebellion", "conquest"].includes(howKingGotIt(w, realm))) s -= 15;
  if (w.ageYears(w.figures[king], tick) < 16) s -= 15;
  if (hasClaim(w, lord, realm)) s -= 25;
  return s;
}

export function politics(w: World, tick: Tick, wed: WedFn): void {
  for (const [realm, r] of [...w.rebellions.entries()]) monthOfRebellion(w, tick, realm, r);
  if (tick % TICKS_PER_YEAR !== 0) return;
  // Regencies end at majority; alliances end with their kings.
  for (const [ward, r] of [...w.regents.entries()]) if (tick >= r.untilTick || !w.isActive(ward)) w.regents.delete(ward);
  for (const [key, evId] of [...w.alliances.entries()]) {
    const kings = w.events[evId].participants.filter((p) => p.role === "king").map((p) => p.id);
    if (kings.some((k) => !w.isActive(k) || !(w.titlesOf.get(k) ?? []).some((t) => w.titles[t].kind === "realm"))) w.alliances.delete(key);
  }
  rebellions(w, tick);
  alliances(w, tick, wed);
  royalGrants(w, tick);
}

/** A king does not keep many lordships for himself: he grants the extras to sons, kin or loyal lords. */
function royalGrants(w: World, tick: Tick): void {
  const rng = w.rng("royal-grants");
  for (const realm of realmIds(w)) {
    const king = holderOf(w, realm);
    if (king === null) continue;
    const held = (w.titlesOf.get(king) ?? []).filter((t) => w.titles[t].kind === "lordship" && t !== w.titles[realm].seat).sort((a, b) => a - b);
    if (held.length <= 2 || rng.int(100) >= 40) continue;
    const l = held[held.length - 1];
    const sons = w.figures[king].childIds.filter((c) => w.isActive(c) && w.figures[c].sex === "M" && w.ageYears(w.figures[c], tick) >= 16 && !(w.titlesOf.get(c) ?? []).length);
    const to = sons.length > 1 ? sons[1] : grantee(w, tick, l, king);
    if (to === null || to === king) continue;
    setTitleHolder(w, l, to, tick, "grant");
    w.addEvent({
      tick,
      type: "title",
      place: w.titles[l].seat,
      participants: [
        { kind: "figure", id: to, role: "holder" },
        { kind: "figure", id: king, role: "predecessor" },
      ],
      causes: [],
      data: { title: w.titles[l].name, titleId: l, how: "grant" },
    });
    w.markDrama(tick, to);
  }
}

// ---- rebellions ----

function rebellions(w: World, tick: Tick): void {
  const pc = w.content.politics;
  const rng = w.rng("rebellion");
  for (const realm of realmIds(w)) {
    if (w.rebellions.has(realm)) continue;
    const king = holderOf(w, realm);
    if (king === null) continue;
    const lordships = lordshipsOf(w, realm);
    if (lordships.length < 3) continue;
    const lords = new Map<Id, Id[]>(); // lord → lordships
    for (const l of lordships) {
      const h = holderOf(w, l);
      if (h === null || h === king) continue;
      lords.set(h, [...(lords.get(h) ?? []), l]);
    }
    const discontented = [...lords.keys()].filter((l) => loyalty(w, l, king, realm, tick) < pc.discontentThreshold).sort((a, b) => a - b);
    if (discontented.length === 0) continue;
    const leader = discontented.slice().sort((a, b) => w.figures[b].traits.ambition - w.figures[a].traits.ambition || a - b)[0];
    const lt = w.figures[leader].traits;
    if (lt.ambition < 20 || w.ageYears(w.figures[leader], tick) < 16) continue;
    const ppm = Math.trunc((pc.rebellionPpmPerYear * discontented.length * (100 + lt.boldness)) / 200);
    if (!rng.chance(ppm)) continue;
    const rebelLordships = discontented.flatMap((l) => lords.get(l)!);
    if (rebelLordships.length >= lordships.length) continue;
    const grudge = (w.grudges.get(leader) ?? []).find((g) => g.target === king);
    const ev = w.addEvent({
      tick,
      type: "rebellion",
      place: w.titles[rebelLordships[0]].seat,
      participants: [
        { kind: "figure", id: leader, role: "leader" },
        ...discontented.filter((x) => x !== leader).map((x) => ({ kind: "figure" as const, id: x, role: "rebel" })),
        { kind: "figure", id: king, role: "king" },
      ],
      causes: grudge ? [grudge.causeEventId] : [],
      data: { realm: w.titles[realm].name, lordships: rebelLordships.length, of: lordships.length },
    });
    w.markDrama(tick, leader, king, ...discontented);
    w.rebellions.set(realm, {
      eventId: ev.id,
      leader,
      rebels: discontented,
      lordships: rebelLordships,
      untilTick: tick + rng.range(pc.rebellionMinYears, pc.rebellionMaxYears) * TICKS_PER_YEAR,
      rebelWins: 0,
      loyalWins: 0,
    });
  }
}

function levyFrom(w: World, settlements: Set<Id>, tick: Tick, max: number, rngName: string): Id[] {
  const pool: Id[] = [];
  for (const id of w.active) {
    if (!w.isActive(id)) continue;
    const f = w.figures[id];
    const age = w.ageYears(f, tick);
    if (f.sex !== "M" || age < 16 || age > 55 || f.office !== null) continue;
    if (settlements.has(w.state[id].settlementId)) pool.push(id);
  }
  const rng = w.rng(rngName);
  const out: Id[] = [];
  while (out.length < max && pool.length) out.push(pool.splice(rng.int(pool.length), 1)[0]);
  return out.sort((a, b) => a - b);
}

function monthOfRebellion(w: World, tick: Tick, realm: Id, r: NonNullable<ReturnType<World["rebellions"]["get"]>>): void {
  const king = holderOf(w, realm);
  if (king === null || !w.isActive(r.leader)) {
    endRebellion(w, tick, realm, r, false);
    return;
  }
  const rng = w.rng("rebel-battle");
  const d = w.content.drama;
  const rebelSeats = new Set(r.lordships.map((l) => w.titles[l].seat));
  const loyalSeats = new Set(lordshipsOf(w, realm).filter((l) => !r.lordships.includes(l)).map((l) => w.titles[l].seat));
  // Men and money: population, plus what the lords can pay for.
  const strength = (seats: Set<Id>) =>
    [...seats].reduce((a, s) => {
      const lord = holderOf(w, s);
      return a + w.bgPop[s] + (lord !== null ? Math.max(0, w.wealth.get(householdOf(w, lord)) ?? 0) : 0);
    }, 0);
  if (rng.chance(w.content.politics.rebelBattlePpmPerMonth)) {
    // Fight where a rebel lordship borders a loyal one, or at the rebels' first seat.
    let place = w.titles[r.lordships[0]].seat;
    for (const s of [...rebelSeats].sort((a, b) => a - b)) if (w.neighbors[s].some((n) => loyalSeats.has(n.to))) place = s;
    const rebels = levyFrom(w, rebelSeats, tick, 6, "levy-rebels");
    const loyal = levyFrom(w, loyalSeats, tick, 6, "levy-loyal");
    const sr = strength(rebelSeats) + rng.int(Math.max(1, strength(rebelSeats)));
    const sl = strength(loyalSeats) + rng.int(Math.max(1, strength(loyalSeats)));
    const rebelsWon = sr > sl;
    const ev = w.addEvent({
      tick,
      type: "battle",
      place,
      participants: [...rebels.map((id) => ({ kind: "figure" as const, id, role: "rebel" })), ...loyal.map((id) => ({ kind: "figure" as const, id, role: "loyalist" }))],
      causes: [r.eventId],
      data: { name: `Battle of ${w.settlements[place].name}`, victor: rebelsWon ? "the rebels" : "the king's men", rebellion: 1 },
    });
    ev.data!.siteId = battlefieldFor(w, tick, place, ev.id);
    if (rebelsWon) r.rebelWins++;
    else r.loyalWins++;
    onBattleWon(w, tick, ev.id, rebelsWon ? rebels : loyal);
    w.markDrama(tick, ...rebels, ...loyal);
    for (const id of [...rebels, ...loyal]) {
      const losing = rebelsWon ? loyal.includes(id) : rebels.includes(id);
      if (rng.int(100) < (losing ? d.battleDeathPctLoser : d.battleDeathPctWinner)) die(w, tick, id, "battle", [ev.id], { battle: String(ev.data!.name) });
    }
    if (!w.isActive(r.leader)) {
      endRebellion(w, tick, realm, r, false);
      return;
    }
  }
  if (tick < r.untilTick) return;
  const sr = strength(rebelSeats) * (1 + r.rebelWins);
  const sl = strength(loyalSeats) * (1 + r.loyalWins);
  endRebellion(w, tick, realm, r, rng.int(Math.max(1, sr + sl)) < sr);
}

function endRebellion(w: World, tick: Tick, realm: Id, r: NonNullable<ReturnType<World["rebellions"]["get"]>>, rebelsWon: boolean): void {
  w.rebellions.delete(realm);
  const pc = w.content.politics;
  const rng = w.rng("rebellion-end");
  const king = holderOf(w, realm);
  const leader = r.leader;
  if (rebelsWon && king !== null && w.isActive(leader)) {
    const claim = w.related(leader, king) || hasClaim(w, leader, realm);
    // Rebels of another people than the king want a kingdom of their own, not his crown.
    const foreign = w.figures[leader].culture !== w.figures[king].culture;
    if (claim || (!foreign && rng.int(100) < pc.depositionPct)) {
      // The king is overthrown.
      setTitleHolder(w, realm, leader, tick, "rebellion");
      const ev = w.addEvent({
        tick,
        type: "deposition",
        place: w.titles[realm].seat,
        participants: [
          { kind: "figure", id: king, role: "deposed" },
          { kind: "figure", id: leader, role: "new_king" },
        ],
        causes: [r.eventId],
        data: { realm: w.titles[realm].name, fate: "" },
      });
      w.markDrama(tick, leader, king);
      if (rng.int(100) < 50) {
        ev.data!.fate = "killed";
        die(w, tick, king, "slain", [ev.id], { killer: leader, by: "rebels" });
      } else {
        ev.data!.fate = "exiled";
        w.fade(tick, king, "exiled", [ev.id]);
        leftRecord(w, tick, king, ev.id);
      }
      for (const kin of w.figures[king].childIds) if (w.isActive(kin)) w.addGrudge(kin, { target: leader, causeEventId: ev.id, sinceTick: tick, victim: king });
      return;
    }
    // The rebels proclaim a kingdom of their own.
    const seat = w.titles[r.lordships.find((l) => holderOf(w, l) === leader) ?? r.lordships[0]].seat;
    const newRealm = w.titles.length;
    const base = `Kingdom of ${w.settlements[seat].name}`;
    const taken = w.titles.filter((x) => x.kind === "realm" && x.name.endsWith(base)).length;
    w.titles.push({
      id: newRealm,
      name: taken ? `${["", "Second", "Third", "Fourth", "Fifth"][taken] ?? "New"} ${base}` : base,
      kind: "realm",
      seat,
      holders: [],
      lieges: [],
      law: w.content.cultures[w.settlementCulture[seat]]?.law ?? "agnatic",
      foundedTick: tick,
    });
    setTitleHolder(w, newRealm, leader, tick, "independence");
    for (const l of r.lordships) w.titles[l].lieges.push({ realmId: newRealm, fromTick: tick });
    w.addEvent({
      tick,
      type: "independence",
      place: seat,
      participants: [
        { kind: "figure", id: leader, role: "new_king" },
        { kind: "figure", id: king, role: "former_king" },
      ],
      causes: [r.eventId],
      data: { realm: w.titles[newRealm].name, from: w.titles[realm].name, realmId: newRealm, lordships: r.lordships.length },
    });
    w.markDrama(tick, leader, king);
    if (w.isActive(king)) w.addGrudge(king, { target: leader, causeEventId: r.eventId, sinceTick: tick, victim: null });
    return;
  }
  // The rising fails.
  const ev = w.addEvent({
    tick,
    type: "submission",
    place: w.titles[realm].seat,
    participants: [
      ...(w.isActive(leader) ? [{ kind: "figure" as const, id: leader, role: "leader" }] : []),
      ...(king !== null ? [{ kind: "figure" as const, id: king, role: "king" }] : []),
    ],
    causes: [r.eventId],
    data: { realm: w.titles[realm].name },
  });
  if (king === null) return;
  if (w.isActive(leader)) {
    if (rng.int(100) < w.content.drama.executionPct) die(w, tick, leader, "executed", [ev.id], { killer: king, by: "the king's justice" });
    else {
      w.fade(tick, leader, "exiled", [ev.id]);
      leftRecord(w, tick, leader, ev.id);
    }
  }
  // Rebel lands are confiscated and given to the king's sons or kin.
  const sons = w.figures[king].childIds.filter((c) => w.isActive(c) && w.figures[c].sex === "M" && w.ageYears(w.figures[c], tick) >= 16);
  for (const l of r.lordships) {
    const holder = holderOf(w, l);
    if (holder === null || holder === king || rng.int(100) >= 50) continue;
    const to = sons.length > 1 ? sons[1 + rng.int(sons.length - 1)] : (grantee(w, tick, l, king) ?? king);
    setTitleHolder(w, l, to, tick, "confiscation");
    w.addEvent({
      tick,
      type: "title",
      place: w.titles[l].seat,
      participants: [
        { kind: "figure", id: to, role: "holder" },
        { kind: "figure", id: holder, role: "predecessor" },
      ],
      causes: [ev.id],
      data: { title: w.titles[l].name, titleId: l, how: "confiscation" },
    });
    w.addGrudge(holder, { target: king, causeEventId: ev.id, sinceTick: tick, victim: null });
  }
}

// ---- alliances ----

function alliances(w: World, tick: Tick, wed: WedFn): void {
  const rng = w.rng("alliance");
  const rs = realmIds(w);
  for (let i = 0; i < rs.length; i++)
    for (let j = i + 1; j < rs.length; j++) {
      const a = rs[i];
      const b = rs[j];
      const key = w.pairKey(a, b);
      if (w.alliances.has(key)) continue;
      const ka = holderOf(w, a);
      const kb = holderOf(w, b);
      if (ka === null || kb === null || ka === kb) continue;
      if (lordshipsOf(w, a).length === 0 || lordshipsOf(w, b).length === 0) continue;
      if (!rng.chance(w.content.politics.alliancePpmPerYear)) continue;
      // Any unmarried young member of the royal house will do (children, siblings, nieces…).
      const kids = (k: Id, sex: "M" | "F") =>
        w.active.filter((c) => {
          const cf = w.figures[c];
          const age = w.ageYears(cf, tick);
          return cf.houseId === w.figures[k].houseId && cf.sex === sex && w.canMarry(c, tick) && age >= 15 && age <= 30;
        });
      let pair: [Id, Id] | null = null;
      for (const [x, y] of [[ka, kb], [kb, ka]]) {
        for (const g of kids(x, "M")) {
          const br = kids(y, "F").find((c) => !w.related(g, c));
          if (br !== undefined) {
            pair = [g, br];
            break;
          }
        }
        if (pair) break;
      }
      if (!pair) continue;
      const ev = w.addEvent({
        tick,
        type: "alliance",
        place: w.titles[a].seat,
        participants: [
          { kind: "figure", id: ka, role: "king" },
          { kind: "figure", id: kb, role: "king" },
          { kind: "figure", id: pair[0], role: "groom" },
          { kind: "figure", id: pair[1], role: "bride" },
        ],
        causes: [],
        data: { realms: `${w.titles[a].name} and ${w.titles[b].name}` },
      });
      wed(pair[0], pair[1], [ev.id], { alliance: 1 });
      w.alliances.set(key, ev.id);
      w.markDrama(tick, ka, kb, pair[0], pair[1]);
    }
}

export { bury };
