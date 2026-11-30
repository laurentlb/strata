// Simulation core. Pure: (config, content) -> History. No I/O.
//
// Current scope (M1 start): settlements placed at random, founding families,
// monthly demography (deaths, marriages, births), famines and plagues.

import { PPM, Rng } from "./rng";
import {
  Content,
  DeathCause,
  Figure,
  GENERATOR_VERSION,
  History,
  House,
  Id,
  Origin,
  Participant,
  SCHEMA_VERSION,
  Settlement,
  Sex,
  SimConfig,
  TICKS_PER_YEAR,
  Tick,
  WorldEvent,
} from "./types";

/** Transient per-figure state, not exported. Parallel to figures[] (same index = id). */
interface FigureState {
  settlementId: Id;
  spouseId: Id | null; // current living spouse
  lastBirthTick: Tick; // for the postpartum gap (women)
  celibate: boolean; // never marries (clergy, vocation, circumstance)
  sterile: boolean;
}

interface Outbreak {
  eventId: Id;
  untilTick: Tick;
}

class World {
  readonly settlements: Settlement[] = [];
  readonly houses: House[] = [];
  readonly figures: Figure[] = [];
  readonly state: FigureState[] = [];
  readonly events: WorldEvent[] = [];
  alive: Id[] = [];
  famines: (Outbreak | null)[] = [];
  plague: { eventId: Id; untilTick: Tick; settlements: boolean[] } | null = null;

  // One RNG stream per subsystem (see Rng.stream).
  readonly rngWorld: Rng;
  readonly rngNames: Rng;
  readonly rngDeath: Rng;
  readonly rngMarriage: Rng;
  readonly rngBirth: Rng;
  readonly rngDisaster: Rng;
  readonly rngTraits: Rng;

  constructor(readonly config: SimConfig, readonly content: Content) {
    const s = config.seed;
    this.rngWorld = Rng.stream(s, "world");
    this.rngNames = Rng.stream(s, "names");
    this.rngDeath = Rng.stream(s, "death");
    this.rngMarriage = Rng.stream(s, "marriage");
    this.rngBirth = Rng.stream(s, "birth");
    this.rngDisaster = Rng.stream(s, "disaster");
    this.rngTraits = Rng.stream(s, "traits");
  }

  // ---- helpers ----

  addEvent(e: Omit<WorldEvent, "id">): WorldEvent {
    const ev: WorldEvent = { id: this.events.length, ...e };
    this.events.push(ev);
    return ev;
  }

  addHouse(tick: Tick, founderId: Id): House {
    const h: House = {
      id: this.houses.length,
      name: this.rngNames.pick(this.content.names.surnames),
      founderId,
      foundedTick: tick,
    };
    this.houses.push(h);
    return h;
  }

  addFigure(f: Omit<Figure, "id" | "spouseIds" | "childIds" | "deathTick" | "deathCause">, settlementId: Id): Figure {
    const fig: Figure = { id: this.figures.length, ...f, deathTick: null, deathCause: null, spouseIds: [], childIds: [] };
    this.figures.push(fig);
    const d = this.content.demography;
    this.state.push({
      settlementId,
      spouseId: null,
      lastBirthTick: -10000,
      celibate: fig.origin === "born" && this.rngTraits.int(100) < d.marriage.neverMarryPct,
      sterile: this.rngTraits.int(100) < d.fertility.sterilePct,
    });
    this.alive.push(fig.id);
    return fig;
  }

  givenName(sex: Sex, avoid: Set<string>): string {
    const list = sex === "M" ? this.content.names.male : this.content.names.female;
    let name = this.rngNames.pick(list);
    for (let i = 0; i < 4 && avoid.has(name); i++) name = this.rngNames.pick(list);
    return name;
  }

  ageYears(f: Figure, tick: Tick): number {
    return Math.floor((tick - f.birthTick) / TICKS_PER_YEAR);
  }

  /** self + parents + grandparents. Two figures sharing any of these are too closely related to marry. */
  closeKin(id: Id): Id[] {
    const out = [id];
    const f = this.figures[id];
    for (const p of [f.fatherId, f.motherId]) {
      if (p === null) continue;
      out.push(p);
      const pf = this.figures[p];
      if (pf.fatherId !== null) out.push(pf.fatherId);
      if (pf.motherId !== null) out.push(pf.motherId);
    }
    return out;
  }

  related(a: Id, b: Id): boolean {
    const ka = this.closeKin(a);
    const kb = this.closeKin(b);
    for (const x of ka) if (kb.includes(x)) return true;
    return false;
  }

  marry(tick: Tick, a: Id, b: Id, causes: Id[]): void {
    const fa = this.figures[a];
    const fb = this.figures[b];
    const husband = fa.sex === "M" ? fa : fb;
    const wife = fa.sex === "M" ? fb : fa;
    // Patrilocal residence for now (will become a per-culture rule).
    this.state[wife.id].settlementId = this.state[husband.id].settlementId;
    this.state[a].spouseId = b;
    this.state[b].spouseId = a;
    fa.spouseIds.push(b);
    fb.spouseIds.push(a);
    this.addEvent({
      tick,
      type: "marriage",
      place: this.state[husband.id].settlementId,
      participants: [
        { kind: "figure", id: husband.id, role: "husband" },
        { kind: "figure", id: wife.id, role: "wife" },
      ],
      causes,
    });
  }

  kill(tick: Tick, id: Id, cause: DeathCause, causes: Id[]): void {
    const f = this.figures[id];
    if (f.deathTick !== null) return;
    f.deathTick = tick;
    f.deathCause = cause;
    const st = this.state[id];
    if (st.spouseId !== null) {
      this.state[st.spouseId].spouseId = null;
      st.spouseId = null;
    }
    this.addEvent({
      tick,
      type: "death",
      place: st.settlementId,
      participants: [{ kind: "figure", id, role: "deceased" }],
      causes,
      data: { cause, age: this.ageYears(f, tick) },
    });
  }
}

// ---- world generation ----

function generateSettlements(w: World): void {
  const { settlementPrefixes, settlementSuffixes } = w.content.names;
  const used = new Set<string>();
  const MAP = 1000;
  const minDist2 = 80 * 80;
  for (let i = 0; i < w.config.settlementCount; i++) {
    let x = 0;
    let y = 0;
    for (let attempt = 0; attempt < 50; attempt++) {
      x = w.rngWorld.int(MAP);
      y = w.rngWorld.int(MAP);
      const ok = w.settlements.every((s) => (s.x - x) ** 2 + (s.y - y) ** 2 >= minDist2);
      if (ok) break;
    }
    let name = "";
    for (let attempt = 0; attempt < 20; attempt++) {
      name = w.rngNames.pick(settlementPrefixes) + w.rngNames.pick(settlementSuffixes);
      if (!used.has(name)) break;
    }
    used.add(name);
    w.settlements.push({ id: i, name, x, y, foundedTick: 0, population: w.rngWorld.range(200, 3000) });
    w.famines.push(null);
  }
}

function generateFounders(w: World): void {
  const rng = w.rngWorld;
  const m = w.content.demography.marriage;
  for (let h = 0; h < w.config.foundingHouseholds; h++) {
    const settlementId = rng.int(w.settlements.length);
    const husbandAge = rng.range(m.minAgeM + 2, 45);
    const wifeAge = Math.max(m.minAgeF, Math.min(40, husbandAge - rng.range(-3, 10)));
    const husband = w.addFigure(
      {
        givenName: w.givenName("M", new Set()),
        houseId: -1,
        sex: "M",
        origin: "founder",
        birthTick: -husbandAge * TICKS_PER_YEAR - rng.int(TICKS_PER_YEAR),
        fatherId: null,
        motherId: null,
        birthSettlementId: settlementId,
      },
      settlementId,
    );
    husband.houseId = w.addHouse(0, husband.id).id;
    const wife = w.addFigure(
      {
        givenName: w.givenName("F", new Set()),
        houseId: -1,
        sex: "F",
        origin: "founder",
        birthTick: -wifeAge * TICKS_PER_YEAR - rng.int(TICKS_PER_YEAR),
        fatherId: null,
        motherId: null,
        birthSettlementId: settlementId,
      },
      settlementId,
    );
    wife.houseId = w.addHouse(0, wife.id).id;
    w.marry(0, husband.id, wife.id, []);
    // Children born before the simulation starts.
    const maxChildAge = wifeAge - w.content.demography.fertility.minAge;
    const kids = maxChildAge > 0 ? rng.int(5) : 0;
    const names = new Set<string>();
    for (let k = 0; k < kids; k++) {
      const age = rng.int(maxChildAge);
      const sex: Sex = rng.int(2) === 0 ? "M" : "F";
      const child = w.addFigure(
        {
          givenName: w.givenName(sex, names),
          houseId: husband.houseId,
          sex,
          origin: "founder",
          birthTick: -age * TICKS_PER_YEAR - rng.int(TICKS_PER_YEAR),
          fatherId: husband.id,
          motherId: wife.id,
          birthSettlementId: settlementId,
        },
        settlementId,
      );
      names.add(child.givenName);
      husband.childIds.push(child.id);
      wife.childIds.push(child.id);
    }
  }
}

// ---- monthly systems ----

function annualMortalityPpm(w: World, age: number): number {
  const table = w.content.demography.mortalityPpmPerYear;
  let p = table[0][1];
  for (const [a, ppm] of table) if (age >= a) p = ppm;
  return p;
}

function disasters(w: World, tick: Tick): void {
  const d = w.content.demography;
  const rng = w.rngDisaster;
  // Expire finished outbreaks.
  for (let s = 0; s < w.famines.length; s++) {
    const f = w.famines[s];
    if (f && f.untilTick <= tick) w.famines[s] = null;
  }
  if (w.plague && w.plague.untilTick <= tick) w.plague = null;
  if (tick % TICKS_PER_YEAR !== 0) return;

  for (const s of w.settlements) {
    if (w.famines[s.id] === null && rng.chance(d.famine.ppmPerSettlementYear)) {
      const ev = w.addEvent({
        tick,
        type: "famine",
        place: s.id,
        participants: [{ kind: "settlement", id: s.id, role: "stricken" }],
        causes: [],
      });
      w.famines[s.id] = { eventId: ev.id, untilTick: tick + d.famine.durationMonths };
    }
  }
  if (w.plague === null && rng.chance(d.plague.ppmPerYear)) {
    const hit = w.settlements.map(() => rng.int(100) < d.plague.spreadPct);
    const origin = rng.int(w.settlements.length);
    hit[origin] = true;
    const participants: Participant[] = [];
    hit.forEach((h, i) => h && participants.push({ kind: "settlement", id: i, role: "stricken" }));
    const ev = w.addEvent({ tick, type: "plague", place: origin, participants, causes: [] });
    w.plague = { eventId: ev.id, untilTick: tick + d.plague.durationMonths, settlements: hit };
  }
}

function deaths(w: World, tick: Tick): void {
  const d = w.content.demography;
  const rng = w.rngDeath;
  for (const id of w.alive) {
    const f = w.figures[id];
    if (f.deathTick !== null) continue;
    const sid = w.state[id].settlementId;
    const age = w.ageYears(f, tick);
    const base = Math.floor(annualMortalityPpm(w, age) / TICKS_PER_YEAR);
    const famine = w.famines[sid];
    const famineExtra = famine ? Math.floor((base * (d.famine.mortalityMultiplierPct - 100)) / 100) : 0;
    const plagueOn = w.plague !== null && w.plague.settlements[sid];
    const plagueExtra = plagueOn ? d.plague.extraMortalityPpmPerMonth : 0;
    const roll = rng.int(PPM);
    if (roll >= base + famineExtra + plagueExtra) continue;
    if (roll < plagueExtra) w.kill(tick, id, "plague", [w.plague!.eventId]);
    else if (roll < plagueExtra + famineExtra) w.kill(tick, id, "famine", [famine!.eventId]);
    else {
      let cause: DeathCause;
      if (age < 5) cause = "childhood_illness";
      else if (age >= 60) cause = "old_age";
      else cause = rng.int(100) < d.accidentPctOfAdultDeaths ? "accident" : "illness";
      w.kill(tick, id, cause, []);
    }
  }
}

function marriages(w: World, tick: Tick): void {
  const m = w.content.demography.marriage;
  const rng = w.rngMarriage;
  const minAge = (f: Figure) => (f.sex === "M" ? m.minAgeM : m.minAgeF);
  const eligible = (f: Figure) => {
    const st = w.state[f.id];
    if (f.deathTick !== null || st.spouseId !== null || st.celibate) return false;
    const age = w.ageYears(f, tick);
    return age >= minAge(f) && (f.sex === "M" ? age <= 60 : age <= 45);
  };
  // Singles by settlement and sex.
  const singles = new Map<number, Id[]>(); // key = settlementId * 2 + (sex === F)
  for (const id of w.alive) {
    const f = w.figures[id];
    if (!eligible(f)) continue;
    const key = w.state[id].settlementId * 2 + (f.sex === "F" ? 1 : 0);
    let list = singles.get(key);
    if (!list) singles.set(key, (list = []));
    list.push(id);
  }
  for (const id of w.alive) {
    const f = w.figures[id];
    if (!eligible(f)) continue; // may have married earlier this tick
    if (!rng.chance(m.seekPpmPerMonth)) continue;
    const age = w.ageYears(f, tick);
    const key = w.state[id].settlementId * 2 + (f.sex === "F" ? 0 : 1);
    const pool = (singles.get(key) ?? []).filter((c) => {
      const cf = w.figures[c];
      return eligible(cf) && Math.abs(w.ageYears(cf, tick) - age) <= m.maxAgeGap && !w.related(id, c);
    });
    if (pool.length > 0) {
      w.marry(tick, id, rng.pick(pool), []);
    } else if (rng.chance(m.commonerSpousePpm)) {
      // Promote a commoner from the background population.
      const sex: Sex = f.sex === "M" ? "F" : "M";
      const spouseAge = Math.max(minAge({ sex } as Figure), Math.min(sex === "F" ? 40 : 60, age + rng.range(-8, 8)));
      const sid = w.state[id].settlementId;
      const spouse = w.addFigure(
        {
          givenName: w.givenName(sex, new Set()),
          houseId: -1,
          sex,
          origin: "commoner" as Origin,
          birthTick: tick - spouseAge * TICKS_PER_YEAR - rng.int(TICKS_PER_YEAR),
          fatherId: null,
          motherId: null,
          birthSettlementId: sid,
        },
        sid,
      );
      spouse.houseId = w.addHouse(tick, spouse.id).id;
      w.marry(tick, id, spouse.id, []);
    }
  }
}

function births(w: World, tick: Tick): void {
  const fert = w.content.demography.fertility;
  const rng = w.rngBirth;
  const count = w.alive.length; // children born this tick are not iterated
  for (let i = 0; i < count; i++) {
    const id = w.alive[i];
    const mother = w.figures[id];
    if (mother.sex !== "F" || mother.deathTick !== null) continue;
    const st = w.state[id];
    if (st.spouseId === null || st.sterile || w.state[st.spouseId].sterile) continue;
    const age = w.ageYears(mother, tick);
    if (age < fert.minAge || age > fert.maxAge) continue;
    if (tick - st.lastBirthTick < fert.postpartumMonths + 9) continue;
    let p = fert.conceptionPpmPerMonth;
    if (age > fert.declineFromAge) {
      p = Math.floor((p * (fert.maxAge - age)) / (fert.maxAge - fert.declineFromAge));
    }
    if (!rng.chance(p)) continue;
    const father = w.figures[st.spouseId];
    const sex: Sex = rng.int(2) === 0 ? "M" : "F";
    const siblingNames = new Set(
      mother.childIds.filter((c) => w.figures[c].deathTick === null).map((c) => w.figures[c].givenName),
    );
    const child = w.addFigure(
      {
        givenName: w.givenName(sex, siblingNames),
        houseId: father.houseId, // patrilineal for now (future: per-culture rule)
        sex,
        origin: "born",
        birthTick: tick,
        fatherId: father.id,
        motherId: mother.id,
        birthSettlementId: st.settlementId,
      },
      st.settlementId,
    );
    mother.childIds.push(child.id);
    father.childIds.push(child.id);
    st.lastBirthTick = tick;
    const ev = w.addEvent({
      tick,
      type: "birth",
      place: st.settlementId,
      participants: [
        { kind: "figure", id: child.id, role: "child" },
        { kind: "figure", id: mother.id, role: "mother" },
        { kind: "figure", id: father.id, role: "father" },
      ],
      causes: [],
    });
    if (rng.chance(w.content.demography.childbirthDeathPpm)) {
      w.kill(tick, mother.id, "childbirth", [ev.id]);
    }
  }
}

export function simulate(config: SimConfig, content: Content): History {
  const w = new World(config, content);
  generateSettlements(w);
  generateFounders(w);
  const endTick = config.years * TICKS_PER_YEAR;
  for (let tick = 1; tick <= endTick; tick++) {
    disasters(w, tick);
    deaths(w, tick);
    marriages(w, tick);
    births(w, tick);
    if (tick % TICKS_PER_YEAR === 0) w.alive = w.alive.filter((id) => w.figures[id].deathTick === null);
  }
  return {
    schemaVersion: SCHEMA_VERSION,
    meta: { generator: "strata", generatorVersion: GENERATOR_VERSION, config, ticksPerYear: TICKS_PER_YEAR, endTick },
    settlements: w.settlements,
    houses: w.houses,
    figures: w.figures,
    events: w.events,
  };
}
