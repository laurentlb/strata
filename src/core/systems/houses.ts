// Houses: heads and succession (agnatic primogeniture for now), fading of
// figures who anchor no story, cadet branches, rise of new families,
// famine migration.

import { FadeReason, Figure, HouseOrigin, Id, Origin, Sex, TICKS_PER_YEAR, Tick } from "../types";
import { World } from "../world";
import { setOccupation } from "./economy";
import { onTitleHolderGone, titleAnchors } from "./titles";

const MINOR_AGE = 16;

/**
 * First in line in `root`'s house under agnatic primogeniture: the eldest
 * son's line before younger sons, then up to the father's other lines.
 * `exclude` is treated as dead (used to find the heir of a living head).
 */
export function successor(w: World, root: Id, exclude: Id): Id | null {
  const houseId = w.figures[root].houseId;
  const searchDown = (id: Id, depth: number): Id | null => {
    if (depth > 12) return null;
    for (const c of w.figures[id].childIds) {
      const cf = w.figures[c];
      if (cf.sex !== "M" || cf.houseId !== houseId) continue;
      if (c !== exclude && w.isActive(c)) return c;
      const r = searchDown(c, depth + 1);
      if (r !== null) return r;
    }
    return null;
  };
  let cur: Id | null = root;
  let guard = 0;
  while (cur !== null && guard++ < 12) {
    const found = searchDown(cur, 0);
    if (found !== null) return found;
    const father: Id | null = w.figures[cur].fatherId;
    if (father === null || w.figures[father].houseId !== houseId) break;
    if (father !== exclude && w.isActive(father)) return father;
    cur = father;
  }
  return null;
}

/** Called when a figure leaves the record by death or exile: house and title succession. */
export function leftRecord(w: World, tick: Tick, id: Id, causeEventId: Id): void {
  handleHeadLoss(w, tick, id, causeEventId);
  onTitleHolderGone(w, tick, id, causeEventId);
}

function handleHeadLoss(w: World, tick: Tick, id: Id, causeEventId: Id): void {
  const f = w.figures[id];
  const house = w.houses[f.houseId];
  if (house.heads.length === 0 || house.heads[house.heads.length - 1].figureId !== id) return;
  const next = successor(w, id, id);
  if (next !== null) {
    house.heads.push({ figureId: next, fromTick: tick });
    const nf = w.figures[next];
    w.addEvent({
      tick,
      type: "succession",
      place: w.state[next].settlementId,
      participants: [
        { kind: "house", id: house.id, role: "house" },
        { kind: "figure", id: next, role: "heir" },
        { kind: "figure", id, role: "predecessor" },
      ],
      causes: [causeEventId],
      data: { age: w.ageYears(nf, tick), relation: relation(w, id, next) },
    });
  } else {
    w.addEvent({
      tick,
      type: "extinction",
      place: w.state[id].settlementId,
      participants: [
        { kind: "house", id: house.id, role: "house" },
        { kind: "figure", id, role: "last" },
      ],
      causes: [causeEventId],
    });
  }
}

/** Plain kinship label of b relative to a (for succession records). */
export function relation(w: World, a: Id, b: Id): string {
  const fa = w.figures[a];
  const fb = w.figures[b];
  if (fb.fatherId === a) return "son";
  if (fb.fatherId !== null && w.figures[fb.fatherId].fatherId === a) return "grandson";
  if (fa.fatherId !== null && fb.fatherId === fa.fatherId) return "brother";
  if (fa.fatherId === b) return "father";
  if (fa.fatherId !== null && w.figures[fa.fatherId].fatherId !== null && fb.fatherId === w.figures[fa.fatherId].fatherId)
    return "uncle";
  if (fb.fatherId !== null && w.figures[fb.fatherId].fatherId === fa.fatherId && fa.fatherId !== null) return "nephew";
  return "kinsman";
}

/** Creates a married couple with children, as the founders of a new house. */
export function createHousehold(
  w: World,
  tick: Tick,
  settlementId: Id,
  origin: Origin & ("founder" | "upstart"),
  causes: Id[],
): Id {
  const rng = w.rng("households");
  const m = w.content.demography.marriage;
  const husbandAge = rng.range(m.minAgeM + 2, 45);
  const wifeAge = Math.max(m.minAgeF, Math.min(40, husbandAge - rng.range(-3, 10)));
  const mk = (sex: Sex, age: number, avoid: Set<string>, fatherId: Id | null, motherId: Id | null): Figure =>
    w.addFigure(
      {
        givenName: w.givenName(sex, avoid, fatherId !== null ? w.figures[fatherId].culture : w.settlementCulture[settlementId]),
        houseId: -1,
        sex,
        origin,
        birthTick: tick - age * TICKS_PER_YEAR - rng.int(TICKS_PER_YEAR),
        fatherId,
        motherId,
        birthSettlementId: settlementId,
      },
      settlementId,
    );
  const husband = mk("M", husbandAge, new Set(), null, null);
  const house = w.addHouse(tick, husband.id, origin as HouseOrigin);
  husband.houseId = house.id;
  house.heads.push({ figureId: husband.id, fromTick: tick });
  const wife = mk("F", wifeAge, new Set(), null, null);
  wife.houseId = w.addHouse(tick, wife.id, "commoner").id; // her family of origin (not tracked)
  w.marry(tick, husband.id, wife.id, causes);
  const maxChildAge = wifeAge - w.content.demography.fertility.minAge;
  const kids = maxChildAge > 0 ? rng.int(5) : 0;
  const names = new Set<string>();
  const ages: number[] = [];
  for (let k = 0; k < kids; k++) ages.push(rng.int(maxChildAge));
  ages.sort((a, b) => b - a); // eldest first, so childIds are in birth order
  for (const age of ages) {
    const sex: Sex = rng.int(2) === 0 ? "M" : "F";
    const child = mk(sex, age, names, husband.id, wife.id);
    child.houseId = house.id;
    names.add(child.givenName);
    husband.childIds.push(child.id);
    wife.childIds.push(child.id);
  }
  return house.id;
}

/** Figures whose presence in the record is required: heads, heirs, their spouses and mothers, minors of anchored people. */
function anchoredSet(w: World, tick: Tick): Set<Id> {
  const anchored = new Set<Id>();
  for (const house of w.houses) {
    const head = w.currentHead(house.id);
    if (head === null) continue;
    anchored.add(head);
    const heir = successor(w, head, head);
    if (heir !== null) anchored.add(heir);
    for (const x of [head, heir]) {
      if (x === null) continue;
      const sp = w.state[x].spouseId;
      if (sp !== null) anchored.add(sp);
    }
    const mother = w.figures[head].motherId;
    if (mother !== null && w.isActive(mother)) anchored.add(mother);
  }
  // Title holders, and people caught up in recent drama (story-based anchoring), stay in the record.
  for (const id of titleAnchors(w)) anchored.add(id);
  const storyTicks = w.content.drama.storyAnchorYears * TICKS_PER_YEAR;
  for (const [id, t] of w.lastDramaTick) if (tick - t < storyTicks && w.isActive(id)) anchored.add(id);
  for (const id of w.grudges.keys()) if (w.isActive(id)) anchored.add(id);
  for (const id of w.active) if (w.figures[id].office !== null && w.isActive(id)) anchored.add(id);
  for (const r of w.regents.values()) if (w.isActive(r.regent)) anchored.add(r.regent);
  for (const id of w.loves.keys()) if (w.isActive(id)) anchored.add(id);
  // Minors follow their parents.
  for (const id of w.active) {
    const f = w.figures[id];
    if (!w.isActive(id) || w.ageYears(f, tick) >= MINOR_AGE) continue;
    if ((f.fatherId !== null && anchored.has(f.fatherId)) || (f.motherId !== null && anchored.has(f.motherId)))
      anchored.add(id);
  }
  return anchored;
}

function minorsOf(w: World, id: Id, tick: Tick): Id[] {
  return w.figures[id].childIds.filter((c) => w.isActive(c) && w.ageYears(w.figures[c], tick) < MINOR_AGE);
}

export function yearlyHouses(w: World, tick: Tick): void {
  if (tick % TICKS_PER_YEAR !== 0) return;
  const hc = w.content.houses;
  const rng = w.rng("fading");
  const anchored = anchoredSet(w, tick);

  // Fading and cadet branches.
  for (const id of w.active) {
    if (!w.isActive(id) || anchored.has(id)) continue;
    const f = w.figures[id];
    const age = w.ageYears(f, tick);
    if (age < hc.fadeFromAge) continue;
    if (rng.int(100) >= hc.fadePctPerYear) continue;
    const st = w.state[id];
    const spouse = st.spouseId;
    if (f.sex === "M" && spouse !== null && rng.int(100) < hc.cadetPct) {
      foundCadet(w, tick, id);
      continue;
    }
    let reason: FadeReason;
    if (st.celibate) reason = "church";
    else if (f.sex === "F" && spouse === null && f.spouseIds.length > 0) reason = rng.int(2) === 0 ? "church" : "obscurity"; // widow
    else if (f.sex === "F" && spouse === null) reason = rng.int(2) === 0 ? "married_away" : "obscurity";
    else reason = (["emigrated", "service", "obscurity"] as const)[rng.int(3)];
    const minors = minorsOf(w, id, tick);
    const ev = w.fade(tick, id, reason, []);
    if (!ev) continue;
    if (spouse !== null && !anchored.has(spouse)) w.fade(tick, spouse, "household", [ev.id]);
    for (const c of minors) if (!anchored.has(c)) w.fade(tick, c, "household", [ev.id]);
  }

  rise(w, tick);
  migrate(w, tick);
}

function foundCadet(w: World, tick: Tick, id: Id): void {
  const f = w.figures[id];
  const parent = w.houses[f.houseId];
  const sid = w.state[id].settlementId;
  const house = w.addHouse(tick, id, "cadet", `${parent.name} of ${w.settlements[sid].name}`, parent.id);
  house.heads.push({ figureId: id, fromTick: tick });
  f.houseId = house.id;
  for (const c of f.childIds) if (w.isActive(c) && w.figures[c].sex === "M") w.figures[c].houseId = house.id;
  for (const c of f.childIds) if (w.isActive(c) && w.figures[c].sex === "F") w.figures[c].houseId = house.id;
  w.addEvent({
    tick,
    type: "cadet",
    place: sid,
    participants: [
      { kind: "figure", id, role: "founder" },
      { kind: "house", id: house.id, role: "house" },
      { kind: "house", id: parent.id, role: "parent" },
    ],
    causes: [],
  });
}

function householdsBySettlement(w: World): number[] {
  const n = new Array(w.settlements.length).fill(0);
  for (const h of w.houses) {
    const head = w.currentHead(h.id);
    if (head !== null) n[w.state[head].settlementId]++;
  }
  return n;
}

const RISE_KINDS = ["merchant", "knighted", "yeoman", "craftsman", "steward"] as const;

function rise(w: World, tick: Tick): void {
  const hc = w.content.houses;
  const rng = w.rng("rise");
  const households = householdsBySettlement(w);
  for (const s of w.settlements) {
    const target = Math.trunc((w.bgPop[s.id] * hc.targetHouseholdsPer1000) / 1000);
    if (households[s.id] >= target || !rng.chance(hc.risePpmPerYear)) continue;
    // Merchants rise where trade flows; elsewhere knights, yeomen, craftsmen, stewards.
    const kind = rng.int(100) < Math.min(70, Math.trunc(s.trade / 2)) ? "merchant" : rng.pick(RISE_KINDS);
    const houseId = createHousehold(w, tick, s.id, "upstart", []);
    const h = w.houses[houseId];
    setOccupation(w, houseId, kind === "knighted" ? "knight" : kind, true);
    w.addEvent({
      tick,
      type: "rise",
      place: s.id,
      participants: [
        { kind: "house", id: houseId, role: "house" },
        { kind: "figure", id: h.founderId, role: "founder" },
      ],
      causes: [],
      data: { kind },
    });
  }
}

function migrate(w: World, tick: Tick): void {
  const hc = w.content.houses;
  const rng = w.rng("migration");
  for (const h of w.houses) {
    const head = w.currentHead(h.id);
    if (head === null) continue;
    const from = w.state[head].settlementId;
    const famine = w.famines[from];
    if (!famine || rng.int(100) >= hc.famineMigrationPct) continue;
    // Go to the least crowded neighbor.
    let best = -1;
    let bestRatio = Infinity;
    for (const nb of w.neighbors[from]) {
      if (w.famines[nb.to]) continue;
      const ratio = w.bgPop[nb.to] / Math.max(1, w.settlements[nb.to].capacity);
      if (ratio < bestRatio) {
        bestRatio = ratio;
        best = nb.to;
      }
    }
    if (best < 0) continue;
    const movers = [head];
    const sp = w.state[head].spouseId;
    if (sp !== null) movers.push(sp);
    for (const c of w.figures[head].childIds) if (w.isActive(c) && w.state[c].spouseId === null && w.state[c].settlementId === from) movers.push(c);
    for (const m of movers) w.state[m].settlementId = best;
    w.addEvent({
      tick,
      type: "migration",
      place: best,
      participants: [
        { kind: "house", id: h.id, role: "house" },
        ...movers.map((m) => ({ kind: "figure" as const, id: m, role: m === head ? "leader" : "follower" })),
        { kind: "settlement", id: from, role: "from" },
      ],
      causes: [famine.eventId],
    });
  }
}
