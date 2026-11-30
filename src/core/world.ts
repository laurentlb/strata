// Mutable simulation state + helpers shared by all systems.

import { Rng } from "./rng";
import {
  Content,
  DeathCause,
  FadeReason,
  Figure,
  House,
  HouseOrigin,
  Id,
  Route,
  Settlement,
  Sex,
  Site,
  Legend,
  Artifact,
  SimConfig,
  TICKS_PER_YEAR,
  Terrain,
  Tick,
  Title,
  Traits,
  TRAIT_NAMES,
  Village,
  WorldEvent,
} from "./types";

export interface Grudge {
  target: Id; // believed culprit
  causeEventId: Id; // the wrong that caused it (death, accusation, usurpation…)
  sinceTick: Tick;
  victim: Id | null; // whose death is being avenged, if any
}

export interface PendingAccusation {
  atTick: Tick;
  murderEventId: Id;
  victim: Id;
  killer: Id;
}

/** Transient per-figure state, not exported. Parallel to figures[] (same index = id). */
export interface FigureState {
  settlementId: Id;
  spouseId: Id | null; // current living spouse
  lastBirthTick: Tick;
  celibate: boolean;
  sterile: boolean;
  widowedTick: Tick; // mourning: no remarriage within a year
}

export interface Outbreak {
  eventId: Id;
  untilTick: Tick;
}

export interface Neighbor {
  to: Id;
  cost: number;
}

export class World {
  terrain!: Terrain;
  readonly settlements: Settlement[] = [];
  readonly routes: Route[] = [];
  neighbors: Neighbor[][] = []; // by settlement
  /** Settlements reachable within the marriage search radius (incl. self), by settlement. */
  nearby: Id[][] = [];
  bgPop: number[] = [];
  readonly villages: Village[] = [];
  /** Current population of each village (0 when deserted). */
  villagePopNow: number[] = [];
  readonly houses: House[] = [];
  readonly figures: Figure[] = [];
  readonly state: FigureState[] = [];
  readonly events: WorldEvent[] = [];
  /** Figures alive and still in the record (not faded). Pruned yearly. */
  active: Id[] = [];
  famines: (Outbreak | null)[] = [];
  plague: { eventId: Id; untilTick: Tick; settlements: boolean[] } | null = null;
  readonly titles: Title[] = [];
  readonly sites: Site[] = [];
  readonly legends: Legend[] = [];
  readonly artifacts: Artifact[] = [];
  /** Current culture of each settlement's people. */
  settlementCulture: Id[] = [];
  /** Wealth in marks, by house id. */
  wealth = new Map<Id, number>();
  /** Open debts: borrower house → lender house. */
  debts = new Map<Id, { lender: Id; amount: number; sinceTick: Tick; eventId: Id }>();
  /** Artifacts held, by figure. */
  possessions = new Map<Id, Id[]>();
  localSaints: { name: string; place: Id; legendId: Id }[] = [];
  /** Current loves: both directions. */
  loves = new Map<Id, { partner: Id; eventId: Id; sinceTick: Tick }>();
  /** Lost loves remembered (for rekindled affairs). */
  oldFlames = new Map<Id, { partner: Id; eventId: Id }>();
  /** Love matches: married couples who chose each other (for grief). */
  loveMatches = new Set<string>();
  /** Regencies: minor holder → regent mother. */
  regents = new Map<Id, { regent: Id; untilTick: Tick; eventId: Id }>();
  /** Allied realm pairs "a:b" → alliance event id. */
  alliances = new Map<string, Id>();
  /** Ongoing rebellions by realm id. */
  rebellions = new Map<Id, { eventId: Id; leader: Id; rebels: Id[]; lordships: Id[]; untilTick: Tick; rebelWins: number; loyalWins: number }>();
  /** Events a figure suffered from the king (executions of kin…), used for loyalty. */
  kingWrongs = new Map<Id, number>();
  /** Event ids by participating figure (for fame, legends). */
  eventsByFigure = new Map<Id, Id[]>();
  /** Friendship pairs "a:b" → friendship event id. Use addFriendship/endFriendship to keep the index in sync. */
  friendships = new Map<string, Id>();
  private friendIndex = new Map<Id, Id[]>();
  /** Ongoing secret affairs, by the woman's id. */
  affairs = new Map<Id, { lover: Id; eventId: Id; untilTick: Tick }>();
  /** Titles currently held, by figure. */
  titlesOf = new Map<Id, Id[]>();
  grudges = new Map<Id, Grudge[]>();
  /** Rivalry pairs as "a:b" with a < b, value = rivalry event id. */
  rivalries = new Map<string, Id>();
  lastDramaTick = new Map<Id, Tick>();
  pendingAccusations: PendingAccusation[] = [];
  /** Feuding house pairs "a:b" (a < b) → feud event id. */
  feuds = new Map<string, { eventId: Id; lastKillTick: Tick; kills: number }>();

  private readonly streams = new Map<string, Rng>();

  constructor(readonly config: SimConfig, readonly content: Content) {}

  /** One RNG stream per subsystem (see Rng.stream). */
  rng(name: string): Rng {
    let r = this.streams.get(name);
    if (!r) this.streams.set(name, (r = Rng.stream(this.config.seed, name)));
    return r;
  }

  // ---- queries ----

  isActive(id: Id): boolean {
    const f = this.figures[id];
    return f.deathTick === null && f.fadeTick === null;
  }

  ageYears(f: Figure, tick: Tick): number {
    return Math.floor((tick - f.birthTick) / TICKS_PER_YEAR);
  }

  currentHead(houseId: Id): Id | null {
    const h = this.houses[houseId];
    if (h.heads.length === 0) return null;
    const id = h.heads[h.heads.length - 1].figureId;
    return this.isActive(id) ? id : null;
  }

  /** Basic marriageability shared by every marriage path (alive, single, not celibate, out of mourning). */
  canMarry(id: Id, tick: Tick): boolean {
    const st = this.state[id];
    return this.isActive(id) && st.spouseId === null && !st.celibate && tick - st.widowedTick >= TICKS_PER_YEAR;
  }

  friendsOf(id: Id): Id[] {
    return this.friendIndex.get(id) ?? [];
  }

  addFriendship(a: Id, b: Id, eventId: Id): void {
    this.friendships.set(this.pairKey(a, b), eventId);
    this.friendIndex.set(a, [...this.friendsOf(a), b]);
    this.friendIndex.set(b, [...this.friendsOf(b), a]);
  }

  endFriendship(a: Id, b: Id): void {
    this.friendships.delete(this.pairKey(a, b));
    this.friendIndex.set(a, this.friendsOf(a).filter((x) => x !== b));
    this.friendIndex.set(b, this.friendsOf(b).filter((x) => x !== a));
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

  // ---- mutations ----

  addEvent(e: Omit<WorldEvent, "id">): WorldEvent {
    const ev: WorldEvent = { id: this.events.length, ...e };
    this.events.push(ev);
    for (const p of ev.participants) {
      if (p.kind !== "figure") continue;
      const list = this.eventsByFigure.get(p.id);
      if (list) list.push(ev.id);
      else this.eventsByFigure.set(p.id, [ev.id]);
    }
    return ev;
  }

  addHouse(tick: Tick, founderId: Id, origin: HouseOrigin, name?: string, parentHouseId: Id | null = null): House {
    const h: House = {
      id: this.houses.length,
      name: name ?? this.uniqueSurname(this.figures[founderId]?.culture ?? 0),
      founderId,
      foundedTick: tick,
      origin,
      parentHouseId,
      heads: [],
      occupation: origin === "founder" || origin === "cadet" ? "knight" : origin === "commoner" ? "peasant" : "yeoman",
      // Aligned with the decades of the history: one empty entry per decade already recorded before this house existed.
      wealthByDecade: new Array(tick > 0 ? Math.ceil(tick / (10 * TICKS_PER_YEAR)) : 0).fill(null),
    };
    this.houses.push(h);
    this.wealth.set(h.id, this.content.economy.startWealth[h.occupation] ?? 0);
    return h;
  }

  private usedSurnames = new Map<string, number>();
  /** Surnames are reused only once the pool is exhausted; repeats get a distinguishing epithet later. */
  uniqueSurname(culture: Id): string {
    const pool = this.content.cultures[culture]?.surnames ?? this.content.names.surnames;
    const rng = this.rng("names");
    let best = rng.pick(pool);
    for (let i = 0; i < 8 && (this.usedSurnames.get(best) ?? 0) > 0; i++) {
      const c = rng.pick(pool);
      if ((this.usedSurnames.get(c) ?? 0) < (this.usedSurnames.get(best) ?? 0)) best = c;
    }
    this.usedSurnames.set(best, (this.usedSurnames.get(best) ?? 0) + 1);
    return best;
  }

  addFigure(
    f: Omit<
      Figure,
      "id" | "spouseIds" | "childIds" | "deathTick" | "deathCause" | "fadeTick" | "fadeReason" | "traits" | "biologicalFatherId" | "burialSiteId" | "epithet" | "office" | "culture"
    >,
    settlementId: Id,
  ): Figure {
    // Children take their father's culture; founders and commoners the culture of the land.
    const culture = f.fatherId !== null ? this.figures[f.fatherId].culture : (this.settlementCulture[settlementId] ?? 0);
    const fig: Figure = {
      id: this.figures.length,
      ...f,
      culture,
      traits: this.inheritTraits(f.fatherId, f.motherId, culture),
      biologicalFatherId: null,
      burialSiteId: null,
      epithet: null,
      office: null,
      deathTick: null,
      deathCause: null,
      fadeTick: null,
      fadeReason: null,
      spouseIds: [],
      childIds: [],
    };
    this.figures.push(fig);
    const d = this.content.demography;
    const traits = this.rng("traits");
    this.state.push({
      settlementId,
      spouseId: null,
      lastBirthTick: -10000,
      celibate: fig.origin === "born" && traits.int(100) < d.marriage.neverMarryPct,
      sterile: traits.int(100) < d.fertility.sterilePct,
      widowedTick: -10000,
    });
    this.active.push(fig.id);
    return fig;
  }

  /** Founders: random (triangular). Children: regress to the parents' mean, plus noise → family temperaments. */
  inheritTraits(fatherId: Id | null, motherId: Id | null, culture?: Id): Traits {
    const rng = this.rng("traits");
    const t = {} as Traits;
    const c = culture ?? (fatherId !== null ? this.figures[fatherId].culture : 0);
    const bias = this.content.cultures[c]?.traitBias;
    for (const k of TRAIT_NAMES) {
      const noise = Math.trunc((rng.range(-100, 100) + rng.range(-100, 100)) / 2);
      // A people's leanings (Velsk boldness, Caerwyn piety…): in full for founders, a nudge for each child.
      const lean = bias ? bias[k] : 0;
      if (fatherId === null || motherId === null) t[k] = Math.max(-100, Math.min(100, noise + lean));
      else {
        const parents = Math.trunc((this.figures[fatherId].traits[k] + this.figures[motherId].traits[k]) / 2);
        t[k] = Math.max(-100, Math.min(100, Math.trunc(parents / 2) + Math.trunc((noise * 3) / 4) + Math.trunc(lean / 2)));
      }
    }
    return t;
  }

  pairKey(a: Id, b: Id): string {
    return a < b ? `${a}:${b}` : `${b}:${a}`;
  }

  markDrama(tick: Tick, ...ids: Id[]): void {
    for (const id of ids) this.lastDramaTick.set(id, tick);
  }

  addGrudge(holder: Id, g: Grudge): void {
    if (holder === g.target || !this.isActive(holder)) return;
    const list = this.grudges.get(holder) ?? [];
    if (list.some((x) => x.target === g.target && x.victim === g.victim)) return;
    list.push(g);
    this.grudges.set(holder, list);
  }

  givenName(sex: Sex, avoid: Set<string>, culture = 0): string {
    const c = this.content.cultures[culture];
    const list = c ? (sex === "M" ? c.male : c.female) : sex === "M" ? this.content.names.male : this.content.names.female;
    const rng = this.rng("names");
    let name = rng.pick(list);
    for (let i = 0; i < 4 && avoid.has(name); i++) name = rng.pick(list);
    return name;
  }

  marry(tick: Tick, a: Id, b: Id, causes: Id[], data?: Record<string, number>): WorldEvent {
    const fa = this.figures[a];
    const fb = this.figures[b];
    const husband = fa.sex === "M" ? fa : fb;
    const wife = fa.sex === "M" ? fb : fa;
    // Patrilocal residence, unless the wife holds a title: then the husband comes to her seat.
    if ((this.titlesOf.get(wife.id) ?? []).length > 0) this.state[husband.id].settlementId = this.state[wife.id].settlementId;
    else this.state[wife.id].settlementId = this.state[husband.id].settlementId;
    this.state[a].spouseId = b;
    this.state[b].spouseId = a;
    fa.spouseIds.push(b);
    fb.spouseIds.push(a);
    return this.addEvent({
      tick,
      type: "marriage",
      place: this.state[husband.id].settlementId,
      participants: [
        { kind: "figure", id: husband.id, role: "husband" },
        { kind: "figure", id: wife.id, role: "wife" },
      ],
      causes,
      ...(data ? { data } : {}),
    });
  }

  /** Low-level: mark dead and log. Use systems/houses `onDeath` hooks via `die` in sim. */
  kill(tick: Tick, id: Id, cause: DeathCause, causes: Id[], extra?: Record<string, string | number>): WorldEvent | null {
    const f = this.figures[id];
    if (!this.isActive(id)) return null;
    f.deathTick = tick;
    f.deathCause = cause;
    const st = this.state[id];
    if (st.spouseId !== null) {
      this.state[st.spouseId].spouseId = null;
      this.state[st.spouseId].widowedTick = tick;
      st.spouseId = null;
    }
    return this.addEvent({
      tick,
      type: "death",
      place: st.settlementId,
      participants: [{ kind: "figure", id, role: "deceased" }],
      causes,
      data: { cause, age: this.ageYears(f, tick), ...extra },
    });
  }

  /** The figure leaves the record (lives on in the background population). */
  fade(tick: Tick, id: Id, reason: FadeReason, causes: Id[]): WorldEvent | null {
    const f = this.figures[id];
    if (!this.isActive(id)) return null;
    f.fadeTick = tick;
    f.fadeReason = reason;
    // The marriage persists in reality, but the remaining spouse is now effectively single in the record.
    const st = this.state[id];
    if (st.spouseId !== null) {
      this.state[st.spouseId].spouseId = null;
      st.spouseId = null;
    }
    return this.addEvent({
      tick,
      type: "fade",
      place: st.settlementId,
      participants: [{ kind: "figure", id, role: "subject" }],
      causes,
      data: { reason },
    });
  }
}
