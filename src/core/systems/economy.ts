// Economy: land produces rents, roads and harbors produce trade. Houses earn
// by how they live (rents for lords, trade for merchants, wages for knights,
// stewards and craftsmen, the land for yeomen) and spend by their station.
// Wealth shapes lives: the poor die more in hard times and marry less, the
// rich marry the impoverished noble, debts sour into feuds, ruined lords sell
// their land to merchants who become nobles.

import { villagePop } from "./villages";
import { Id, Occupation, Resource, TICKS_PER_YEAR, Tick } from "../types";
import { BIOME } from "../types";
import { World } from "../world";
import { holderOf, realmOf, setTitleHolder } from "./titles";

const RADIUS = 5; // the land a settlement draws its goods from

/** Resources and trade value of each settlement, from the land around it. */
export function setupEconomy(w: World): void {
  const t = w.terrain;
  const rng = w.rng("resources");
  for (const s of w.settlements) {
    const cx = s.cell % t.width;
    const cy = Math.floor(s.cell / t.width);
    const n = { plains: 0, forest: 0, hills: 0, mountains: 0, water: 0, river: 0 };
    for (let dy = -RADIUS; dy <= RADIUS; dy++)
      for (let dx = -RADIUS; dx <= RADIUS; dx++) {
        const x = cx + dx;
        const y = cy + dy;
        if (x < 0 || y < 0 || x >= t.width || y >= t.height) continue;
        const i = y * t.width + x;
        const b = t.biome[i];
        if (b === BIOME.plains) n.plains++;
        else if (b === BIOME.forest) n.forest++;
        else if (b === BIOME.hills) n.hills++;
        else if (b === BIOME.mountains) n.mountains++;
        else n.water++;
        if (t.river[i]) n.river++;
      }
    const res: Resource[] = [];
    if (n.plains >= 20) res.push("grain");
    if (n.forest >= 12) res.push("timber");
    if (n.hills >= 8) res.push("wool");
    if (n.hills >= 14) res.push("stone");
    if (n.mountains >= 3) res.push("iron");
    if (n.mountains >= 8 && rng.int(100) < 45) res.push("silver");
    if (n.water >= 6) res.push("fish");
    if (n.water >= 6 && rng.int(100) < 35) res.push("salt");
    s.resources = res;
    const value: Record<Resource, number> = { grain: 2, timber: 4, wool: 6, stone: 3, iron: 12, silver: 30, fish: 4, salt: 12 };
    // Junctions (roads meeting), market reach (towns within a day or two), harbors, rivers, rare goods.
    const degree = w.neighbors[s.id].length;
    const reach = w.nearby[s.id].length - 1;
    const port = w.neighbors[s.id].some((nb) => w.routes.some((r) => r.sea && ((r.a === s.id && r.b === nb.to) || (r.b === s.id && r.a === nb.to))));
    const bonus = w.content.cultures[w.settlementCulture[s.id]]?.tradeBonusPct ?? 0;
    s.trade = Math.trunc(((degree * degree * 3 + reach * 4 + (port ? 35 : n.water >= 6 ? 15 : 0) + (n.river ? 15 : 0) + res.reduce((a, r) => a + value[r], 0)) * (100 + bonus)) / 100);
  }
}

/** Initial occupations and wealth, once titles are known. */
export function setupHouses(w: World): void {
  const rng = w.rng("occupations");
  for (const h of w.houses) {
    if (h.heads.length === 0) continue;
    const head = h.heads[h.heads.length - 1].figureId;
    if ((w.titlesOf.get(head) ?? []).length) h.occupation = "landed";
    else if (h.origin === "founder") h.occupation = rng.int(100) < 35 ? "merchant" : "knight";
  }
  for (const h of w.houses) w.wealth.set(h.id, startWealth(w, h.occupation, rng.int(40)));
}

function startWealth(w: World, occ: Occupation, jitter: number): number {
  const base = w.content.economy.startWealth[occ] ?? 10;
  return base + Math.trunc((base * jitter) / 100);
}

export function setOccupation(w: World, houseId: Id, occ: Occupation, fresh: boolean): void {
  w.houses[houseId].occupation = occ;
  if (fresh) w.wealth.set(houseId, startWealth(w, occ, w.rng("occupations").int(40)));
}

/** The house whose purse a figure lives from: a married woman lives in her husband's house. */
export function householdOf(w: World, id: Id): Id {
  const f = w.figures[id];
  const sp = w.state[id]?.spouseId ?? null;
  if (f.sex === "F" && sp !== null) return w.figures[sp].houseId;
  return f.houseId;
}

export type Tier = "indebted" | "poor" | "modest" | "comfortable" | "rich" | "very rich";
export const TIERS: Tier[] = ["indebted", "poor", "modest", "comfortable", "rich", "very rich"];

export function tierOf(wealth: number): Tier {
  if (wealth < 0) return "indebted";
  if (wealth < 15) return "poor";
  if (wealth < 80) return "modest";
  if (wealth < 250) return "comfortable";
  if (wealth < 800) return "rich";
  return "very rich";
}

export function tierIndex(w: World, houseId: Id): number {
  return TIERS.indexOf(tierOf(w.wealth.get(houseId) ?? 0));
}

export function addWealth(w: World, houseId: Id, amount: number): void {
  w.wealth.set(houseId, (w.wealth.get(houseId) ?? 0) + amount);
}

/** Pay a cost if the purse allows (keeping a reserve). Returns true if paid. */
export function spend(w: World, houseId: Id, cost: number): boolean {
  const have = w.wealth.get(houseId) ?? 0;
  if (have < cost * 1.3) return false;
  w.wealth.set(houseId, have - cost);
  return true;
}

/** Mortality multiplier (%) for a figure, by the wealth of their household. */
export function mortalityPct(w: World, id: Id): number {
  const t = tierIndex(w, householdOf(w, id));
  if (t <= 1) return w.content.economy.poorMortalityPct;
  if (t >= 4) return w.content.economy.richMortalityPct;
  return 100;
}

/** Trade income of a settlement: grows with the square of its trade value (hubs concentrate wealth). */
export function tradePool(w: World, sid: Id): number {
  const s = w.settlements[sid];
  return Math.trunc((s.trade * s.trade * w.bgPop[sid] * w.content.economy.tradeYieldPct) / 100000 / 50);
}

export function recordWealth(w: World, tick: Tick): void {
  // Over generations, a town takes on the culture of its lords (language, names, customs).
  if (tick % TICKS_PER_YEAR === 0 && tick > 0) {
    const rng = w.rng("culture-drift");
    for (const s of w.settlements) {
      const lord = holderOf(w, s.id);
      if (lord === null) continue;
      const lc = w.figures[lord].culture;
      if (lc !== w.settlementCulture[s.id] && rng.int(1000) < 8) w.settlementCulture[s.id] = lc;
    }
  }
  if (tick % (10 * TICKS_PER_YEAR) !== 0) return;
  w.settlements.forEach((s) => s.cultureByDecade.push(w.settlementCulture[s.id]));
  for (const h of w.houses) h.wealthByDecade.push(Math.trunc(w.wealth.get(h.id) ?? 0));
  const ec = w.content.economy;
  for (const s of w.settlements) {
    const rent = Math.trunc(((w.bgPop[s.id] + (villagePop(w, s.id) >> 2)) * ec.rentPer100) / 100);
    s.prosperityByDecade.push(rent + tradePool(w, s.id));
  }
}

function membersBySettlement(w: World): Map<Id, Map<Id, number>> {
  // settlement → (house → number of members living there)
  const out = new Map<Id, Map<Id, number>>();
  for (const id of w.active) {
    if (!w.isActive(id)) continue;
    const hh = householdOf(w, id);
    const sid = w.state[id].settlementId;
    let m = out.get(sid);
    if (!m) out.set(sid, (m = new Map()));
    m.set(hh, (m.get(hh) ?? 0) + 1);
  }
  return out;
}

export function yearlyEconomy(w: World, tick: Tick): void {
  if (tick % TICKS_PER_YEAR !== 0) return;
  const ec = w.content.economy;
  const members = membersBySettlement(w);
  const houseSize = new Map<Id, number>();
  for (const m of members.values()) for (const [h, n] of m) houseSize.set(h, (houseSize.get(h) ?? 0) + n);

  // Rents to lords (kings take their tax), trade to merchants and craftsmen.
  const rentIncome = new Map<Id, number>();
  for (const s of w.settlements) {
    const famine = w.famines[s.id] !== null ? 2 : 1;
    const rent = Math.trunc(((w.bgPop[s.id] + (villagePop(w, s.id) >> 2)) * ec.rentPer100) / 100 / famine);
    const lord = holderOf(w, s.id);
    if (lord !== null) {
      const realm = realmOf(w, s.id);
      const king = realm !== null ? holderOf(w, realm) : null;
      let lordShare = rent;
      if (king !== null && king !== lord) {
        const tax = Math.trunc((rent * ec.kingTaxPct) / 100);
        addWealth(w, householdOf(w, king), tax);
        lordShare -= tax;
      }
      const lh = householdOf(w, lord);
      addWealth(w, lh, lordShare);
      rentIncome.set(lh, (rentIncome.get(lh) ?? 0) + lordShare);
    }
    const pool = Math.trunc(tradePool(w, s.id) / famine);
    const here = [...(members.get(s.id)?.keys() ?? [])].sort((a, b) => a - b);
    const merchants = here.filter((h) => w.houses[h].occupation === "merchant");
    const crafts = here.filter((h) => w.houses[h].occupation === "craftsman");
    if (merchants.length) for (const h of merchants) addWealth(w, h, Math.trunc((pool * 80) / 100 / merchants.length));
    if (crafts.length) for (const h of crafts) addWealth(w, h, Math.trunc((pool * 20) / 100 / crafts.length));
    // Fees and wages (knights' fees, stewards' pay, a yeoman's fields).
    for (const h of here) {
      const occ = w.houses[h].occupation;
      addWealth(w, h, Math.trunc((ec.wage[occ] ?? 0) / (occ === "yeoman" || occ === "peasant" ? famine : 1)));
    }
  }

  // Upkeep by station; lords also keep a retinue (half their rents). Greed saves, generosity spends.
  for (const [h, n] of houseSize) {
    const house = w.houses[h];
    const head = w.currentHead(h);
    const tr = head !== null ? w.figures[head].traits : null;
    const thrift = tr ? 100 + Math.trunc(tr.greed / 3) : 100;
    let cost = (ec.upkeep[house.occupation] ?? 1) * n;
    cost += Math.trunc(((rentIncome.get(h) ?? 0) * 35) / 100); // the retinue
    // Living to one's means: the rich spend a share of their fortune each year.
    cost += Math.trunc((Math.max(0, w.wealth.get(h) ?? 0) * ec.lifestylePct) / 100);
    addWealth(w, h, -Math.trunc((cost * 100) / Math.max(40, thrift)));
    // Only landed houses can borrow (against their land); others simply live poor.
    if (house.occupation !== "landed" && (w.wealth.get(h) ?? 0) < 0) w.wealth.set(h, 0);
  }

  debtsAndLoans(w, tick);
  landMarket(w, tick);
}

// ---- debts ----

function richestNear(w: World, sid: Id, exclude: Id, min: number): Id | null {
  let best: Id | null = null;
  let bestW = min;
  for (const h of w.houses) {
    if (h.id === exclude) continue;
    const head = w.currentHead(h.id);
    if (head === null || !w.nearby[sid].includes(w.state[head].settlementId)) continue;
    if (h.occupation !== "merchant" && h.occupation !== "landed") continue;
    const wl = w.wealth.get(h.id) ?? 0;
    if (wl > bestW) [best, bestW] = [h.id, wl];
  }
  return best;
}

function debtsAndLoans(w: World, tick: Tick): void {
  const ec = w.content.economy;
  for (const h of w.houses) {
    const head = w.currentHead(h.id);
    if (head === null) continue;
    const wl = w.wealth.get(h.id) ?? 0;
    const debt = w.debts.get(h.id);
    if (debt) {
      const interest = Math.trunc((debt.amount * ec.loanInterestPct) / 100);
      debt.amount += interest;
      if (wl > debt.amount + 20) {
        addWealth(w, h.id, -debt.amount);
        addWealth(w, debt.lender, debt.amount);
        w.debts.delete(h.id);
      } else if (tick - debt.sinceTick > ec.defaultAfterYears * TICKS_PER_YEAR) {
        defaultOn(w, tick, h.id, debt);
      }
      continue;
    }
    if (wl >= 0 || h.occupation !== "landed") continue;
    const need = -wl + 20;
    const lender = richestNear(w, w.state[head].settlementId, h.id, need * 2);
    if (lender === null) {
      if (wl < -ec.ruinDebt) ruinHouse(w, tick, h.id, null);
      continue;
    }
    const lenderHead = w.currentHead(lender);
    const ev = w.addEvent({
      tick,
      type: "loan",
      place: w.state[head].settlementId,
      participants: [
        { kind: "house", id: h.id, role: "borrower" },
        { kind: "house", id: lender, role: "lender" },
        { kind: "figure", id: head, role: "debtor" },
        ...(lenderHead !== null ? [{ kind: "figure" as const, id: lenderHead, role: "creditor" }] : []),
      ],
      causes: [],
      data: { amount: need },
    });
    addWealth(w, lender, -need);
    addWealth(w, h.id, need);
    w.debts.set(h.id, { lender, amount: need, sinceTick: tick, eventId: ev.id });
  }
}

function defaultOn(w: World, tick: Tick, borrower: Id, debt: { lender: Id; amount: number; eventId: Id }): void {
  w.debts.delete(borrower);
  const head = w.currentHead(borrower);
  const creditor = w.currentHead(debt.lender);
  if (head === null) return;
  // A lord's land may be seized for his debts by a merchant creditor.
  const lordship = (w.titlesOf.get(head) ?? []).find((t) => w.titles[t].kind === "lordship" && w.titles[t].seat !== w.titles[realmOf(w, t) ?? t].seat);
  const ev = w.addEvent({
    tick,
    type: "default",
    place: w.state[head].settlementId,
    participants: [
      { kind: "figure", id: head, role: "debtor" },
      ...(creditor !== null ? [{ kind: "figure" as const, id: creditor, role: "creditor" }] : []),
      { kind: "house", id: borrower, role: "borrower" },
      { kind: "house", id: debt.lender, role: "lender" },
    ],
    causes: [debt.eventId],
    data: { amount: debt.amount },
  });
  if (creditor === null) return;
  w.markDrama(tick, head, creditor);
  if (lordship !== undefined && w.houses[debt.lender].occupation === "merchant" && w.isActive(creditor)) {
    transferLordship(w, tick, lordship, creditor, head, ev.id, "seized for debt");
    return;
  }
  // Otherwise the creditor nurses a grudge, or a rivalry.
  if (w.figures[creditor].traits.vengefulness > 20) w.addGrudge(creditor, { target: head, causeEventId: ev.id, sinceTick: tick, victim: null });
  else if (!w.rivalries.has(w.pairKey(creditor, head)) && creditor !== head) w.rivalries.set(w.pairKey(creditor, head), ev.id);
}

function transferLordship(w: World, tick: Tick, lordship: Id, buyer: Id, seller: Id, causeEventId: Id, how: string): void {
  setTitleHolder(w, lordship, buyer, tick, "purchase");
  const bh = w.figures[buyer].houseId;
  const ev = w.addEvent({
    tick,
    type: "sale",
    place: w.titles[lordship].seat,
    participants: [
      { kind: "figure", id: buyer, role: "buyer" },
      { kind: "figure", id: seller, role: "seller" },
    ],
    causes: causeEventId >= 0 ? [causeEventId] : [],
    data: { title: w.titles[lordship].name, titleId: lordship, how },
  });
  if (w.houses[bh].occupation !== "landed") {
    w.houses[bh].occupation = "landed";
    w.addEvent({
      tick,
      type: "ennoblement",
      place: w.titles[lordship].seat,
      participants: [
        { kind: "house", id: bh, role: "house" },
        { kind: "figure", id: buyer, role: "head" },
      ],
      causes: [ev.id],
      data: { how: "land" },
    });
  }
  w.markDrama(tick, buyer, seller);
  if (w.figures[seller].traits.vengefulness > 40) w.addGrudge(seller, { target: buyer, causeEventId: ev.id, sinceTick: tick, victim: null });
}

function ruinHouse(w: World, tick: Tick, houseId: Id, cause: Id | null): void {
  const head = w.currentHead(houseId);
  if (head === null) return;
  w.addEvent({
    tick,
    type: "ruin",
    place: w.state[head].settlementId,
    participants: [
      { kind: "house", id: houseId, role: "house" },
      { kind: "figure", id: head, role: "head" },
    ],
    causes: cause !== null ? [cause] : [],
    data: { debt: -(w.wealth.get(houseId) ?? 0) },
  });
  w.markDrama(tick, head);
  // The debts are written off by the ruin; the house lives on, humbled.
  w.wealth.set(houseId, 0);
  const h = w.houses[houseId];
  if (h.occupation === "merchant" || h.occupation === "knight") h.occupation = "yeoman";
  const list = pendingSales.get(w) ?? [];
  list.push(houseId);
  pendingSales.set(w, list);
}

const pendingSales: WeakMap<World, Id[]> = new WeakMap();
/** Houses ruined this year (artifacts may be sold). */
export function takeRuined(w: World): Id[] {
  const list = pendingSales.get(w) ?? [];
  pendingSales.set(w, []);
  return list;
}

// ---- land market ----

function landMarket(w: World, tick: Tick): void {
  const ec = w.content.economy;
  const rng = w.rng("land-market");
  for (const h of w.houses) {
    if (h.occupation !== "merchant") continue;
    const head = w.currentHead(h.id);
    if (head === null || w.ageYears(w.figures[head], tick) < 20) continue;
    const wl = w.wealth.get(h.id) ?? 0;
    // A rich merchant may be knighted.
    if (wl >= ec.ennobleWealth && rng.int(100) < 3) {
      h.occupation = "knight";
      w.addEvent({
        tick,
        type: "ennoblement",
        place: w.state[head].settlementId,
        participants: [
          { kind: "house", id: h.id, role: "house" },
          { kind: "figure", id: head, role: "head" },
        ],
        causes: [],
        data: { how: "knighthood" },
      });
      w.markDrama(tick, head);
      continue;
    }
    if (wl < ec.purchaseMinWealth || rng.int(100) >= 30) continue;
    // Buy the land of an impoverished lord in the same realm.
    const sid = w.state[head].settlementId;
    const myRealm = realmOf(w, sid);
    for (const t of w.titles) {
      if (t.kind !== "lordship" || realmOf(w, t.id) !== myRealm) continue;
      const holder = holderOf(w, t.id);
      if (holder === null || holder === head) continue;
      const realm = realmOf(w, t.id);
      if (realm !== null && holderOf(w, realm) === holder) continue; // kings do not sell
      const sellerHouse = householdOf(w, holder);
      if ((w.wealth.get(sellerHouse) ?? 0) > ec.sellerMaxWealth) continue;
      const price = 200 + Math.trunc((w.bgPop[t.seat] * ec.rentPer100) / 100) * 3;
      if (wl < price) continue;
      addWealth(w, h.id, -price);
      addWealth(w, sellerHouse, price);
      transferLordship(w, tick, t.id, head, holder, w.debts.get(sellerHouse)?.eventId ?? -1, "sold");
      break;
    }
  }
}

