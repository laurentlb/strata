// History schema: the contract between the simulation, the Atlas and game
// developers. Bump SCHEMA_VERSION on any incompatible change.

export const SCHEMA_VERSION = 1;
export const GENERATOR_VERSION = "0.1.0";
export const TICKS_PER_YEAR = 12;

/** Months since the start of the simulation. */
export type Tick = number;
export type Id = number;

export type Sex = "M" | "F";

/** How a figure entered the history. Only "born" figures are unbiased samples for demographics. */
export type Origin = "founder" | "born" | "commoner";

export type DeathCause =
  | "childhood_illness"
  | "illness"
  | "accident"
  | "old_age"
  | "childbirth"
  | "famine"
  | "plague";

export interface Settlement {
  id: Id;
  name: string;
  x: number; // map units, integers
  y: number;
  foundedTick: Tick;
  population: number; // background population (statistical), at founding
}

export interface House {
  id: Id;
  name: string;
  founderId: Id;
  foundedTick: Tick;
}

export interface Figure {
  id: Id;
  givenName: string;
  houseId: Id;
  sex: Sex;
  origin: Origin;
  birthTick: Tick; // may be negative for founders / commoners born before the start
  deathTick: Tick | null;
  deathCause: DeathCause | null;
  fatherId: Id | null;
  motherId: Id | null;
  spouseIds: Id[]; // in marriage order
  childIds: Id[];
  birthSettlementId: Id;
}

export type EventType = "birth" | "death" | "marriage" | "famine" | "plague";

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

export interface SimConfig {
  seed: number;
  years: number;
  startYear: number;
  settlementCount: number;
  foundingHouseholds: number;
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
  settlements: Settlement[];
  houses: House[];
  figures: Figure[];
  events: WorldEvent[];
}

// ---- Content (setting data, swappable) ----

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
  famine: { ppmPerSettlementYear: number; durationMonths: number; mortalityMultiplierPct: number };
  plague: { ppmPerYear: number; spreadPct: number; durationMonths: number; extraMortalityPpmPerMonth: number };
}

export interface Content {
  names: NamesContent;
  demography: DemographyContent;
}

export const DEFAULT_CONFIG: SimConfig = {
  seed: 1,
  years: 200,
  startYear: 1000,
  settlementCount: 20,
  foundingHouseholds: 60,
};
