// What people wanted and what they knew: goals with their ends, secrets
// learned (and how), lies believed, and — the archaeologist's privilege —
// what they never knew about their own lives.

import { Goal, History, Id, SecretRecord } from "../core/types";
import type { Narrator } from "./biography";

export interface MindLine {
  from: number; // year
  to: number | null; // year, or null if still true at the end
  text: string;
  secret: boolean;
}

const CAUSE_SCORE: Record<string, string> = {
  affair: "to punish {T}, who had lain with {his} wife",
  betrayal: "to punish {T}, who had lain with {his} wife",
  usurpation: "to win back what {T} had taken",
  challenge: "to take from {T}, a bastard, what should not be his",
  artifact: "to make {T} pay for a theft",
  revelation: "to make {T} pay for what had come to light",
  confession: "to make {T} pay for what had come to light",
  blackmail: "to be rid of {T}",
  conquest: "to be revenged on {T} for a lost land",
};

const indexes: WeakMap<History, { goals: Map<Id, Goal[]>; secrets: Map<Id, SecretRecord[]> }> = new WeakMap();
function index(h: History) {
  let x = indexes.get(h);
  if (x) return x;
  const goals = new Map<Id, Goal[]>();
  for (const g of h.goals ?? []) goals.set(g.holder, [...(goals.get(g.holder) ?? []), g]);
  const secrets = new Map<Id, SecretRecord[]>();
  const add = (id: Id, s: SecretRecord) => {
    const l = secrets.get(id) ?? [];
    if (!l.includes(s)) l.push(s);
    secrets.set(id, l);
  };
  for (const s of h.secrets ?? []) {
    for (const k of s.known) add(k.id, s);
    for (const r of s.rumours) add(r.holder, s);
    add(s.victim, s);
    if (s.kind === "parentage") {
      const recorded = h.figures[s.victim].fatherId;
      if (recorded !== null) add(recorded, s);
    }
  }
  x = { goals, secrets };
  indexes.set(h, x);
  return x;
}

export function goalLines(n: Narrator, id: Id): MindLine[] {
  const h = n.h;
  const f = h.figures[id];
  const his = f.sex === "M" ? "his" : "her";
  const he = f.sex === "M" ? "he" : "she";
  const y = (t: number) => n.year(t);
  const out: MindLine[] = [];
  for (const g of index(h).goals.get(id) ?? []) {
    const T = n.rel(id, g.target);
    let aim = "";
    switch (g.kind) {
      case "avenge":
        aim = `to avenge ${g.victim !== null ? n.rel(id, g.victim) : "a death"} on ${T}`;
        break;
      case "score": {
        const cause = g.causeEventId !== null ? h.events[g.causeEventId] : null;
        aim = (CAUSE_SCORE[cause?.type ?? ""] ?? "to settle a score with {T}").replace("{T}", T).replace("{his}", his);
        break;
      }
      case "seize":
        aim = g.titleId !== null ? `to take the ${h.titles[g.titleId].name} by killing ${T}` : `to bring down ${T}`;
        break;
      case "conspire":
        aim = `to help bring down ${T}, in a secret plot`;
        break;
      case "extort":
        aim = `to make ${T} pay for ${his} silence`;
        break;
      case "silence":
        aim = `to be rid of ${T}, who knew too much`;
        break;
      case "longing":
        aim = `${T}, the love ${he} had lost`;
        break;
    }
    const end = g.until !== null ? y(g.until) : null;
    const tName = h.figures[g.target].givenName;
    const outcome: Record<Goal["outcome"], string> = {
      achieved: g.kind === "longing" ? ` — and married at last, in ${end}` : g.kind === "silence" ? `, until ${tName} was silenced (${end})` : ` — achieved in ${end}`,
      failed: ` — and failed, in ${end}`,
      betrayed: ` — until ${he} betrayed the plot (${end})`,
      exposed: g.kind === "extort" || g.kind === "silence" ? ` — until ${end}` : ` — until the plot was exposed, in ${end}`,
      "target died": ` — until ${tName} died, in ${end}`,
      "died first": ` — but died first, in ${end}`,
      peace: ` — until a peace was made, in ${end}`,
      "gave up": ` — and let it go by ${end}`,
      ongoing: " — still, when the record ends",
      lost: ` — until ${tName} died, in ${end}`,
    };
    const verb = g.kind === "longing" ? "Longed for" : "Wanted";
    let text = `${verb} ${aim}${outcome[g.outcome]}.`;
    if (g.mistaken) text = text.replace(/\.$/, `. But ${tName} was innocent.`);
    out.push({ from: y(g.since), to: end, text, secret: g.secret || g.mistaken });
  }
  return out;
}

export function knowledgeLines(n: Narrator, id: Id): MindLine[] {
  const h = n.h;
  const he = h.figures[id].sex === "M" ? "he" : "she";
  const y = (t: number) => n.year(t);
  const out: MindLine[] = [];
  for (const s of index(h).secrets.get(id) ?? []) {
    const C = n.rel(id, s.culprit);
    const V = n.rel(id, s.victim);
    const what =
      s.kind === "murder"
        ? `that ${C} had murdered ${V}`
        : s.kind === "affair"
          ? `that ${C} was the lover of ${s.accomplice !== null ? n.rel(id, s.accomplice) : "a married woman"}`
          : s.kind === "parentage"
            ? `that ${V} was the child of ${C}`
            : `that ${C} had robbed ${V}`;
    const k = s.known.find((x) => x.id === id);
    const revealed = s.revealedTick !== null ? ` It became known to all in ${y(s.revealedTick)}.` : "";
    if (k && k.how !== "did it" && k.how !== "took part" && k.how !== "is the mother") {
      out.push({ from: y(k.tick), to: null, text: `Knew ${what} (${he} ${k.how}).${revealed}`, secret: true });
    }
    for (const r of s.rumours.filter((x) => x.holder === id)) {
      const crime = s.kind === "murder" ? `had murdered ${V}` : s.kind === "affair" ? `was a wife's lover` : s.kind === "theft" ? `had robbed ${V}` : `had fathered ${V}`;
      out.push({ from: y(r.tick), to: null, text: `Believed, from ${n.rel(id, r.from)}'s tale, that ${n.rel(id, r.blamed)} ${crime}. It was a lie.`, secret: true });
    }
    // What they never knew about their own lives.
    const concerned = s.victim === id || (s.kind === "parentage" && h.figures[s.victim].fatherId === id) || (s.kind === "affair" && s.victim === id);
    if (concerned && !k && (s.revealedTick === null || s.revealedTick > (h.figures[id].deathTick ?? h.meta.endTick))) {
      const act = h.events[s.eventId];
      const never =
        s.kind === "murder"
          ? null // the victim of a murder never learns it
          : s.kind === "parentage"
            ? s.victim === id
              ? `Never knew that ${his(h, id)} true father was ${C}.`
              : `Never knew that ${V} was not ${his(h, id)} child, but ${C}'s.`
            : s.kind === "affair"
              ? `Never knew that ${s.accomplice !== null ? n.rel(id, s.accomplice) : "his wife"} had ${C} for a lover.`
              : `Never knew who had robbed ${him(h, id)}: ${C}.`;
      if (never) out.push({ from: y(act.tick), to: null, text: never, secret: true });
    }
  }
  // Murdered in secret: the record says otherwise.
  const de = n.deathEvent[id];
  if (de?.data?.apparent && de.data.killer !== undefined) out.push({ from: y(de.tick), to: null, text: `Died believed a victim of ${de.data.apparent}; ${n.name(Number(de.data.killer))} had killed ${him(h, id)}.`, secret: true });
  out.sort((a, b) => a.from - b.from);
  return out;
}

const his = (h: Narrator["h"], id: Id) => (h.figures[id].sex === "M" ? "his" : "her");
const him = (h: Narrator["h"], id: Id) => (h.figures[id].sex === "M" ? "him" : "her");
