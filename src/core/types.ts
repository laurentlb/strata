// History schema: the contract between the simulation, the Atlas and game
// developers. Bump SCHEMA_VERSION on any incompatible change.

export const SCHEMA_VERSION = 10;
export const GENERATOR_VERSION = "0.10.0";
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
  | "plague"
  | "murdered" // killed in secret or by an assassin
  | "slain" // killed openly (duel, brawl, vengeance)
  | "executed"
  | "battle"
  | "grief"; // died of a broken heart

export type FadeReason = "church" | "emigrated" | "service" | "obscurity" | "married_away" | "household" | "exiled";

/** Personality axes, integers in [-100, 100]. */
export interface Traits {
  ambition: number;
  vengefulness: number;
  greed: number; // negative = generous
  boldness: number; // negative = cautious
  piety: number;
  honesty: number;
}

export const TRAIT_NAMES = ["ambition", "vengefulness", "greed", "boldness", "piety", "honesty"] as const;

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
  /** Resources of the surrounding land (grain, timber, wool, stone, iron, silver, fish, salt). */
  resources: Resource[];
  /** Trade value: roads, sea, river, rare goods. Markets concentrate wealth. */
  trade: number;
  /** Yearly income produced here (rents + trade), in marks, at each decade boundary. */
  prosperityByDecade: number[];
  /** Culture of the people (index into History.cultures) at each decade boundary. */
  cultureByDecade: Id[];
}

/** A daughter village of a town: founded, grown, burned, deserted, resettled. */
export interface Village {
  id: Id;
  name: string;
  parentId: Id; // the town whose land it was cleared from
  x: number;
  y: number;
  cell: number;
  quality: number; // 0-100: how good the land is (poor land is deserted first)
  capacity: number;
  foundedTick: Tick;
  founderId: Id | null;
  namedFor: Id | null; // the founder, when the place bears his name
  abandonedTick: Tick | null; // null while inhabited (or resettled)
  abandonedCause: string | null; // plague, famine, war, drift, enclosure, poor soil
  resettledTicks: Tick[];
  /** Population at each decade boundary (null before founding, 0 while deserted). */
  populationByDecade: (number | null)[];
  /** Blows suffered (for the cause of desertion). */
  shocks: { tick: Tick; cause: string }[];
}

export type Resource = "grain" | "timber" | "wool" | "stone" | "iron" | "silver" | "fish" | "salt";

export type Occupation = "landed" | "knight" | "merchant" | "craftsman" | "steward" | "yeoman" | "peasant";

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
  /** How the house lives. Changes when a merchant house buys land, or a lord's house is ruined. */
  occupation: Occupation;
  /** Wealth in silver marks at each decade boundary from the start of the history (null before the house existed; negative = in debt). */
  wealthByDecade: (number | null)[];
}

export type ArtifactKind = "crown" | "seal" | "sword" | "ring" | "brooch" | "chalice" | "reliquary" | "tapestry" | "book" | "helm";

export type ArtifactHow =
  | "made"
  | "inherited"
  | "regalia" // passed with a crown
  | "dowry"
  | "gift"
  | "looted"
  | "stolen"
  | "sold"
  | "donated"
  | "seized";

/** Where an artifact ends up. */
export type ArtifactFate =
  | { kind: "held"; figureId: Id }
  | { kind: "buried"; siteId: Id; withFigure: Id }
  | { kind: "treasury"; siteId: Id } // an abbey or convent
  | { kind: "lost"; settlementId: Id; siteId: Id | null; how: string } // lost on a battlefield, in a river…
  | { kind: "hoard"; settlementId: Id; hiddenBy: Id } // hidden, its owner died with the secret
  | { kind: "unknown" };

export interface Artifact {
  id: Id;
  kind: ArtifactKind;
  name: string;
  material: string;
  description: string;
  makerId: Id | null; // a craftsman figure, when known
  makerName: string;
  madeTick: Tick;
  madeAt: Id; // settlement
  value: number; // marks
  /** Every owner in order (figure or site), with how it came to them. */
  owners: { tick: Tick; figureId: Id | null; siteId: Id | null; how: ArtifactHow; eventId: Id | null }[];
  fate: ArtifactFate;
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
  traits: Traits;
  /** Hidden truth: the real father when it is not the recorded one (affair). Null otherwise. */
  biologicalFatherId: Id | null;
  /** Where the figure was buried, if known. */
  burialSiteId: Id | null;
  /** What they came to be called ("the Bold", "II", "the Younger"), earned by public deeds. */
  epithet: string | null;
  /** Religious office, if the figure took vows ("Abbess of St. Hilda's"). */
  office: string | null;
  /** Culture (index into History.cultures): the father's, or the land's for founders and commoners. */
  culture: Id;
}

/** A people: names, laws and leanings (public part, in the history file). */
export interface CultureInfo {
  id: Id;
  name: string;
  adjective: string;
  law: SuccessionLaw;
}

export type LegendKind = "hero" | "ghost" | "saint" | "haunted_field" | "curse" | "cursed";

/** A tale told about the past. Each version is marked against the truth. */
export interface Legend {
  id: Id;
  kind: LegendKind;
  subjectKind: "figure" | "event" | "artifact";
  subjectId: Id;
  place: Id;
  originEventIds: Id[];
  versions: { tick: Tick; text: string; truth: "true" | "exaggerated" | "distorted" | "invented" }[];
  scapegoatId: Id | null; // for curses: who was blamed
}

export type SiteKind = "chapel" | "abbey" | "convent" | "castle" | "battlefield";

export interface Site {
  id: Id;
  kind: SiteKind;
  name: string;
  settlementId: Id;
  foundedTick: Tick;
  founderId: Id | null;
  houseId: Id | null; // family chapels belong to a house
  ruinedTick: Tick | null;
  burials: { figureId: Id; tick: Tick }[];
}

export type TitleKind = "lordship" | "realm";
export type TitleHow =
  | "founding"
  | "inheritance"
  | "female_line"
  | "daughter" // a daughter inherits under male-preference law
  | "grant"
  | "usurpation"
  | "election"
  | "conquest"
  | "purchase" // bought from an impoverished lord
  | "rebellion" // a king overthrown by his vassals
  | "independence" // a new realm proclaimed by rebels
  | "confiscation"; // taken from a defeated rebel

/** Succession law of a realm (and of its lordships). */
export type SuccessionLaw = "agnatic" | "male_preference" | "elective"; // elective: the house picks its ablest man (tanistry)

export interface Title {
  id: Id;
  name: string; // e.g. "Lordship of Ashford", "Kingdom of Ashford"
  kind: TitleKind;
  seat: Id; // settlement
  holders: { figureId: Id; fromTick: Tick; how: TitleHow }[];
  /** For lordships: the realm they belong to, over time. */
  lieges: { realmId: Id; fromTick: Tick }[];
  /** Realms only: succession law (lordships follow their realm's law). */
  law: SuccessionLaw | null;
  /** Realms only: when the realm was proclaimed (0 for original realms). */
  foundedTick: Tick;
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
  | "migration"
  | "title" // a title changes hands (inheritance, grant…)
  | "usurpation"
  | "rivalry"
  | "duel"
  | "plot" // a failed murder plot, discovered
  | "murder"
  | "accusation" // someone is blamed for a death (true or false)
  | "vengeance" // an attack motivated by a grudge
  | "feud" // two houses enter a blood feud
  | "reconciliation"
  | "execution"
  | "war"
  | "battle"
  | "conquest"
  | "peace"
  | "friendship"
  | "affair" // begins in secret; data.discovered when found out
  | "betrayal" // a friend's betrayal comes to light
  | "foundation" // a site is founded or built
  | "ruin" // a site is destroyed or abandoned
  | "legend" // a tale is first told
  | "love" // two young people fall in love
  | "elopement" // they marry against their families' will
  | "heartbreak" // the beloved marries another, or dies
  | "regency" // a mother governs for her young son
  | "vows" // takes religious vows (abbess, abbot)
  | "alliance" // two kings bind their realms by a marriage
  | "rebellion" // vassals rise against their king
  | "deposition" // a king is overthrown
  | "independence" // rebels proclaim a new realm
  | "submission" // a rebellion is crushed
  | "loan" // a house borrows from a richer one
  | "default" // a debt is not repaid
  | "sale" // a lordship is sold
  | "ruin" // (also used for sites) a house loses its fortune
  | "ennoblement" // a merchant house enters the nobility
  | "artifact" // an artifact is made, taken, lost, given, hidden…
  | "discovery" // someone learns a secret (hidden)
  | "blackmail" // a knower sells his silence (hidden)
  | "revelation" // a secret comes out
  | "confession" // a deathbed confession
  | "challenge" // a succession is disputed (a secret bastard)
  | "conspiracy" // formed (hidden) or exposed by an informer
  | "coup" // conspirators strike
  | "village"; // a village is founded, burned, abandoned or resettled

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

/** A secret: who did it, who learned the truth (and how), who believed a lie. */
export interface SecretRecord {
  id: Id;
  kind: "murder" | "affair" | "parentage" | "theft";
  culprit: Id;
  victim: Id;
  accomplice: Id | null;
  eventId: Id; // the hidden act
  known: { id: Id; tick: Tick; how: string; eventId: Id | null }[];
  rumours: { holder: Id; blamed: Id; tick: Tick; from: Id; eventId: Id }[];
  revealedTick: Tick | null;
  revealedBy: Id | null;
  blackmail: { blackmailer: Id; tick: Tick }[];
}

export type GoalKind = "avenge" | "score" | "seize" | "conspire" | "extort" | "silence" | "longing";

/** What someone wanted, from when to when, and how it ended. */
export interface Goal {
  id: Id;
  holder: Id;
  kind: GoalKind;
  target: Id; // the person the goal is about
  victim: Id | null; // whose death is avenged
  titleId: Id | null; // what a plot was for
  since: Tick;
  until: Tick | null; // null: still pursued at the end of the history
  outcome: "achieved" | "failed" | "betrayed" | "target died" | "died first" | "peace" | "gave up" | "ongoing" | "lost" | "exposed";
  causeEventId: Id | null;
  /** The goal rests on a false belief (a wrong accusation, a twisted rumour). */
  mistaken: boolean;
  /** Hidden from the public record (plots, blackmail, a secret love). */
  secret: boolean;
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
  cultures: CultureInfo[];
  settlements: Settlement[];
  villages: Village[];
  routes: Route[];
  houses: House[];
  titles: Title[];
  sites: Site[];
  legends: Legend[];
  artifacts: Artifact[];
  figures: Figure[];
  events: WorldEvent[];
  secrets: SecretRecord[];
  goals: Goal[];
}

export interface NamesContent {
  male: string[];
  female: string[];
  surnames: string[];
  settlementPrefixes: string[];
  settlementSuffixes: string[];
  saints: string[];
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
    /** Younger sons cannot marry before this age (they waited for means); eldest sons can. */
    youngMenUntilAge: number;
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
  villages: {
    foundAtPressurePct: number;
    foundPct: number;
    maxPerTown: number;
    settlersMin: number;
    settlersMax: number;
    capacityPerFertility: number;
    growthPct: number;
    plagueLossPct: number;
    famineLossPct: number;
    burnPct: number;
    pullBelowPct: number;
    pullPct: number;
    enclosurePermille: number;
    resettlePct: number;
    namedFounderPct: number;
    badHarvestPermille: number;
    desertBelowPct: number;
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

export interface DramaContent {
  /** Years a figure stays anchored in the record after taking part in a drama event. */
  storyAnchorYears: number;
  rivalryPpmPerMonth: number;
  duelPpmPerMonth: number;
  duelDeathPct: number;
  plotPpmPerMonth: number;
  plotSuccessPct: number;
  plotSecretPct: number;
  /** Chance a secret murder eventually gets someone accused. */
  suspicionPct: number;
  /** Chance an accusation names the true killer. */
  accusationTruePct: number;
  vengeancePpmPerMonth: number;
  vengeanceKillPct: number;
  vengeanceAttackerDiesPct: number;
  grudgeYears: number;
  /** % chance a grudge passes to a son when its holder dies. */
  grudgeInheritPct: number;
  usurpationScale: number;
  reconciliationPctPerYear: number;
  executionPct: number;
  realmsPer10Settlements: number;
  warPpmPerYear: number;
  battlePpmPerMonth: number;
  battleDeathPctLoser: number;
  battleDeathPctWinner: number;
  conquestPct: number;
}

export interface SocialContent {
  friendshipPpmPerMonth: number;
  maxFriends: number;
  /** % of friends who take up a grudge when their friend is killed. */
  friendAvengesPct: number;
  affairPpmPerMonth: number;
  affairMonthsMin: number;
  affairMonthsMax: number;
  /** % chance a child conceived during an affair is the lover's. */
  affairChildPct: number;
  affairDiscoveryPpmPerMonth: number;
  /** % of affairs where the lover is the husband's friend. */
  affairWithFriendPct: number;
  chapelPpmPerYear: number;
  abbeyPpmPerYear: number;
  castlePpmPerYear: number;
  slightCastleOnConquestPct: number;
}

export interface LegendsContent {
  delayYearsMin: number;
  delayYearsMax: number;
  ghostPctSecret: number;
  ghostPctOpen: number;
  saintMinPiety: number;
  saintPct: number;
  heroMinFame: number;
  heroPct: number;
  battleMinDead: number;
  battlePct: number;
  cursePct: number;
  retellYears: number;
  driftPct: number;
  /** % of new chapels dedicated to a local saint when one exists. */
  localSaintDedicationPct: number;
}

export interface LoveContent {
  lovePpmPerMonth: number;
  loveMarriagePctPerMonth: number;
  /** % chance per month that forbidden lovers elope (scaled by boldness). */
  elopePctPerMonth: number;
  loveYears: number;
  /** % chance a heartbroken person never marries / takes vows. */
  heartbreakVowsPct: number;
  /** % chance the survivor of a love match dies of grief within two years. */
  griefDeathPct: number;
  /** % of affairs that rekindle an old love when one exists nearby. */
  oldFlameAffairPct: number;
  /** % chance an heir of a titled house has an arranged (alliance) marriage instead of choosing. */
  arrangedHeirPct: number;
}

export interface WomenContent {
  /** % of realms with male-preference succession (daughters inherit before cousins). */
  malePreferenceRealmsPct: number;
  /** A regent mother cuts usurpation odds by this %, scaled by her boldness and ambition. */
  regentProtectionPct: number;
  /** Monthly ppm that an ambitious mother plots against the heir who stands before her son. */
  motherPlotPpmPerMonth: number;
  /** % chance a vengeful, bold woman avenges with poison herself instead of waiting for a son. */
  poisonVengeancePct: number;
  vowsPpmPerYear: number;
}

export interface PoliticsContent {
  rebellionPpmPerYear: number;
  rebellionMinYears: number;
  rebellionMaxYears: number;
  /** Loyalty below which a lord is discontented. */
  discontentThreshold: number;
  rebelBattlePpmPerMonth: number;
  /** % of rebel victories that end in deposition (vs. independence) when the leader has no claim. */
  depositionPct: number;
  alliancePpmPerYear: number;
  /** A king who takes his rival's capital takes his crown. */
  seatConquestTakesCrown: number;
}

export interface EconomyContent {
  /** Marks of rent per 100 inhabitants per year (the lord's share). */
  rentPer100: number;
  /** Fraction (%) of trade value turned into merchant income. */
  tradeYieldPct: number;
  kingTaxPct: number;
  /** Yearly upkeep per household member by occupation. */
  upkeep: Record<string, number>;
  startWealth: Record<string, number>;
  /** Fixed yearly income by occupation (non-landed). */
  wage: Record<string, number>;
  dowryPct: number;
  /** % of its fortune a house spends each year on display and hospitality (scaled by greed). */
  lifestylePct: number;
  loanInterestPct: number;
  defaultAfterYears: number;
  /** A merchant house this rich may buy a lordship from a lord this poor. */
  purchaseMinWealth: number;
  sellerMaxWealth: number;
  ennobleWealth: number;
  ruinDebt: number;
  costs: Record<string, number>;
  /** Mortality multipliers (%) for the poor and the rich. */
  poorMortalityPct: number;
  richMortalityPct: number;
}

export interface ArtifactsContent {
  commissionPpmPerYear: number;
  weddingGiftPct: number;
  victorySwordPct: number;
  graveGoodsPct: number;
  lootPct: number;
  lostInBattlePct: number;
  theftPpmPerYear: number;
  donatePct: number;
  hoardPct: number;
  salePct: number;
}

export interface CultureContent {
  name: string;
  adjective: string;
  law: SuccessionLaw;
  tradeBonusPct: number;
  traitBias: Traits;
  male: string[];
  female: string[];
  surnames: string[];
  prefixes: string[];
  suffixes: string[];
  /** Village name templates: {G}/{g} founder's name, {T} the town, {P} a prefix, {S}/{s} a saint. */
  villages: string[];
}

export interface Content {
  cultures: CultureContent[];
  economy: EconomyContent;
  artifacts: ArtifactsContent;
  love: LoveContent;
  women: WomenContent;
  politics: PoliticsContent;
  legends: LegendsContent;
  social: SocialContent;
  names: NamesContent;
  demography: DemographyContent;
  houses: HousesContent;
  drama: DramaContent;
}

export const DEFAULT_CONFIG: SimConfig = {
  seed: 1,
  years: 200,
  startYear: 1000,
  settlementCount: 30,
  foundingHouseholds: 90,
};
