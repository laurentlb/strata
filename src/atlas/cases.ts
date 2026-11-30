// Open cases: mysteries built from the history's hidden truths, for the Atlas.
// The reader gets the public evidence (never the hidden truth), names a
// suspect, and only then sees what really happened.
//
//   - "Who killed X?"       a secret murder (official cause: a fever, a fall…)
//   - "Whose child was X?"  an heir of hidden parentage (temperament is inherited: resemblance is a clue)
//   - "Who stole X?"        a treasure taken in secret by a rival

import { hash32 } from "../core/rng";
import { History, Id, TICKS_PER_YEAR, TRAIT_NAMES, WorldEvent } from "../core/types";
import { Narrator } from "../narrate/biography";

export interface Case {
  id: number;
  kind: "murder" | "parentage" | "theft";
  title: string;
  question: string;
  intro: string;
  clues: string[];
  suspects: Id[]; // figure ids, shuffled
  answer: Id;
  reveal: string;
  storyEvent: Id; // an event to link "read the whole story"
  year: number;
  place: Id | null;
  score: number;
}

/** Remove hidden truths from a text, so clues never give the answer away. */
const publicText = (t: string) => t.replace(/\[\[.*?\]\]/g, "").replace(/\s+/g, " ").trim();
const reveal = (t: string) => t.replace(/\[\[(.*?)\]\]/g, "$1");

export function buildCases(h: History, n: Narrator, eventText: (n: Narrator, e: WorldEvent) => string): Case[] {
  const year = (t: number) => h.meta.config.startYear + Math.floor(t / TICKS_PER_YEAR);
  const consequences: Id[][] = h.events.map(() => []);
  for (const e of h.events) for (const c of e.causes) consequences[c].push(e.id);
  const fig = (e: WorldEvent, role: string) => e.participants.find((p) => p.role === role && p.kind === "figure")?.id ?? null;
  const aliveAt = (id: Id, tick: number) => {
    const f = h.figures[id];
    return f.birthTick <= tick - 16 * TICKS_PER_YEAR && (f.deathTick ?? Infinity) >= tick;
  };
  const byFigure = new Map<Id, WorldEvent[]>();
  for (const e of h.events) for (const p of e.participants) if (p.kind === "figure") byFigure.set(p.id, [...(byFigure.get(p.id) ?? []), e]);
  const rivalsOf = (id: Id, before: number) =>
    (byFigure.get(id) ?? []).filter((e) => e.type === "rivalry" && e.tick <= before).map((e) => e.participants.find((p) => p.id !== id)!.id);
  const titled = (id: Id) => h.titles.some((t) => t.holders.some((x) => x.figureId === id));
  /** Up to 4 suspects: the culprit, the given ones, then local men of other houses alive at the time; shuffled. */
  const pickSuspects = (caseKey: number, culprit: Id, others: Id[], place: Id | null, tick: number, exclude: Id[], sex: "M" | null): Id[] => {
    const out = [culprit];
    for (const o of others) if (!out.includes(o) && !exclude.includes(o) && aliveAt(o, tick) && out.length < 4) out.push(o);
    if (out.length < 4 && place !== null) {
      const locals = h.figures
        .filter((f) => f.birthSettlementId === place && aliveAt(f.id, tick) && (sex === null || f.sex === sex) && !out.includes(f.id) && !exclude.includes(f.id))
        .map((f) => f.id)
        .sort((a, b) => hash32(caseKey, String(a)) - hash32(caseKey, String(b)));
      for (const l of locals) if (out.length < 4) out.push(l);
    }
    return out.sort((a, b) => hash32(caseKey + 7, String(a)) - hash32(caseKey + 7, String(b)));
  };
  const cases: Omit<Case, "id">[] = [];

  // ---- secret murders ----
  for (const m of h.events.filter((e) => e.type === "murder" && e.data?.secret)) {
    const victim = fig(m, "victim");
    const killer = fig(m, "murderer");
    if (victim === null || killer === null) continue;
    const death = consequences[m.id].map((c) => h.events[c]).find((e) => e.type === "death" && e.participants[0].id === victim);
    if (!death) continue;
    const clues: string[] = [];
    const official = String(death.data?.apparent ?? "an illness");
    clues.push(`The record of the death: ${publicText(eventText(n, death))}`);
    const rivals = rivalsOf(victim, m.tick);
    for (const e of (byFigure.get(victim) ?? []).filter((x) => x.type === "rivalry" && x.tick <= m.tick)) clues.push(`${year(e.tick)}: ${publicText(eventText(n, e))}`);
    const accusations = h.events.filter((e) => e.type === "accusation" && e.causes[0] === m.id);
    for (const a of accusations) clues.push(`${year(a.tick)}: ${publicText(eventText(n, a))}`);
    const gains = consequences[death.id].map((c) => h.events[c]).filter((e) => e.type === "title" || e.type === "succession" || e.type === "usurpation");
    for (const g of gains) clues.push(`Who gained: ${publicText(eventText(n, g))}`);
    const ghost = h.legends.find((l) => l.kind === "ghost" && l.subjectKind === "figure" && l.subjectId === victim);
    if (ghost) clues.push(`What the people of ${n.place(ghost.place)} later told: "${ghost.versions[0].text}"`);
    const beneficiaries = gains.map((g) => fig(g, "holder") ?? fig(g, "heir") ?? fig(g, "usurper")).filter((x): x is Id => x !== null);
    const accused = accusations.map((a) => fig(a, "accused")).filter((x): x is Id => x !== null);
    const suspects = pickSuspects(m.id, killer, [...accused, ...rivals, ...beneficiaries], death.place, m.tick, [victim], null);
    if (suspects.length < 3 || clues.length < 2) continue;
    cases.push({
      kind: "murder",
      title: `The death of ${n.name(victim)}`,
      question: `Who killed ${n.name(victim)}?`,
      intro: `${n.name(victim)} died at ${n.place(death.place)} in ${year(death.tick)}, aged ${death.data?.age}, of ${official} — or so it was recorded. Not everyone believed it.`,
      clues,
      suspects,
      answer: killer,
      reveal: `${reveal(eventText(n, m))}${accusations.some((a) => !a.data?.true) ? " The man who was accused was innocent." : ""}`,
      storyEvent: m.id,
      year: year(m.tick),
      place: death.place,
      score: 30 + (titled(victim) ? 25 : 0) + accusations.length * 15 + (ghost ? 15 : 0) + rivals.length * 5,
    });
  }

  // ---- hidden parentage ----
  const traitDist = (a: Id, b: Id) => TRAIT_NAMES.reduce((s, k) => s + Math.abs(h.figures[a].traits[k] - h.figures[b].traits[k]), 0);
  for (const child of h.figures.filter((f) => f.biologicalFatherId !== null && f.fatherId !== null && f.motherId !== null)) {
    if (!titled(child.id) && !h.houses.some((x) => x.heads.some((y) => y.figureId === child.id))) continue;
    const mother = child.motherId!;
    const recorded = child.fatherId!;
    const truth = child.biologicalFatherId!;
    const birth = h.events.find((e) => e.type === "birth" && e.participants[0].id === child.id);
    if (!birth) continue;
    const husbandsFriends = (byFigure.get(recorded) ?? []).filter((e) => e.type === "friendship" && e.tick <= birth.tick).map((e) => e.participants.find((p) => p.id !== recorded)!.id);
    const suspects = pickSuspects(child.id, truth, [recorded, ...husbandsFriends], birth.place, birth.tick, [child.id, mother], "M");
    if (!suspects.includes(recorded)) suspects[suspects.length - 1] = recorded;
    const clues: string[] = [];
    clues.push(`The record of the birth: ${publicText(eventText(n, birth))}`);
    for (const e of (byFigure.get(mother) ?? []).filter((x) => ["love", "heartbreak", "betrayal"].includes(x.type) && x.tick <= birth.tick + 5 * TICKS_PER_YEAR))
      clues.push(`${year(e.tick)}: ${publicText(eventText(n, e))}`);
    for (const fr of husbandsFriends) clues.push(`${n.name(fr)} was a close friend of ${n.name(recorded)}, and often in his house.`);
    // Resemblance: temperament is inherited.
    const resemble = suspects
      .map((s) => [s, traitDist(child.id, s)] as [Id, number])
      .sort((a, b) => a[1] - b[1])
      .map(([s, d]) => `${n.name(s)} (${d < 160 ? "a strong likeness" : d < 260 ? "some likeness" : "little likeness"})`);
    const pos = child.sex === "M" ? "his" : "her";
    clues.push(`Those who knew ${n.name(child.id)} compared ${pos} temperament with the men around ${pos} mother: ${resemble.join("; ")}.`);
    cases.push({
      kind: "parentage",
      title: `The blood of ${n.name(child.id)}`,
      question: `Who was the true father of ${n.name(child.id)}?`,
      intro: `${n.name(child.id)} was born at ${n.place(birth.place)} in ${year(birth.tick)}, the ${child.sex === "M" ? "son" : "daughter"} of ${n.name(recorded)} and ${n.name(mother)} — so the record says. Some whispered otherwise.`,
      clues,
      suspects,
      answer: truth,
      reveal:
        truth === recorded
          ? `${n.name(recorded)} was indeed the father.`
          : `The father was ${n.name(truth)}, the secret lover of ${n.name(mother)}. ${n.name(child.id)} was not of the blood of the House of ${n.houseName(h.figures[recorded].houseId)}.`,
      storyEvent: birth.id,
      year: year(birth.tick),
      place: birth.place,
      score: 35 + (titled(child.id) ? 25 : 0) + clues.length * 3,
    });
  }

  // ---- thefts ----
  for (const e of h.events.filter((x) => x.type === "artifact" && x.data?.action === "stolen")) {
    const thief = fig(e, "thief");
    const owner = fig(e, "owner");
    if (thief === null || owner === null) continue;
    const a = h.artifacts[Number(e.data?.artifactId)];
    const rivals = rivalsOf(owner, e.tick);
    const clues: string[] = [];
    clues.push(`In ${year(e.tick)}, ${n.artifactName(a.id)} vanished from the keeping of ${n.name(owner)} at ${n.place(e.place)}.`);
    for (const r of (byFigure.get(owner) ?? []).filter((x) => x.type === "rivalry" && x.tick <= e.tick)) clues.push(`${year(r.tick)}: ${publicText(eventText(n, r))}`);
    const later = a.owners.filter((o) => o.tick > e.tick && o.figureId !== null).slice(0, 2);
    for (const o of later) clues.push(`In ${year(o.tick)}, ${n.artifactName(a.id)} was seen in the hands of ${n.name(o.figureId!)}.`);
    const suspects = pickSuspects(e.id, thief, rivals, e.place, e.tick, [owner], null);
    if (suspects.length < 3) continue;
    cases.push({
      kind: "theft",
      title: `The theft of ${n.artifactName(a.id)}`,
      question: `Who stole ${n.artifactName(a.id)}?`,
      intro: `${n.artifactName(a.id).replace(/^the /, "The ")}, ${a.material}, belonged to ${n.name(owner)}. In ${year(e.tick)} it disappeared.`,
      clues,
      suspects,
      answer: thief,
      reveal: `${n.name(thief)} stole it, out of his rivalry with ${n.name(owner)}.`,
      storyEvent: e.id,
      year: year(e.tick),
      place: e.place,
      score: 25 + rivals.length * 5 + later.length * 5,
    });
  }

  cases.sort((a, b) => b.score - a.score || a.year - b.year);
  return cases.slice(0, 60).map((c, i) => ({ ...c, id: i }));
}
