// Template biographies: a life told from the record, with the hidden truth
// (secret murders, false accusations) marked as such for the archaeologist.

import { epitaph, leftBehind } from "./voice";
import { Figure, History, Id, TICKS_PER_YEAR, WorldEvent } from "../core/types";
import { hash32 } from "../core/rng";
import { kinship } from "./kinship";

export class Narrator {
  readonly byFigure: WorldEvent[][];
  readonly consequences: Id[][];
  readonly deathEvent: (WorldEvent | null)[];

  /** When true, names and places are emitted as {{f:ID|Name}} / {{s:ID|Name}} link markup (for the Atlas). */
  links = false;

  constructor(readonly h: History) {
    this.byFigure = h.figures.map(() => []);
    this.consequences = h.events.map(() => []);
    this.deathEvent = h.figures.map(() => null);
    for (const e of h.events) {
      for (const p of e.participants) if (p.kind === "figure") this.byFigure[p.id].push(e);
      for (const c of e.causes) this.consequences[c].push(e.id);
      if (e.type === "death") this.deathEvent[e.participants[0].id] = e;
    }
  }

  year(tick: number): number {
    return this.h.meta.config.startYear + Math.floor(tick / TICKS_PER_YEAR);
  }

  season(tick: number): string {
    const m = ((tick % 12) + 12) % 12;
    return ["winter", "winter", "spring", "spring", "spring", "summer", "summer", "summer", "autumn", "autumn", "autumn", "winter"][m];
  }

  name(id: Id): string {
    const f = this.h.figures[id];
    const text = `${f.givenName} ${this.h.houses[f.houseId].name}${f.epithet ? " " + f.epithet : ""}`;
    return this.links ? `{{f:${id}|${text}}}` : text;
  }

  artifactName(id: Id): string {
    const text = this.h.artifacts[id].name;
    return this.links ? `{{a:${id}|${text}}}` : text;
  }

  houseName(id: Id): string {
    const text = this.h.houses[id].name;
    return this.links ? `{{h:${id}|${text}}}` : text;
  }

  village(id: Id): string {
    const text = this.h.villages[id].name;
    return this.links ? `{{v:${id}|${text}}}` : text;
  }

  place(id: Id | null): string {
    if (id === null) return "an unknown place";
    const text = this.h.settlements[id].name;
    return this.links ? `{{s:${id}|${text}}}` : text;
  }

  /** "his brother Odo Vane" / "Odo Vane" */
  rel(subject: Id, other: Id): string {
    const k = kinship(this.h, subject, other);
    const poss = this.h.figures[subject].sex === "M" ? "his" : "her";
    return k && k !== "self" ? `${poss} ${k} ${this.name(other)}` : this.name(other);
  }

  pick<T>(seed: number, options: T[]): T {
    return options[hash32(seed, "narration") % options.length];
  }

  titlesHeld(id: Id): { name: string; from: number; how: string }[] {
    const out: { name: string; from: number; how: string }[] = [];
    for (const t of this.h.titles) for (const hd of t.holders) if (hd.figureId === id) out.push({ name: t.name, from: hd.fromTick, how: hd.how });
    return out;
  }

  styleOf(id: Id): string {
    const ts = this.titlesHeld(id);
    if (ts.length === 0) return "";
    const realm = ts.find((t) => t.name.startsWith("Kingdom"));
    const f = this.h.figures[id];
    if (realm) return `${f.sex === "M" ? "King" : "Queen"} of ${realm.name.replace("Kingdom of ", "")}`;
    return ts.map((t) => t.name.replace("Lordship of ", f.sex === "M" ? "Lord of " : "Lady of ")).join(", ");
  }
}

const TRAIT_WORDS: Record<string, [string, string]> = {
  ambition: ["ambitious", "unambitious"],
  vengefulness: ["vengeful", "forgiving"],
  greed: ["greedy", "generous"],
  boldness: ["bold", "cautious"],
  piety: ["pious", "worldly"],
  honesty: ["honest", "deceitful"],
};

function character(f: Figure): string | null {
  const strong = Object.entries(f.traits)
    .filter(([, v]) => Math.abs(v) >= 45)
    .sort((a, b) => Math.abs(b[1]) - Math.abs(a[1]))
    .slice(0, 2)
    .map(([k, v]) => TRAIT_WORDS[k][v > 0 ? 0 : 1]);
  if (strong.length === 0) return null;
  return strong.join(" and ");
}

const FADE_PHRASES: Record<string, string> = {
  church: "{He} is thought to have entered the religious life.",
  emigrated: "It is said {he} left for distant lands.",
  service: "{He} went into the service of a greater house.",
  obscurity: "{His} descendants, if any, vanish into the common folk.",
  married_away: "{He} married beyond the notice of the chroniclers.",
  household: "{He} went with {his} household.",
  exiled: "{He} fled into exile.",
};

const DEATH_PHRASES: Record<string, string> = {
  childhood_illness: "of a childhood illness",
  illness: "of illness",
  accident: "in an accident",
  old_age: "of old age",
  childbirth: "in childbirth",
  famine: "during the famine",
  plague: "of the plague",
  grief: "of grief, it was said",
};

export function biography(n: Narrator, id: Id): string {
  const h = n.h;
  const f = h.figures[id];
  const He = f.sex === "M" ? "He" : "She";
  const he = He.toLowerCase();
  const his = f.sex === "M" ? "his" : "her";
  const His = f.sex === "M" ? "His" : "Her";
  const sub = (s: string) => s.replace(/\{He\}/g, He).replace(/\{he\}/g, he).replace(/\{His\}/g, His).replace(/\{his\}/g, his);
  const out: string[] = [];
  const end = f.deathTick ?? f.fadeTick;
  const style = n.styleOf(id);
  out.push(`## ${n.name(id)} (${f.origin === "born" ? n.year(f.birthTick) : "c. " + n.year(f.birthTick)}–${end !== null ? n.year(end) : ""})${style ? ", " + style : ""}`);
  out.push("");

  // Origins.
  const para: string[] = [];
  if (f.origin === "born" && f.fatherId !== null && f.motherId !== null) {
    const father = h.figures[f.fatherId];
    const sameSex = father.childIds.filter((c) => h.figures[c].sex === f.sex);
    const ord = ["eldest", "second", "third", "fourth", "fifth", "sixth", "seventh"][sameSex.indexOf(id)] ?? "youngest";
    const fStyle = n.styleOf(father.id);
    para.push(
      `${He} was born in the ${n.season(f.birthTick)} of ${n.year(f.birthTick)} at ${n.place(f.birthSettlementId)}, the ${ord} ${f.sex === "M" ? "son" : "daughter"} of ${n.name(father.id)}${fStyle ? ", " + fStyle + "," : ""} and ${n.name(f.motherId)}.`,
    );
  } else if (f.origin === "commoner") {
    para.push(`${He} was of common birth, from ${n.place(f.birthSettlementId)}, and enters the record through marriage.`);
  } else {
    const rise = h.events.find((e) => e.type === "rise" && e.participants.some((p) => p.role === "founder" && p.id === id));
    const age = Math.max(0, Math.floor(-f.birthTick / TICKS_PER_YEAR) + (rise ? Math.floor(rise.tick / TICKS_PER_YEAR) : 0));
    if (rise) para.push(`${He} first appears in ${n.year(rise.tick)} at ${n.place(rise.place)}, a ${rise.data?.kind} of about ${age} whose family rose to prominence.`);
    else if (f.fatherId === null) para.push(`${He} appears in the earliest records of ${n.place(f.birthSettlementId)}.`);
    else para.push(`${He} was born at ${n.place(f.birthSettlementId)}, a child of ${n.name(f.fatherId)}.`);
  }
  if (h.cultures && new Set(h.settlements.map((s) => s.cultureByDecade[0])).size > 1) {
    const adj = h.cultures[f.culture].adjective;
    const mother = f.motherId !== null ? h.figures[f.motherId] : null;
    const mixed = mother && mother.culture !== f.culture ? `, though ${his} mother was ${h.cultures[mother.culture].adjective}` : "";
    para.push(`${He} was ${adj} by birth${mixed}.`);
  }
  if (f.biologicalFatherId !== null)
    para.push(`[Hidden truth] ${His} true father was not ${n.name(f.fatherId!)} but ${n.name(f.biologicalFatherId)}.`);
  const ch = character(f);
  if (ch) para.push(n.pick(id, [`${He} was remembered as ${ch}.`, `Those who knew ${f.sex === "M" ? "him" : "her"} called ${f.sex === "M" ? "him" : "her"} ${ch}.`, `By all accounts ${he} was ${ch}.`]));
  out.push(para.join(" "));

  // Life.
  const life: { t: number; s: string }[] = [];
  const pendingSpouseDeaths: { tick: number; text: string }[] = [];
  let curTick = 0;
  const L = (text: string) => life.push({ t: curTick, s: text });
  const children = f.childIds.length;
  let childrenSaid = false;
  const whispered = new Set<Id>();
  for (const e of n.byFigure[id]) {
    const role = e.participants.find((p) => p.kind === "figure" && p.id === id)!.role;
    const y = n.year(e.tick);
    curTick = e.tick;
    const other = (r: string) => {
      const p = e.participants.find((x) => x.role === r && x.kind === "figure");
      return p ? p.id : null;
    };
    const R = (r: string) => {
      const o = other(r);
      return o === null ? "someone" : n.rel(id, o);
    };
    switch (e.type) {
      case "marriage": {
        const sp = other(role === "husband" ? "wife" : "husband")!;
        const spf = h.figures[sp];
        const fam = spf.fatherId !== null ? `, ${spf.sex === "F" ? "daughter" : "son"} of ${n.name(spf.fatherId)}` : spf.origin === "commoner" ? ", of common birth" : "";
        const recon = n.consequences[e.id].map((c) => h.events[c]).find((x) => x.type === "reconciliation");
        const kind = e.data?.eloped ? "" : e.data?.love ? ", for love" : e.data?.arranged ? ", a match arranged by the families" : "";
        L(`In ${y} ${he} married ${n.name(sp)}${fam}${recon ? `, a match made to end the feud between their houses` : kind}.`);
        // Was this spouse lost while still married (before a later marriage, or before the subject's own end)?
        if (spf.deathTick !== null && (f.deathTick === null || spf.deathTick < f.deathTick)) {
          const subjectEnd = f.deathTick ?? f.fadeTick ?? Infinity;
          if (spf.deathTick < subjectEnd) {
            const c = String(spf.deathCause);
            const how = DEATH_PHRASES[c] ?? (c === "murdered" ? "murdered" : c === "battle" ? "in battle" : c === "slain" ? "slain" : c === "executed" ? "by the executioner's hand" : "");
            pendingSpouseDeaths.push({ tick: spf.deathTick, text: `${His} ${spf.sex === "F" ? "wife" : "husband"} ${spf.givenName} died ${how} in ${n.year(spf.deathTick)}.` });
          }
        }
        if (!childrenSaid && children > 0) {
          childrenSaid = true;
          const died = f.childIds.filter((c) => {
            const cf = h.figures[c];
            return cf.deathTick !== null && cf.deathTick - cf.birthTick < 5 * TICKS_PER_YEAR;
          }).length;
          L(
            children === 1
              ? `${He} had one child.`
              : `${He} had ${children} children${died ? `, ${died === children ? "none of whom" : died + " of whom did not"} survive${died === children ? "d" : ""} childhood` : ""}.`.replace("none of whom survived childhood", "none of whom survived childhood"),
          );
        }
        break;
      }
      case "title":
        if (role === "holder") {
          const how = e.data?.how;
          const pred = other("predecessor")!;
          const phrase =
            how === "inheritance"
              ? `on the death of ${n.rel(id, pred)}`
              : how === "female_line"
                ? `through ${his} mother's blood, on the death of ${n.rel(id, pred)}`
                : how === "grant"
                  ? `by royal grant, the line of ${n.name(pred)} having failed`
                  : how === "daughter"
                    ? `as heiress of ${n.rel(id, pred)}, there being no son`
                    : how === "confiscation"
                      ? `when the king confiscated it from ${n.name(pred)}`
                      : how === "election" && String(e.data?.title).startsWith("Lordship")
                    ? `chosen by ${his} kin as the ablest of ${his} house`
                    : how === "election"
                    ? `chosen by the lords of the realm after ${n.name(pred)} died without heir`
                    : "";
          L(`In ${y} ${he} became ${String(e.data?.title).replace("Lordship of", f.sex === "M" ? "Lord of" : "Lady of").replace("Kingdom of", "ruler of")} ${phrase}.`);
        }
        break;
      case "usurpation":
        if (role === "usurper") L(`On the death of ${R("predecessor")} in ${y}, ${he} seized the ${e.data?.title}${other("rightful_heir") !== null ? `, setting aside ${R("rightful_heir")}, the rightful heir` : ""}.`);
        if (role === "rightful_heir") L(`When ${R("predecessor")} died in ${y}, ${R("usurper")} seized the ${e.data?.title} that should have been ${his}.`);
        break;
      case "rivalry":
        L(n.pick(e.id, [`In ${y} ${he} fell out with ${R(role === "instigator" ? "rival" : "instigator")} over ${e.data?.over}.`, `A bitter rivalry with ${R(role === "instigator" ? "rival" : "instigator")}, over ${e.data?.over}, began in ${y}.`]));
        break;
      case "duel":
        if (role === "winner") L(`In ${y} ${he} ${e.data?.fatal ? "killed" : "defeated"} ${R("loser")} in a duel.`);
        else if (!e.data?.fatal) L(`In ${y} ${he} was bested by ${R("winner")} in a duel, and lived.`);
        break;
      case "murder":
        if (role === "murderer") {
          L(
            e.data?.secret
              ? `[Hidden truth] In ${y} ${he} secretly murdered ${R("victim")}; the death was passed off as ${e.data?.method}. The motive: ${e.data?.motive}.`
              : `In ${y} ${he} openly murdered ${R("victim")} (motive: ${e.data?.motive}).`,
          );
        }
        break;
      case "plot":
        if (role === "plotter") L(`In ${y} ${his} plot against ${R("target")} was discovered.`);
        if (role === "target") L(`In ${y} ${he} uncovered a plot against ${his} life by ${R("plotter")}.`);
        break;
      case "accusation": {
        const victim = other("victim")!;
        const murder = h.events[e.causes[0]];
        const realKiller = murder?.participants.find((p) => p.role === "murderer")?.id;
        if (role === "accuser")
          L(`In ${y} ${he} accused ${R("accused")} of the death of ${n.rel(id, victim)}.${!e.data?.true && realKiller !== undefined ? ` [Hidden truth: the real killer was ${n.rel(id, realKiller)}.]` : ""}`);
        if (role === "accused") L(`In ${y} ${he} was accused by ${R("accuser")} of the death of ${n.name(victim)}${e.data?.true ? "" : " — wrongly"}.`);
        break;
      }
      case "vengeance": {
        const avenged = other("avenged");
        const forWhom = avenged !== null ? ` for ${n.rel(id, avenged)}` : "";
        if (role === "avenger") {
          if (e.data?.outcome === "killed") L(`In ${y} ${he} took vengeance${forWhom}, killing ${R("target")}.`);
          else if (e.data?.outcome === "failed") L(`In ${y} ${he} tried to avenge${avenged !== null ? " " + n.rel(id, avenged) : " a wrong"} on ${R("target")}, and failed.`);
        } else if (role === "target" && e.data?.outcome === "failed") L(`In ${y} ${he} survived an attack by ${R("avenger")}.`);
        break;
      }
      case "execution":
        if (role === "judge") L(`In ${y} ${he} ordered the execution of ${R("condemned")}.`);
        break;
      case "war":
        if (role === "aggressor") L(`In ${y} ${he} went to war against the ${e.data?.defender}, driven by ${e.data?.motive}.`);
        if (role === "defender") L(`In ${y} the ${e.data?.attacker} made war on ${his} realm.`);
        break;
      case "battle":
        if (f.deathTick !== e.tick) L(`${He} fought at the ${e.data?.name} in ${y}.`);
        break;
      case "conquest":
        if (role === "conqueror") L(`In ${y} ${he} took the ${e.data?.title} from the ${e.data?.from}.`);
        if (role === "former_lord") L(`In ${y} ${his} ${e.data?.title} fell to ${R("conqueror")}${e.data?.fate === "dispossessed" ? ", and " + he + " was dispossessed" : "; " + he + " submitted to the conqueror"}.`);
        break;
      case "migration":
        if (role === "leader") {
          const from = e.participants.find((p) => p.role === "from")!.id;
          L(`In ${y}, fleeing famine, ${he} led ${his} household from ${n.place(from)} to ${n.place(e.place)}.`);
        }
        break;
      case "cadet":
        L(`In ${y} ${he} founded a branch of ${his} own, the House of ${h.houses[f.houseId].name}.`);
        break;
      case "friendship": {
        const o = e.participants.find((p) => p.id !== id)!.id;
        L(n.pick(e.id + id, [`In ${y} ${he} became fast friends with ${n.rel(id, o)}.`, `${He} formed a close friendship with ${n.rel(id, o)} in ${y}.`]));
        break;
      }
      case "affair":
        if (role === "wife") L(`[Hidden truth] From ${y} ${he} carried on a secret affair with ${R("lover")}${e.data?.withFriend ? `, ${his} husband's friend` : ""}.`);
        if (role === "lover") L(`[Hidden truth] From ${y} ${he} was the secret lover of ${R("wife")}, wife of ${R("husband")}.`);
        break;
      case "betrayal":
        if (role === "betrayed") L(`In ${y} ${he} learned that ${R("lover")}${e.data?.friend ? ", whom he had called a friend," : ""} was his wife's lover.`);
        if (role === "lover") L(`In ${y} ${his} affair with ${R("wife")} was discovered by ${R("betrayed")}.`);
        if (role === "wife") L(`In ${y} ${his} affair with ${R("lover")} came to light.`);
        break;
      case "foundation":
        if (role === "founder") L(`In ${y} ${he} founded the ${e.data?.name}.`);
        break;
      case "love": {
        const o = e.participants.find((p) => p.id !== id)!.id;
        const why = e.data?.forbidden === "feud" ? `, though their houses were at feud` : e.data?.forbidden === "rank" ? `, though their families stood far apart in rank` : "";
        L(`In ${y} ${he} fell in love with ${n.rel(id, o)}${why}.`);
        break;
      }
      case "elopement": {
        const o = e.participants.find((p) => p.id !== id)!.id;
        L(`In ${y} ${he} ran away with ${n.rel(id, o)} and married against ${his} family's will.`);
        break;
      }
      case "heartbreak":
        if (role === "heartbroken") L(e.data?.why === "died" ? `The death of ${R("beloved")} in ${y} broke ${his} heart.` : `In ${y} ${R("beloved")} married another, and ${he} was heartbroken.`);
        break;
      case "regency":
        if (role === "regent") L(`In ${y} ${he} became regent of the ${e.data?.title} for ${his} young son ${R("ward")}, ruling for ${e.data?.years} years.`);
        if (role === "ward") L(`${His} mother ${n.name(other("regent")!)} governed as regent while ${he} was a child.`);
        break;
      case "reconciliation":
        if (role === "peacemaker") L(`In ${y} ${he} brokered the peace that ended the feud between the houses of ${e.participants.filter((p) => p.kind === "house").map((p) => h.houses[p.id].name).join(" and ")}.`);
        break;
      case "loan":
        if (role === "debtor") L(`In ${y}, short of money, ${he} borrowed ${e.data?.amount} marks from ${R("creditor")}.`);
        if (role === "creditor") L(`In ${y} ${he} lent ${e.data?.amount} marks to ${R("debtor")}.`);
        break;
      case "default":
        if (role === "debtor") L(`In ${y} ${he} could not repay ${his} debts to ${R("creditor")}.`);
        if (role === "creditor") L(`In ${y} ${R("debtor")} defaulted on ${his} loan.`);
        break;
      case "sale":
        if (role === "buyer") L(`In ${y} ${he} acquired the ${e.data?.title} from ${R("seller")} (${e.data?.how}).`);
        if (role === "seller") L(`In ${y} ${he} lost the ${e.data?.title} to ${R("buyer")} (${e.data?.how}).`);
        break;
      case "ruin":
        if (role === "head") L(`In ${y} ${his} house was ruined by debt.`);
        break;
      case "ennoblement":
        if (role === "head") L(e.data?.how === "knighthood" ? `In ${y} ${he} was knighted, and ${his} merchant house entered the nobility.` : `In ${y} ${his} house, risen in trade, became a landed house.`);
        break;
      case "artifact": {
        const art = n.artifactName(Number(e.data?.artifactId));
        const act = e.data?.action;
        if (act === "made" && role === "owner") L(`In ${y} ${he} received ${art}, ${String(e.data?.occasion)}.`);
        if (act === "made" && role === "maker") L(`In ${y} ${he} made ${art}.`);
        if (act === "looted" && role === "taker") L(`In ${y} ${he} took ${art} from the body of ${R("fallen")}.`);
        if (act === "stolen" && role === "thief") L(`[Hidden truth] In ${y} ${he} stole ${art} from ${R("owner")}.`);
        if (act === "stolen" && role === "owner") L(`In ${y} ${art} vanished from ${his} keeping.`);
        if (act === "sold" && role === "seller") L(`In ${y} ${he} sold ${art} to ${R("buyer")} for ${e.data?.price} marks.`);
        if (act === "sold" && role === "buyer") L(`In ${y} ${he} bought ${art} from ${R("seller")}.`);
        break;
      }
      case "vows":
        L(`In ${y} ${he} took vows and became ${e.data?.office}.`);
        break;
      case "alliance":
        if (role === "groom" || role === "bride") L(`${His} marriage in ${y} sealed an alliance between the ${e.data?.realms}.`);
        if (role === "king") L(`In ${y} ${he} made an alliance by marriage between the ${e.data?.realms}.`);
        break;
      case "rebellion":
        if (role === "leader") L(`In ${y} ${he} led a rebellion against ${R("king")}.`);
        if (role === "rebel") L(`In ${y} ${he} joined ${R("leader")}'s rebellion against ${R("king")}.`);
        if (role === "king") L(`In ${y} ${R("leader")} rose in rebellion against ${f.sex === "M" ? "him" : "her"}.`);
        break;
      case "deposition":
        if (role === "new_king") L(`In ${y} ${he} took the crown of ${String(e.data?.realm).replace("Kingdom of ", "")} from ${R("deposed")}.`);
        if (role === "deposed") L(`In ${y} ${he} lost ${his} crown to ${R("new_king")}.`);
        break;
      case "independence":
        if (role === "new_king") L(`In ${y} ${he} proclaimed the ${e.data?.realm}, breaking away from the ${e.data?.from}.`);
        if (role === "former_king") L(`In ${y} ${R("new_king")} broke away and proclaimed the ${e.data?.realm}.`);
        break;
      case "submission":
        if (role === "king") L(`In ${y} ${he} crushed the rebellion.`);
        break;
      case "discovery": {
        if (e.data?.false) {
          const k = String(e.data?.kind);
          const crime = k === "murder" ? `the murder of ${R("victim")}` : k === "affair" ? `an affair with the wife of ${R("victim")}` : k === "theft" ? `a theft from ${R("victim")}` : "a bastard";
          if (role === "knower") L(`[Hidden truth] In ${y}, from ${R("teller")}'s tale, ${he} came to believe that ${R("blamed")} was guilty of ${crime}. It was not true.`);
          if (role === "blamed" && !whispered.has(e.causes[0])) {
            whispered.add(e.causes[0]);
            const tellers = [...new Set(n.byFigure[id].filter((x) => x.type === "discovery" && x.data?.false && x.causes[0] === e.causes[0]).map((x) => x.participants.find((p) => p.role === "teller")!.id))];
            L(`[Hidden truth] From ${y} it was whispered${tellers.length > 1 ? `, by ${tellers.length} people,` : ` by ${R("teller")}`} that ${he} was guilty of ${crime}. ${He} was innocent.`);
          }
          break;
        }
        if (role !== "knower") break;
        const k = String(e.data?.kind);
        const what = k === "murder" ? `that ${R("culprit")} had murdered ${R("victim")}` : k === "parentage" ? `that ${R("victim")} was the child of ${R("culprit")}` : k === "affair" ? `that ${R("culprit")} was the lover of the wife of ${R("victim")}` : `that ${R("culprit")} was a thief`;
        L(`[Hidden truth] In ${y} ${he} learned ${what}, and kept it to ${f.sex === "M" ? "himself" : "herself"}.`);
        break;
      }
      case "village": {
        const vname = n.village(Number(e.data?.villageId));
        if (role === "founder" && e.data?.action === "founded") L(`In ${y} ${he} led settlers out of ${n.place(e.place)} and founded ${vname}${n.h.villages[Number(e.data?.villageId)].namedFor === id ? `, which bears ${his} name` : ""}.`);
        if (role === "founder" && e.data?.action === "resettled") L(`In ${y} ${he} brought settlers back to the deserted village of ${vname}.`);
        if (role === "lord") L(`In ${y} ${he} turned the people of ${vname} off the land to graze sheep.`);
        break;
      }
      case "blackmail":
        if (role === "blackmailer") L(`[Hidden truth] In ${y} ${he} began to make ${R("victim")} pay for ${his} silence.`);
        if (role === "victim") L(`[Hidden truth] From ${y} ${he} paid ${R("blackmailer")} to keep a secret.`);
        break;
      case "revelation": {
        const k = String(e.data?.kind);
        if (role === "revealer") L(`In ${y} ${he} made public what ${he} knew of ${R("culprit")}${k === "murder" ? `: the murder of ${R("victim")}` : k === "affair" ? `'s adultery` : k === "parentage" ? `'s bastard, ${R("victim")}` : `'s theft`}.`);
        if (role === "culprit") L(`In ${y} ${R("revealer")} exposed ${his} ${k === "murder" ? "crime" : k === "affair" ? "adultery" : k === "parentage" ? "secret child" : "theft"} to all.`);
        break;
      }
      case "confession":
        if (role === "penitent") L(`On ${his} deathbed ${he} confessed a secret kept for years.`);
        if (role === "culprit" && other("penitent") !== id) L(`In ${y}, on ${his} deathbed, ${R("penitent")} revealed ${his} ${e.data?.kind === "murder" ? "crime" : "secret"}.`);
        break;
      case "challenge":
        if (role === "claimant") L(`In ${y} ${he} denounced ${R("challenged")} as a bastard${e.data?.outcome === "set aside" ? ` and took ${e.data?.title ? "the " + e.data.title : "the inheritance"}` : ", in vain"}.`);
        if (role === "challenged") L(`In ${y} ${R("claimant")} denounced ${f.sex === "M" ? "him" : "her"} as a bastard${e.data?.outcome === "set aside" ? ` and took ${e.data?.title ? "the " + e.data.title : "the inheritance"} from ${f.sex === "M" ? "him" : "her"}` : ", in vain"}.`);
        break;
      case "conspiracy":
        if (e.data?.stage === "formed") {
          if (role === "leader") L(`[Hidden truth] In ${y} ${he} began to plot in secret against ${R("target")}.`);
        } else {
          if (role === "informer") L(`In ${y} ${he} betrayed ${R("leader")}'s conspiracy against ${R("target")}, and was rewarded.`);
          if (role === "leader") L(`In ${y} ${his} conspiracy against ${R("target")} was betrayed by ${R("informer")}.`);
          if (role === "target") L(`In ${y} ${R("informer")} warned ${f.sex === "M" ? "him" : "her"} of a conspiracy led by ${R("leader")}.`);
        }
        break;
      case "coup": {
        const ok = e.data?.outcome === "killed";
        if (role === "leader") L(`In ${y} ${he} and ${his} fellow conspirators fell upon ${R("target")} ${e.data?.occasion}${ok ? " and killed " + (h.figures[other("target")!].sex === "M" ? "him" : "her") : ", but the blow failed"}.`);
        if (role === "conspirator") L(`In ${y} ${he} joined in the attack on ${R("target")} ${e.data?.occasion}.`);
        if (role === "target" && !ok) L(`In ${y} ${he} escaped conspirators led by ${R("leader")} ${e.data?.occasion}.`);
        break;
      }
    }
  }
  for (const d of pendingSpouseDeaths) life.push({ t: d.tick - 0.5, s: d.text });
  life.sort((a, b) => a.t - b.t); // stable: same-tick order preserved
  if (life.length) out.push("", life.map((x) => x.s).join(" "));

  // End.
  const endLines: string[] = [];
  const de = n.deathEvent[id];
  if (de) {
    const age = Number(de.data?.age);
    const where = n.place(de.place);
    const cause = String(de.data?.cause);
    const killer = de.data?.killer !== undefined ? Number(de.data.killer) : null;
    if (cause === "murdered" && de.data?.apparent) {
      endLines.push(`The chronicles record that ${he} died at ${where} in ${n.year(de.tick)}, aged ${age}, of ${de.data.apparent}.`);
      if (killer !== null) endLines.push(`[Hidden truth] ${He} was murdered by ${n.rel(id, killer)}.`);
    } else if (cause === "murdered") endLines.push(`${He} was murdered at ${where} in ${n.year(de.tick)}, aged ${age}${killer !== null ? `, by ${n.rel(id, killer)}` : ""}.`);
    else if (cause === "slain") {
      const how = de.data?.by === "duel" ? "in a duel" : de.data?.by === "vengeance" ? "in an act of vengeance" : "";
      endLines.push(`${He} was slain at ${where} in ${n.year(de.tick)}, aged ${age}${killer !== null ? `, by ${n.rel(id, killer)}` : ""} ${how}.`.replace(" .", "."));
    } else if (cause === "battle") endLines.push(`${He} fell at the ${de.data?.battle} in ${n.year(de.tick)}, aged ${age}.`);
    else if (cause === "executed") endLines.push(`${He} was executed at ${where} in ${n.year(de.tick)}, aged ${age}.`);
    else endLines.push(`${He} died at ${where} in ${n.year(de.tick)}, aged ${age}, ${DEATH_PHRASES[cause] ?? ""}.`);
    if (f.burialSiteId !== null) {
      const site = h.sites[f.burialSiteId];
      endLines.push(site.kind === "battlefield" ? `${He} lies with the fallen on the ${site.name}.` : `${He} was buried in the ${site.name}.`);
      if (site.kind !== "battlefield" && (f.origin !== "commoner" || style)) endLines.push(`${His} tomb reads: ${epitaph(n, id)}`);
    }
    if (["murdered", "slain", "battle", "executed"].includes(cause)) {
      const lb = leftBehind(n, id, de.tick);
      if (lb) endLines.push(lb);
    }
  } else if (f.fadeTick !== null) {
    endLines.push(`After ${n.year(f.fadeTick)} ${he} disappears from the record. ${sub(FADE_PHRASES[f.fadeReason ?? "obscurity"])}`);
  } else {
    endLines.push(`${He} was still living in ${n.year(h.meta.endTick)}.`);
  }
  // Fortune: the wealth of the household at the end of the life.
  if (f.deathTick !== null || f.fadeTick === null) {
    const house = h.houses[f.houseId];
    const endT = f.deathTick ?? h.meta.endTick;
    const d = Math.min(house.wealthByDecade.length - 1, Math.floor(endT / (10 * TICKS_PER_YEAR)));
    const wl = d >= 0 ? (house.wealthByDecade[d] ?? 0) : 0;
    const word = wl < 0 ? "deep in debt" : wl < 15 ? "poor" : wl < 80 ? "of modest means" : wl < 250 ? "comfortable" : wl < 800 ? "rich" : "very rich";
    const occ: Record<string, string> = { landed: "a landed house", knight: "a knightly house", merchant: "a merchant house", craftsman: "a house of craftsmen", steward: "a house of stewards", yeoman: "a yeoman family", peasant: "a peasant family" };
    if (f.origin !== "born" || house.heads.length) endLines.push(`${His} family, ${occ[house.occupation] ?? "a family"}, was ${word}${f.deathTick !== null ? " at " + (f.sex === "M" ? "his" : "her") + " death" : ""}.`);
  }
  const owned = h.artifacts.filter((a) => a.owners.some((o) => o.figureId === id));
  if (owned.length) endLines.push(`${He} owned ${owned.slice(0, 4).map((a) => n.artifactName(a.id)).join(", ")}${owned.length > 4 ? ` and ${owned.length - 4} more treasures` : ""}.`);
  // Succession.
  const succ = n.consequences[de?.id ?? -1]?.map((c) => h.events[c]).filter((e) => e.type === "succession" || e.type === "title" || e.type === "usurpation" || e.type === "extinction");
  for (const e of succ ?? []) {
    if (e.type === "succession") endLines.push(`${R2(n, id, e, "heir")} succeeded ${f.sex === "M" ? "him" : "her"} as head of the House of ${h.houses[e.participants[0].id].name}.`);
    if (e.type === "extinction") endLines.push(`With ${f.sex === "M" ? "him" : "her"} the House of ${h.houses[e.participants[0].id].name} died out.`);
  }
  out.push("", endLines.join(" "));
  return out.join("\n");
}

function R2(n: Narrator, subject: Id, e: WorldEvent, role: string): string {
  const p = e.participants.find((x) => x.role === role);
  if (!p) return "Someone";
  const s = n.rel(subject, p.id);
  return s.charAt(0).toUpperCase() + s.slice(1);
}
