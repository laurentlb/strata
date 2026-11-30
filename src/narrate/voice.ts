// Voice: the craft layer of narration — motives from character, natural
// references (first names, pronouns), time phrases with seasons, foreshadowing,
// spoken lines, epitaphs, human consequences, hooks, prologues and epilogues.

import { Figure, History, Id, TICKS_PER_YEAR, WorldEvent } from "../core/types";
import type { Narrator } from "./biography";
import { kinship } from "./kinship";

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const SEASONS = ["winter", "winter", "spring", "spring", "spring", "summer", "summer", "summer", "autumn", "autumn", "autumn", "winter"];
export const season = (tick: number) => SEASONS[((tick % 12) + 12) % 12];
const NUM = ["no", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve"];
const num = (k: number) => NUM[k] ?? String(k);

/** A short character clause for an act ("Proud and ambitious, "), or "". */
export function motive(n: Narrator, id: Id | null, act: "quarrel" | "vengeance" | "murder" | "duel" | "plot"): string {
  if (id === null) return "";
  const t = n.h.figures[id].traits;
  const words: string[] = [];
  if (act === "quarrel") {
    if (t.ambition > 50) words.push("ambitious");
    if (t.boldness > 55) words.push("hot-headed");
    if (t.greed > 55) words.push("grasping");
    if (t.vengefulness > 60) words.push("quick to take offence");
  } else if (act === "vengeance") {
    const his = n.h.figures[id].sex === "M" ? "his" : "her";
    if (t.vengefulness > 50) return n.pick(id + 3, ["Unable to forgive, ", `Nursing ${his} hatred, `, `True to ${his} oath, `]);
    if (t.boldness > 50) return "Fearless, ";
  } else if (act === "murder" || act === "plot") {
    if (t.ambition > 40 && t.honesty < -30) return n.pick(id + 5, ["Ambitious and without scruple, ", "Hungry for power, ", "Cold and calculating, "]);
    if (t.greed > 50) return "Greedy for land, ";
  } else if (act === "duel") {
    if (t.boldness > 60) return "Bold to the point of folly, ";
  }
  if (!words.length) return "";
  return cap(words.slice(0, 2).join(" and ")) + ", ";
}

/** Time phrase between two events, with seasons and some variety. */
export function connector(n: Narrator, prevTick: number | null, tick: number, seed: number): string {
  const y = n.year(tick);
  const s = season(tick);
  if (prevTick === null) return n.pick(seed, [`In ${y}, `, `In the ${s} of ${y}, `]);
  const gap = Math.floor((tick - prevTick) / TICKS_PER_YEAR);
  if (n.year(tick) === n.year(prevTick)) {
    if (season(prevTick) !== s) return `That ${s}, `;
    return n.pick(seed, ["That same year, ", "Soon after, ", "Before the year was out, "]);
  }
  if (gap <= 1) return n.pick(seed, ["The next year, ", "A year later, ", `The following ${s}, `]);
  if (gap < 10) return n.pick(seed, [`${cap(num(gap))} years later, `, `${cap(num(gap))} years passed. In ${y}, `]);
  if (gap >= 20) return n.pick(seed, [`Many years later, in ${y}, `, `A generation passed. In ${y}, `]);
  return `In ${y}, `;
}

/** "He left a widow and three children; the eldest, Odo, was nine." */
export function leftBehind(n: Narrator, id: Id, tick: number): string | null {
  const h = n.h;
  const f = h.figures[id];
  const alive = (x: Figure) => x.birthTick <= tick && (x.deathTick === null || x.deathTick > tick);
  const kids = f.childIds.map((c) => h.figures[c]).filter(alive);
  const spouse = f.spouseIds.map((s) => h.figures[s]).find((s) => alive(s) && (s.fadeTick === null || s.fadeTick > tick));
  const He = f.sex === "M" ? "He" : "She";
  if (!kids.length && !spouse) return null;
  const parts: string[] = [];
  if (spouse) parts.push(f.sex === "M" ? "a widow" : "a widower");
  if (kids.length) parts.push(`${kids.length === 1 ? "one child" : `${num(kids.length)} children`}`);
  let s = `${He} left ${parts.join(" and ")}`;
  const minors = kids.filter((k) => (tick - k.birthTick) / TICKS_PER_YEAR < 16);
  if (minors.length && kids.length > 0) {
    const eldest = kids[0];
    const age = Math.floor((tick - eldest.birthTick) / TICKS_PER_YEAR);
    const who = kids.length === 1 ? `${f.sex === "M" ? "his" : "her"} only child` : "the eldest";
    if (age < 16) s = s.replace(/one child$/, "a child") + `; ${who}, ${n.name(eldest.id)}, was ${age < 13 ? num(age) : age}`;
  }
  return s + ".";
}

/** The people's words, for a few kinds of events. */
export function spoken(n: Narrator, e: WorldEvent): string | null {
  const f = (role: string) => e.participants.find((p) => p.role === role && p.kind === "figure")?.id ?? null;
  const first = (id: Id | null) => (id === null ? "him" : n.h.figures[id].givenName);
  switch (e.type) {
    case "accusation": {
      const accused = f("accused");
      return n.pick(e.id, [`“It was ${first(accused)}!” ${n.name(f("accuser")!)} cried before the lords.`, `“Blood calls for blood,” ${n.name(f("accuser")!)} said, “and ${first(accused)} shed it.”`]);
    }
    case "confession": {
      const kind = String(e.data?.kind);
      const victim = first(f("victim"));
      const own = f("penitent") === f("culprit") || f("penitent") === f("accomplice");
      if (!own) return `“I have kept silent too long,” ${n.name(f("penitent")!)} whispered on the deathbed.`;
      const line = kind === "murder" ? `It was I who killed ${victim}` : kind === "parentage" ? `${victim} is not my husband's child` : kind === "affair" ? "I betrayed my marriage" : `I took what was not mine from ${victim}`;
      return `“Forgive me,” ${n.name(f("penitent")!)} whispered on the deathbed. “${line}.”`;
    }
    case "rebellion":
      return n.pick(e.id, [`“A king who does not keep faith with his lords is no king,” ${n.name(f("leader")!)} declared.`, `“Enough,” said ${n.name(f("leader")!)}, and raised his banner.`]);
    default:
      return null;
  }
}

/** A vow of vengeance, spoken before the first attempt. */
export function oath(n: Narrator, avenger: Id, target: Id, avenged: Id | null): string | null {
  const t = n.h.figures[target].givenName;
  const kin = avenged !== null ? kinship(n.h, avenger, avenged) : null;
  if (!kin || kin === "self") return null; // only kin swear blood oaths
  const what = `my ${kin}'s blood`;
  return n.pick(avenger + target, [`“I will not rest until ${t} pays for ${what},” ${n.name(avenger)} swore.`, `“${t} will answer for ${what},” ${n.name(avenger)} swore.`]);
}

/** Tombs flatter. */
export function epitaph(n: Narrator, id: Id): string {
  const f = n.h.figures[id];
  const t = f.traits;
  const he = f.sex === "M";
  const virtues: [number, string][] = [
    [t.honesty, he ? "a just and honest man" : "a just and honest lady"],
    [t.piety, "a faithful servant of God"],
    [t.boldness, "fearless before his enemies"],
    [-t.greed, "generous to the poor"],
    [-t.vengefulness, "merciful to those who wronged " + (he ? "him" : "her")],
  ];
  const best = virtues.sort((a, b) => b[0] - a[0])[0][1];
  const style = n.styleOf(id);
  return `“Here lies ${f.givenName}${style ? `, ${style}` : ""}, ${best}.”`;
}

/** Foreshadowing: a hint, when the story later shows how it ended. */
export function foreshadow(n: Narrator, e: WorldEvent, later: WorldEvent[]): string | null {
  const ids = e.participants.filter((p) => p.kind === "figure").map((p) => p.id);
  const both = (x: WorldEvent) => ids.length >= 2 && ids.slice(0, 2).every((id) => x.participants.some((p) => p.id === id));
  switch (e.type) {
    case "rivalry":
      if (later.some((x) => both(x) && ((x.type === "duel" && x.data?.fatal) || (x.type === "vengeance" && x.data?.outcome !== "failed") || x.type === "murder" || x.type === "coup")))
        return n.pick(e.id, ["It was a quarrel that would end in blood.", "Neither man would forget it."]);
      return null;
    case "friendship":
      if (later.some((x) => x.type === "betrayal" && both(x))) return "It was a friendship that would not survive.";
      return null;
    case "marriage": {
      const wife = e.participants.find((p) => p.role === "wife")!.id;
      if (later.some((x) => (x.type === "affair" || x.type === "betrayal") && x.participants.some((p) => p.id === wife))) return "It was not to be a faithful marriage.";
      return null;
    }
    case "title":
    case "usurpation": {
      const holder = e.participants.find((p) => p.role === "holder" || p.role === "usurper")?.id;
      if (holder !== undefined && later.some((x) => ["coup", "deposition", "usurpation", "conspiracy"].includes(x.type) && x.participants.some((p) => p.id === holder && ["target", "deposed", "predecessor"].includes(p.role))))
        return "He would not hold it in peace.";
      return null;
    }
    case "love":
      if (later.some((x) => x.type === "heartbreak" && both(x))) return "It was a love that would not be allowed to last.";
      return null;
    default:
      return null;
  }
}

/**
 * Natural references in a finished text: a figure's full name at first
 * mention, then the given name (unless two people share it), and "he"/"she"
 * when a sentence opens with the same person as the previous one and nobody
 * else of that sex stood in it.
 */
export function polish(h: History, text: string, subject: Id | null = null): string {
  const seen = new Map<Id, true>();
  const givenToIds = new Map<string, Set<Id>>();
  for (const m of text.matchAll(/\{\{f:(\d+)\|/g)) {
    const id = Number(m[1]);
    const g = h.figures[id].givenName;
    if (!givenToIds.has(g)) givenToIds.set(g, new Set());
    givenToIds.get(g)!.add(id);
  }
  // Pronouns first (needs full markup), sentence by sentence.
  const sentences = text.split(/(?<=[.!?”\]])\s+(?=[A-Z“\[])/);
  let prevLead: Id | null = null;
  let prevOthersSameSex = new Set<string>();
  const out: string[] = [];
  for (const s of sentences) {
    const m = s.match(/^((?:In [^,{]{1,30}, |That [a-z]+, |Soon after, |Before the year was out, |The next year, |A year later, |The following [a-z]+, |[A-Z][a-z]+ years later, |Many years later, in \d+, |In \d+, )?)\{\{f:(\d+)\|([^}]*)\}\}/);
    let t = s;
    if (m) {
      const lead = Number(m[2]);
      const sex = h.figures[lead].sex;
      if (lead === prevLead && lead !== subject && !prevOthersSameSex.has(sex)) {
        const pron = sex === "M" ? "he" : "she";
        t = m[1] + (m[1] ? pron : cap(pron)) + s.slice(m[0].length);
      }
      prevLead = lead;
    } else prevLead = null;
    prevOthersSameSex = new Set();
    for (const x of s.matchAll(/\{\{f:(\d+)\|/g)) {
      const id = Number(x[1]);
      if (id !== prevLead) prevOthersSameSex.add(h.figures[id].sex);
    }
    out.push(t);
  }
  // Then short names after the first mention.
  return out.join(" ").replace(/\{\{f:(\d+)\|([^}]*)\}\}/g, (all, idStr: string, label: string) => {
    const id = Number(idStr);
    if (!seen.has(id)) {
      seen.set(id, true);
      return all;
    }
    const g = h.figures[id].givenName;
    if ((givenToIds.get(g)?.size ?? 0) > 1) return all;
    return `{{f:${id}|${g}}}`;
  });
}

/** Strip link markup for plain-text outputs. */
export function plain(text: string): string {
  return text.replace(/\{\{.:\d+\|([^}]*)\}\}/g, "$1");
}
