// Legends: memorable events become tales that drift with each retelling.
// The world is realistic; its people are not. Heroes grow, culprits change,
// the murdered return as ghosts, plagues become curses, the pious become saints.
// Each legend keeps its versions, each marked against the truth, so the
// archaeologist can compare "what they tell" with "what happened".

import { Id, Legend, LegendKind, TICKS_PER_YEAR, Tick } from "../types";
import { World } from "../world";

interface Pending {
  atTick: Tick;
  kind: LegendKind;
  subject: Id; // figure (hero, ghost, saint), event (battle, plague)
  place: Id;
  origin: Id[];
}

const pending: WeakMap<World, Pending[]> = new WeakMap();
function queue(w: World): Pending[] {
  let q = pending.get(w);
  if (!q) pending.set(w, (q = []));
  return q;
}

/** Deeds of a figure, from the event index: what people would remember. */
function fame(w: World, id: Id): { score: number; kills: number; battles: number; foundations: number; titles: number } {
  let kills = 0;
  let battles = 0;
  let foundations = 0;
  let titles = 0;
  for (const eid of w.eventsByFigure.get(id) ?? []) {
    const e = w.events[eid];
    const role = e.participants.find((p) => p.kind === "figure" && p.id === id)?.role;
    if ((e.type === "duel" && role === "winner" && e.data?.fatal) || (e.type === "vengeance" && role === "avenger" && e.data?.outcome === "killed")) kills++;
    if (e.type === "battle") battles++;
    if (e.type === "foundation" && role === "founder") foundations++;
    if ((e.type === "title" && role === "holder") || (e.type === "usurpation" && role === "usurper") || (e.type === "conquest" && role === "conqueror")) titles++;
  }
  return { score: kills * 5 + battles * 3 + foundations * 4 + titles * 3, kills, battles, foundations, titles };
}

export function legendOnDeath(w: World, tick: Tick, id: Id, deathEventId: Id): void {
  const lc = w.content.legends;
  const rng = w.rng("legend-seed");
  const f = w.figures[id];
  const de = w.events[deathEventId];
  const place = w.state[id].settlementId;
  const delay = () => tick + rng.range(lc.delayYearsMin, lc.delayYearsMax) * TICKS_PER_YEAR;
  // Ghosts: lords and heads murdered — above all in secret.
  if (de.data?.cause === "murdered" && rng.int(100) < (de.data?.apparent ? lc.ghostPctSecret : lc.ghostPctOpen)) {
    queue(w).push({ atTick: delay(), kind: "ghost", subject: id, place, origin: [deathEventId, ...de.causes] });
    return;
  }
  const fm = fame(w, id);
  // Saints: the very pious who founded holy places.
  if (f.traits.piety >= lc.saintMinPiety && fm.foundations > 0 && rng.int(100) < lc.saintPct) {
    queue(w).push({ atTick: delay(), kind: "saint", subject: id, place, origin: [deathEventId] });
    return;
  }
  // Heroes: fighters remembered for their deeds.
  if (fm.kills + fm.battles >= 2 && fm.score >= lc.heroMinFame && rng.int(100) < lc.heroPct) {
    queue(w).push({ atTick: delay(), kind: "hero", subject: id, place, origin: [deathEventId] });
  }
}

export function legendOnBattle(w: World, tick: Tick, battleEventId: Id, dead: number, place: Id): void {
  const lc = w.content.legends;
  const rng = w.rng("legend-seed");
  if (dead >= lc.battleMinDead && rng.int(100) < lc.battlePct)
    queue(w).push({ atTick: tick + rng.range(lc.delayYearsMin, lc.delayYearsMax) * TICKS_PER_YEAR, kind: "haunted_field", subject: battleEventId, place, origin: [battleEventId] });
}

export function legendOnPlague(w: World, tick: Tick, plagueEventId: Id, place: Id): void {
  const lc = w.content.legends;
  const rng = w.rng("legend-seed");
  if (rng.int(100) < lc.cursePct)
    queue(w).push({ atTick: tick + rng.range(1, 10) * TICKS_PER_YEAR, kind: "curse", subject: plagueEventId, place, origin: [plagueEventId] });
}

// ---- creation & drift ----

// ---- structured tales: facts that drift, re-rendered as text ----

const MONSTERS = ["a giant", "a great wolf", "a wyrm", "a demon in the shape of a black hound", "a troll of the hills"];
const MIRACLES = ["healed the blind", "made a spring flow from dry rock", "stilled a storm", "fed the starving from an empty barn", "was seen praying in two places at once", "tamed a wild boar with a word"];
const SINS = ["pride", "the murder of a priest", "breaking a holy oath", "greed", "a marriage made in sin"];
type Truth = Legend["versions"][number]["truth"];

/** Mutable facts of a tale (not exported; only rendered versions are). */
interface Tale {
  subject: string; // name, or a vague "a lord of X" once forgotten
  subjectTrue: boolean;
  culprit: string | null; // ghost: who is blamed
  culpritTrue: boolean;
  method: string; // ghost: "poisoned" / "struck down"
  kills: number; // hero: men slain
  killsTrue: number;
  monster: string | null;
  miracles: string[];
  martyr: boolean;
  fallen: number; // haunted field
  leader: string | null; // haunted field: who leads the dead
  cursedHouse: string; // curse
  sin: string;
  provenDeaths: number; // curse: later misfortunes cited as proof
  folk: boolean; // "or so the old folk say" (added once)
}

const tales: WeakMap<World, Map<Id, Tale>> = new WeakMap();
function taleMap(w: World): Map<Id, Tale> {
  let m = tales.get(w);
  if (!m) tales.set(w, (m = new Map()));
  return m;
}

function nameOf(w: World, id: Id): string {
  const f = w.figures[id];
  return `${f.givenName} ${w.houses[f.houseId].name}`;
}

function render(w: World, l: Legend, t: Tale): string {
  const place = w.settlements[l.place].name;
  let s = "";
  switch (l.kind) {
    case "hero":
      s = `${t.subjectTrue ? `${t.subject} of ${place}` : t.subject} slew ${t.kills} men with his own hand and never lost a fight`;
      if (t.monster) s += `, and in the end slew ${t.monster} that plagued ${place}`;
      break;
    case "ghost":
      {
        const pron = w.figures[l.subjectId].sex === "F" ? "her" : "him";
        const did: Record<string, string> = {
          poisoned: `poisoned ${pron}`,
          "struck down": `struck ${pron} down`,
          strangled: `strangled ${pron}`,
          "walled up alive": `walled ${pron} up alive`,
        };
        s = `The ghost of ${t.subject} walks at night in ${place}, crying out that ${t.culprit ?? "a false kinsman"} ${did[t.method] ?? t.method}`;
      }
      break;
    case "saint":
      s = `${t.subject} ${t.miracles.join(", and ")}${t.martyr ? ", and died a martyr" : ""}; ${place} keeps the feast of St. ${t.subject.split(" ")[0]}`;
      break;
    case "haunted_field":
      s = `On the anniversary of the ${String(w.events[l.subjectId].data?.name)}, ${t.fallen} fallen rise from the field and fight again until dawn${t.leader ? `, led by ${t.leader}` : ""}`;
      break;
    case "curse":
      s = `The great plague came upon ${place} as God's punishment on the House of ${t.cursedHouse}, for ${t.sin}`;
      if (t.provenDeaths > 0) s += `; and indeed ${t.provenDeaths} of its men have since died before their time`;
      break;
  }
  return s + (t.folk ? ", or so the old folk say." : ".");
}

function truthOf(l: Legend, t: Tale): Truth {
  if (l.kind === "saint" || l.kind === "haunted_field" || l.kind === "curse" || t.monster) return "invented";
  if (!t.subjectTrue || !t.culpritTrue) return "distorted";
  if (l.kind === "hero" && t.kills > t.killsTrue) return "exaggerated";
  return "true";
}

function newTale(w: World, p: Pending): { tale: Tale; scapegoat?: Id } | null {
  const rng = w.rng("legend-text");
  const base: Tale = {
    subject: "",
    subjectTrue: true,
    culprit: null,
    culpritTrue: true,
    method: "poisoned",
    kills: 0,
    killsTrue: 0,
    monster: null,
    miracles: [],
    martyr: false,
    fallen: 0,
    leader: null,
    cursedHouse: "",
    sin: "",
    provenDeaths: 0,
    folk: false,
  };
  switch (p.kind) {
    case "hero": {
      const f = fame(w, p.subject);
      return { tale: { ...base, subject: nameOf(w, p.subject), kills: Math.max(1, f.kills) * rng.range(2, 4), killsTrue: f.kills } };
    }
    case "ghost": {
      const de = w.events.find((e) => e.type === "death" && e.participants[0].id === p.subject);
      const killer = de?.data?.killer !== undefined ? Number(de.data.killer) : null;
      const accusation = w.events.find((e) => e.type === "accusation" && e.participants.some((x) => x.role === "victim" && x.id === p.subject));
      const accused = accusation?.participants.find((x) => x.role === "accused")?.id ?? null;
      // Folk memory names a culprit: whispers often know the truth, or repeat the accusation.
      const blamed = killer !== null && (accused === null || rng.int(100) < 50) ? killer : accused;
      return {
        tale: {
          ...base,
          subject: nameOf(w, p.subject),
          culprit: blamed !== null ? nameOf(w, blamed) : null,
          culpritTrue: blamed === killer,
          method: de?.data?.apparent ? "poisoned" : "struck down",
        },
      };
    }
    case "saint": {
      const de = w.events.find((e) => e.type === "death" && e.participants[0].id === p.subject);
      const violent = ["murdered", "slain", "executed", "battle"].includes(String(de?.data?.cause));
      return { tale: { ...base, subject: nameOf(w, p.subject), miracles: [rng.pick(MIRACLES)], martyr: violent } };
    }
    case "haunted_field": {
      const fallen = w.events.filter((e) => e.type === "death" && e.causes[0] === p.subject).length;
      return { tale: { ...base, fallen: fallen * rng.range(5, 20) } };
    }
    case "curse": {
      // Scapegoat: the least pious head of a house living where the plague began.
      const candidates = w.houses
        .map((h) => w.currentHead(h.id))
        .filter((x): x is Id => x !== null && w.state[x].settlementId === p.place)
        .sort((a, b) => w.figures[a].traits.piety - w.figures[b].traits.piety || a - b);
      if (candidates.length === 0) return null;
      const sg = candidates[0];
      return { tale: { ...base, cursedHouse: w.houses[w.figures[sg].houseId].name, sin: `the ${rng.pick(SINS)} of ${nameOf(w, sg)}` }, scapegoat: sg };
    }
  }
  return null;
}

/** One retelling: a single fact drifts. */
function drift(w: World, l: Legend, t: Tale, tick: Tick): void {
  const rng = w.rng("legend-drift");
  const place = w.settlements[l.place].name;
  const options: (() => void)[] = [];
  if (t.subjectTrue && l.subjectKind === "figure" && l.kind !== "saint") {
    options.push(() => {
      const f = w.figures[l.subjectId];
      t.subject = l.kind === "hero" ? `a knight of ${place}` : f.sex === "M" ? `a lord of ${place}` : `a lady of ${place}`;
      t.subjectTrue = false;
    });
  }
  switch (l.kind) {
    case "hero":
      options.push(() => (t.kills *= rng.range(2, 6)));
      if (!t.monster) options.push(() => (t.monster = rng.pick(MONSTERS)));
      options.push(() => {
        // The deeds pass to a more famous man of the same place.
        let best: Id | null = null;
        let bestFame = fame(w, l.subjectId).score;
        for (const h of w.houses) {
          const head = h.heads.length ? h.heads[h.heads.length - 1].figureId : null;
          if (head === null || head === l.subjectId || w.state[head].settlementId !== l.place) continue;
          const fm = fame(w, head).score;
          if (fm > bestFame) [best, bestFame] = [head, fm];
        }
        if (best !== null) {
          t.subject = nameOf(w, best);
          t.subjectTrue = false;
        }
      });
      break;
    case "ghost":
      if (t.culpritTrue) options.push(() => {
        // The blame moves to an enemy house of later days.
        const pool = w.houses.map((h) => w.currentHead(h.id)).filter((x): x is Id => x !== null && w.state[x].settlementId === l.place);
        if (pool.length) {
          t.culprit = `one of the House of ${w.houses[w.figures[rng.pick(pool)].houseId].name}`;
          t.culpritTrue = false;
        }
      });
      options.push(() => (t.method = rng.pick(["poisoned", "strangled", "walled up alive", "struck down"])));
      break;
    case "saint":
      if (t.miracles.length < 3) options.push(() => t.miracles.push(rng.pick(MIRACLES.filter((m) => !t.miracles.includes(m)))));
      break;
    case "haunted_field":
      options.push(() => (t.fallen *= rng.range(2, 5)));
      if (!t.leader) {
        const famous = w.legends.filter((x) => x.kind === "hero" && x.place === l.place);
        if (famous.length) options.push(() => (t.leader = taleMap(w).get(rng.pick(famous).id)?.subject ?? null));
      }
      break;
    case "curse": {
      // Every early death in the cursed house becomes proof.
      options.push(() => {
        const sinceTick = l.versions[0].tick;
        let n = 0;
        for (const f of w.figures)
          if (w.houses[f.houseId].name === t.cursedHouse && f.sex === "M" && f.deathTick !== null && f.deathTick > sinceTick && f.deathTick - f.birthTick < 40 * TICKS_PER_YEAR && f.deathTick - f.birthTick > 15 * TICKS_PER_YEAR)
            n++;
        t.provenDeaths = n;
      });
      break;
    }
  }
  if (!t.folk) options.push(() => (t.folk = true));
  if (options.length) rng.pick(options)();
  void tick;
}

export function yearlyLegends(w: World, tick: Tick): void {
  if (tick % TICKS_PER_YEAR !== 0) return;
  const lc = w.content.legends;
  const q = queue(w);
  const due = q.filter((p) => p.atTick <= tick);
  pending.set(w, q.filter((p) => p.atTick > tick));
  for (const p of due) {
    const made = newTale(w, p);
    if (!made) continue;
    const subjectKind = p.kind === "haunted_field" || p.kind === "curse" ? "event" : "figure";
    const id = w.legends.length;
    const legend: Legend = {
      id,
      kind: p.kind,
      subjectKind,
      subjectId: p.subject,
      place: p.place,
      originEventIds: p.origin,
      versions: [],
      scapegoatId: made.scapegoat ?? null,
    };
    legend.versions.push({ tick, text: render(w, legend, made.tale), truth: truthOf(legend, made.tale) });
    taleMap(w).set(id, made.tale);
    w.legends.push(legend);
    if (p.kind === "saint") w.localSaints.push({ name: w.figures[p.subject].givenName, place: p.place, legendId: id });
    w.addEvent({
      tick,
      type: "legend",
      place: p.place,
      participants:
        subjectKind === "figure"
          ? [{ kind: "figure", id: p.subject, role: "subject" }]
          : made.scapegoat !== undefined
            ? [{ kind: "figure", id: made.scapegoat, role: "scapegoat" }]
            : [],
      causes: p.origin.filter((x) => x < w.events.length),
      data: { legendId: id, kind: p.kind },
    });
  }
  // Drift: each generation, a tale may change.
  const rng = w.rng("legend-drift-roll");
  for (const l of w.legends) {
    const last = l.versions[l.versions.length - 1];
    if (tick - last.tick < lc.retellYears * TICKS_PER_YEAR) continue;
    if (rng.int(100) >= lc.driftPct) continue;
    const t = taleMap(w).get(l.id);
    if (!t) continue; // tales told by other systems (cursed objects) do not drift here
    drift(w, l, t, tick);
    const text = render(w, l, t);
    if (text !== last.text) l.versions.push({ tick, text, truth: truthOf(l, t) });
  }
}
