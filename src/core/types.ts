// History schema: the contract between the simulation, the Atlas and game
// developers. Bump SCHEMA_VERSION on any incompatible change.

export const SCHEMA_VERSION = 2;
export const GENERATOR_VERSION = "0.2.0";
export const TICKS_PER_YEAR = 12;

/** Months since the start of the simulation. */
export type Tick = number;
export type Id = number;

export type Sex = "M" | "F";

/** How a figure entered the history. Only "born" figures are unbiased samples for demographics. */
export type Origin = "founder" | "born" | "commoner" | "upstart";

export type DeathCause =
  | "childhood_illness"
  | "illness"
  | "accident"
  | "old_age"
  | "childbirth"
  | "famine"
  | "plague";

export type FadeReason = "church" | "emigrated" | "service" | "obscurity" | "married_away" | "household";

// ---- Terrain ----

export const BIOME = { water: 0, plains: 1, forest: 2, hills: 3, mountains: 4 } as const;
export type Biome = (typeof BIOME)[keyof typeof BIOME];

export interface Terrain {
  width: number; // cells
  height: number;
  cellSize: number; // map units per cell
  elevation: number[]; // 0..1000, row-major
  biome: Biome[];
  river: number[]; // 1 if a river flows through the cell
}

// ---- Entities ----

export interface Settlement {
  id: Id;
  name: string;
  x: number; // map units, integers
  y: number;
  cell: number; // terrain cell index
  foundedTick: Tick;
  capacity: number; // background population the land can feed
  /** Background population at each decade boundary (index = decade). */
  populationByDecade: number[];
}

export interface Route {
  id: Id;
  a: Id;
  b: Id;
  cost: number; // travel cost (terrain-weighted distance)
  sea: boolean;
}

export type HouseOrigin = "founder" | "commoner" | "upstart" | "cadet";

export interface House {
  id: Id;
  name: string;
  founderId: Id;
  foundedTick: Tick;
  origin: HouseOrigin;
  parentHouseId: Id | null; // for cadet branches
  /** Successive heads, in order. */
  heads: { figureId: Id; fromTick: Tick }[];
}

export interface Figure {
  id: Id;
  givenName: string;
  houseId: Id;
  sex: Sex;
  origin: Origin;
  birthTick: Tick; // may be negative for figures born before the start
  deathTick: Tick | null;
  deathCause: DeathCause | null;
  /** When the figure left the record (faded into the background population). */
  fadeTick: Tick | null;
  fadeReason: FadeReason | null;
  fatherId: Id | null;
  motherId: Id | null;
  spouseIds: Id[]; // in marriage order
  childIds: Id[];
  birthSettlementId: Id;
}

// ---- Events ----

export type EventType =
  | "birth"
  | "death"
  | "marriage"
  | "famine"
  | "plague"
  | "fade"
  | "rise" // a new family enters the record
  | "cadet" // a younger son founds a cadet branch
  | "succession" // new head of a house
  | "extinction" // a house dies out
  | "migration";

export type EntityKind = "figure" | "settlement" | "house";

export interface Participant {
  kind: EntityKind;
  id: Id;
  role: string;
}

export interface WorldEvent {
  id: Id;
  tick: Tick;
  type: EventType;
  place: Id | null; // settlement id
  participants: Participant[];
  /** Ids of earlier events that caused this one. */
  causes: Id[];
  data?: Record<string, string | number>;
}

// ---- Config & content ----

export interface SimConfig {
  seed: number;
  years: number;
  startYear: number;
  settlementCount: number;
  foundingHouseholds: number;
  /** Optional overrides of content tunables, e.g. {"houses.fadePctPerYear": 20}. For experiments. */
  overrides?: Record<string, number>;
}

export interface History {
  schemaVersion: number;
  meta: {
    generator: "strata";
    generatorVersion: string;
    config: SimConfig;
    ticksPerYear: number;
    endTick: Tick;
  };
  terrain: Terrain;
  settlements: Settlement[];
  routes: Route[];
  houses: House[];
  figures: Figure[];
  events: WorldEvent[];
}

export interface NamesContent {
  male: string[];
  female: string[];
  surnames: string[];
  settlementPrefixes: string[];
  settlementSuffixes: string[];
}

export interface DemographyContent {
  /** [ageYears, annual death probability in ppm] — applies from that age on. */
  mortalityPpmPerYear: [number, number][];
  childbirthDeathPpm: number;
  accidentPctOfAdultDeaths: number;
  marriage: {
    minAgeF: number;
    minAgeM: number;
    seekPpmPerMonth: number;
    maxAgeGap: number;
    /** When no suitable notable partner exists, chance to marry a commoner instead. */
    commonerSpousePpm: number;
    /** % of born figures who never marry. */
    neverMarryPct: number;
    /** Max route cost to look for a spouse in another settlement. */
    searchRadius: number;
  };
  fertility: {
    minAge: number;
    maxAge: number;
    conceptionPpmPerMonth: number;
    declineFromAge: number;
    postpartumMonths: number;
    /** % of figures (either sex) who cannot have children. */
    sterilePct: number;
  };
  famine: {
    /** Annual famine chance when the settlement is exactly at capacity; scales with (pop/cap)^2. */
    ppmPerYearAtCapacity: number;
    durationMonths: number;
    mortalityMultiplierPct: number;
    backgroundLossPct: number;
  };
  plague: {
    ppmPerYear: number;
    spreadPct: number;
    durationMonths: number;
    extraMortalityPpmPerMonth: number;
    backgroundLossPct: number;
  };
  background: {
    /** Logistic growth rate of the background population, ppm per year. */
    growthPpmPerYear: number;
    initialPctOfCapacity: number;
  };
}

export interface HousesContent {
  /** Age from which a figure who is not anchored (head, heir, their spouses, minors) may fade. */
  fadeFromAge: number;
  fadePctPerYear: number;
  /** When a married younger son would fade, chance he founds a cadet branch instead. */
  cadetPct: number;
  /** Target notable households per 1000 background population; upstarts fill the gap. */
  targetHouseholdsPer1000: number;
  risePpmPerYear: number;
  /** Chance per year that a household in a famine-struck settlement migrates. */
  famineMigrationPct: number;
}

export interface Content {
  names: NamesContent;
  demography: DemographyContent;
  houses: HousesContent;
}

export const DEFAULT_CONFIG: SimConfig = {
  seed: 1,
  years: 200,
  startYear: 1000,
  settlementCount: 30,
  foundingHouseholds: 90,
};
