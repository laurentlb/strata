// Tell a sifted story as prose: event sentences with time and causal connectors.

import { Artifact, History, Id, TICKS_PER_YEAR, WorldEvent } from "../core/types";
import type { Story } from "../analysis/sift";
import { Narrator } from "./biography";
import { kinship } from "./kinship";
import { connector, foreshadow, leftBehind, motive, oath, plain, polish, spoken } from "./voice";

function cap(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

export function eventSentence(n: Narrator, e: WorldEvent): string | null {
  const h = n.h;
  const f = (role: string) => {
    const p = e.participants.find((x) => x.role === role && x.kind === "figure");
    return p ? p.id : null;
  };
  const N = (role: string) => {
    const id = f(role);
    return id === null ? "someone" : n.name(id);
  };
  const rel = (subjectRole: string, otherRole: string) => {
    const a = f(subjectRole);
    const b = f(otherRole);
    if (a === null || b === null) return N(otherRole);
    return n.rel(a, b);
  };
  const place = n.place(e.place);
  switch (e.type) {
    case "rivalry":
      return `${N("instigator")} fell out with ${N("rival")} over ${e.data?.over}.`;
    case "duel":
      return `${N("winner")} ${e.data?.fatal ? "killed" : "defeated"} ${N("loser")} in a duel at ${place}.`;
    case "murder":
      return e.data?.secret
        ? `${N("victim")} died at ${place}, of ${e.data?.method} — so it was said. [In truth, ${rel("victim", "murderer")} had murdered him, for ${e.data?.motive}.]`
        : `${N("murderer")} murdered ${rel("murderer", "victim")} at ${place}, for ${e.data?.motive}.`;
    case "plot":
      return `${N("plotter")}'s plot against ${rel("plotter", "target")} was uncovered.`;
    case "accusation":
      return `${N("accuser")} accused ${N("accused")} of the death of ${rel("accuser", "victim")}.${e.data?.true ? "" : " [He was innocent.]"}`;
    case "vengeance": {
      const av = f("avenged") !== null ? ` for ${rel("avenger", "avenged")}` : "";
      if (e.data?.outcome === "killed") return `${N("avenger")} took vengeance${av}, killing ${N("target")}.`;
      if (e.data?.outcome === "attacker_died") return `${N("avenger")} sought vengeance${av} on ${N("target")}, and was killed in the attempt.`;
      return `${N("avenger")} tried to take vengeance${av} on ${N("target")}, and failed.`;
    }
    case "feud":
      return `It became a blood feud between the ${h.houses[e.participants[0].id].name} and the ${h.houses[e.participants[1].id].name}.`;
    case "reconciliation":
      return e.participants.some((p) => p.role === "peacemaker")
        ? `${N("peacemaker")} brokered a peace: ${N("groom")} married ${N("bride")}.`
        : `Peace came at last when ${N("groom")} married ${N("bride")}.`;
    case "execution":
      return `${N("condemned")} was executed by order of ${N("judge")}.`;
    case "usurpation":
      return `On the death of ${N("predecessor")}, ${rel("predecessor", "usurper")} seized the ${e.data?.title}${f("rightful_heir") !== null ? `, setting aside the rightful heir, ${rel("predecessor", "rightful_heir")}` : ""}.`;
    case "title":
      return `${N("holder")} became ${String(e.data?.title).replace("Lordship of", "lord of").replace("Kingdom of", "ruler of")}.`;
    case "succession":
      return `${N("heir")} became head of the House of ${h.houses[e.participants[0].id].name}.`;
    case "war":
      return `${N("aggressor")} of ${String(e.data?.attacker).replace("Kingdom of ", "")} declared war on ${String(e.data?.defender).replace("Kingdom of ", "")}, driven by ${e.data?.motive}.`;
    case "battle": {
      const dead = h.events.filter((x) => x.type === "death" && x.causes.includes(e.id)).map((x) => n.name(x.participants[0].id));
      return `At the ${e.data?.name}, victory went to ${String(e.data?.victor).replace("Kingdom of ", "")}${dead.length ? `; among the fallen were ${dead.slice(0, 4).join(", ")}${dead.length > 4 ? ` and ${dead.length - 4} more` : ""}` : ""}.`;
    }
    case "conquest":
      return `${String(e.data?.title).replace("Lordship of", "The lordship of")} passed to ${String(e.data?.to).replace("Kingdom of ", "")}${f("former_lord") !== null ? `; ${N("former_lord")} ${e.data?.fate === "dispossessed" ? "was dispossessed" : "submitted"}` : ""}.`;
    case "peace":
      return `Peace was made after ${e.data?.battles} battles.`;
    case "friendship":
      return `${n.name(e.participants[0].id)} and ${n.name(e.participants[1].id)} became friends.`;
    case "affair":
      return `[In secret, ${N("wife")}, wife of ${N("husband")}, took ${N("lover")}${e.data?.withFriend ? ", her husband's friend," : ""} as her lover.]`;
    case "betrayal":
      return `${N("betrayed")} discovered that ${N("lover")}${e.data?.friend ? ", his friend," : ""} was his wife's lover.`;
    case "marriage":
      return e.data?.love && !e.data?.eloped ? `${N("husband")} and ${N("wife")} married for love.` : e.data?.eloped || e.data?.alliance || e.data?.reconciliation ? null : null;
    case "birth":
      return e.data?.hiddenFather !== undefined ? `${N("child")} was born, a child of ${N("father")} — so all believed. [The true father was ${n.name(Number(e.data.hiddenFather))}.]` : null;
    case "foundation":
      return e.participants.length ? `${N("founder")} founded the ${e.data?.name}.` : null;
    case "ruin":
      if (e.data?.siteId === undefined) return `The House of ${h.houses[e.participants[0].id].name} was ruined by debt.`;
      return `The ${e.data?.name} was ${e.data?.how}.`;
    case "loan":
      return `${N("debtor")} borrowed ${e.data?.amount} marks from ${N("creditor")}.`;
    case "default":
      return `${N("debtor")} could not repay his debt to ${N("creditor")}.`;
    case "sale":
      return e.data?.how === "seized for debt"
        ? `${N("buyer")} seized the ${e.data?.title} from ${N("seller")} for his unpaid debts.`
        : `${N("seller")}, ruined, sold the ${e.data?.title} to ${N("buyer")}.`;
    case "ennoblement":
      return e.data?.how === "knighthood" ? `${N("head")} was knighted; his merchant house entered the nobility.` : `The House of ${h.houses[e.participants[0].id].name}, risen in trade, became a landed house.`;
    case "artifact": {
      const art = n.artifactName(Number(e.data?.artifactId));
      switch (e.data?.action) {
        case "made":
          return f("owner") !== null ? `${N("owner")} received ${art}, ${e.data?.occasion}.` : `${art.charAt(0).toUpperCase() + art.slice(1)} was made, ${e.data?.occasion}.`;
        case "looted":
          return `${N("taker")} took ${art} from the body of ${N("fallen")}.`;
        case "lost":
          return `${art.charAt(0).toUpperCase() + art.slice(1)} was lost at the ${e.data?.where}.`;
        case "stolen":
          return `[In secret, ${N("thief")} stole ${art} from ${N("owner")}.]`;
        case "sold":
          return `${N("seller")} sold ${art} to ${N("buyer")} for ${e.data?.price} marks.`;
        case "donated":
          return `${N("donor")} left ${art} to the ${e.data?.site}.`;
        default:
          return null;
      }
    }
    case "discovery":
      if (e.data?.false) {
        const k = String(e.data?.kind);
        const wrong = k === "murder" ? `had murdered ${N("victim")}` : k === "affair" ? `had lain with the wife of ${N("victim")}` : k === "theft" ? `had robbed ${N("victim")}` : `had fathered ${N("victim")}`;
        return `[From ${N("teller")}'s tale, ${N("knower")} came to believe that ${N("blamed")} ${wrong}. It was not true.]`;
      }
      return `[${N("knower")} learned the secret of ${N("culprit")}.]`;
    case "village":
      return villageSentence(n, e);
    case "blackmail":
      return `[${N("blackmailer")} began to make ${N("victim")} pay for silence.]`;
    case "revelation": {
      const k = String(e.data?.kind);
      const what = k === "murder" ? `that ${N("culprit")} had murdered ${N("victim")}` : k === "parentage" ? `that ${N("victim")} was the son of ${N("culprit")}, not of the man who raised him` : k === "affair" ? `that ${N("culprit")} had been the lover of ${N("accomplice")}` : `that ${N("culprit")} had stolen from ${N("victim")}`;
      return `${N("revealer")} made it known ${what}.`;
    }
    case "confession": {
      const pen = e.participants.find((p) => p.role === "penitent")?.id;
      const own = pen === e.participants.find((p) => p.role === "culprit")?.id || pen === e.participants.find((p) => p.role === "accomplice")?.id;
      const k = String(e.data?.kind);
      if (own) {
        const sin = k === "murder" ? `the murder of ${N("victim")}` : k === "parentage" ? `that ${N("victim")} was not ${N("accomplice")}'s husband's child` : k === "affair" ? "an old adultery" : `the theft from ${N("victim")}`;
        return `On the deathbed, ${N("penitent")} confessed to ${sin}.`;
      }
      const what = k === "murder" ? `that ${N("culprit")} had murdered ${N("victim")}` : k === "parentage" ? `that ${N("victim")} was the child of ${N("culprit")}` : k === "affair" ? `that ${N("culprit")} had been the lover of ${N("accomplice")}` : `that ${N("culprit")} had stolen from ${N("victim")}`;
      return `On the deathbed, ${N("penitent")} revealed a secret kept for years: ${what}.`;
    }
    case "challenge":
      return e.data?.outcome === "set aside"
        ? `${N("claimant")} challenged ${N("challenged")}'s right to the ${e.data?.title} as a bastard, and won it.`
        : `${N("claimant")} denounced ${N("challenged")} as a bastard, but could not take ${e.data?.title ? "the " + e.data.title : "the inheritance"}.`;
    case "conspiracy":
      return e.data?.stage === "formed"
        ? `[In secret, ${N("leader")} began to gather men against ${N("target")}.]`
        : `${N("informer")} betrayed the conspiracy of ${N("leader")} against ${N("target")}.`;
    case "coup": {
      const n2 = Number(e.data?.conspirators ?? 1) - 1;
      const W = ["", "one", "two", "three", "four", "five"];
      const tg = e.participants.find((p) => p.role === "target")?.id;
      const male = tg === undefined || n.h.figures[tg].sex === "M";
      const band = n2 ? ` and ${W[n2] ?? n2} accomplice${n2 > 1 ? "s" : ""}` : "";
      const ld = e.participants.find((p) => p.role === "leader")?.id;
      const kin = ld !== undefined && tg !== undefined ? kinship(n.h, ld, tg) : null;
      const own = kin && kin !== "self" && !kin.includes(" ") ? `${n.h.figures[ld!].sex === "M" ? "his" : "her"} own ${kin}, ` : "";
      return e.data?.outcome === "killed"
        ? `${N("leader")}${band} fell upon ${own}${N("target")}${own ? "," : ""} ${e.data?.occasion}${own ? "," : ""} and killed ${male ? "him" : "her"}.`
        : `${N("leader")}${band} fell upon ${own}${N("target")}${own ? "," : ""} ${e.data?.occasion}, but ${male ? "he" : "she"} escaped.`;
    }
    case "love": {
      const why = e.data?.forbidden === "feud" ? ", though their houses were at feud" : e.data?.forbidden === "rank" ? ", though their families stood far apart in rank" : "";
      return `${N("lover")} and ${N("beloved")} fell in love${why}.`;
    }
    case "elopement":
      return `${N("groom")} and ${N("bride")} ran away together and married against the will of their families.`;
    case "heartbreak":
      return e.data?.why === "died"
        ? `${N("heartbroken")} was left heartbroken by the death of ${N("beloved")}.`
        : `${N("beloved")} married another, and ${N("heartbroken")} was left heartbroken.`;
    case "regency":
      return `${N("regent")} took the government of the ${e.data?.title} as regent for her young son ${N("ward")}.`;
    case "vows":
      return `${N("subject")} took vows and became ${e.data?.office}.`;
    case "alliance":
      return `${N("groom")} married ${N("bride")}, sealing an alliance between the ${e.data?.realms}.`;
    case "rebellion": {
      const n = e.participants.filter((p) => p.role === "rebel").length;
      return `${N("leader")}${n ? ` and ${n} other lord${n > 1 ? "s" : ""}` : ""} rose in rebellion against ${N("king")}.`;
    }
    case "deposition":
      return e.data?.conquest
        ? `${N("new_king")} took the capital and with it the crown of ${String(e.data?.realm).replace("Kingdom of ", "")} from ${N("deposed")}.`
        : `${N("deposed")} was overthrown by ${N("new_king")}, who took the crown${e.data?.fate === "killed" ? " and had him killed" : e.data?.fate === "exiled" ? " and drove him into exile" : ""}.`;
    case "independence":
      return `${N("new_king")} proclaimed himself king, and the ${e.data?.realm} broke away from the ${e.data?.from}.`;
    case "submission":
      return `The rebellion was crushed.`;
    case "legend":
      return `People began to tell a tale: "${h.legends[Number(e.data?.legendId)].versions[0].text}"`;
    case "rise":
      return `${N("founder")}, a ${e.data?.kind} of ${place}, rose to prominence.`;
    case "extinction":
      return `With the death of ${N("last")}, the House of ${h.houses[e.participants[0].id].name} came to an end.`;
    case "death": {
      const d = e.participants[0].id;
      const c = String(e.data?.cause);
      if (["slain", "battle", "executed"].includes(c) || (c === "murdered" && !e.data?.apparent)) return null; // told by the killing event
      if (c === "grief") return `${n.name(d)} died of grief at ${place}.`;
      if (c === "murdered") return null;
      return `${n.name(d)} died at ${place}${c === "old_age" ? " in old age" : c === "plague" ? " of the plague" : ""}.`;
    }
    default:
      return null;
  }
}

const VILLAGE_END: Record<string, string> = {
  plague: "was emptied by the plague",
  famine: "was abandoned after a famine",
  war: "was never rebuilt after the war",
  drift: "slowly emptied as its people went back to better land",
  "poor soil": "was given up: its thin soil could not feed it",
};

/** Sentences for the life and death of villages. */
export function villageSentence(n: Narrator, e: WorldEvent): string {
  const v = n.h.villages[Number(e.data?.villageId)];
  const name = n.village(v.id);
  const town = n.place(v.parentId);
  const who = (role: string) => e.participants.find((p) => p.role === role && p.kind === "figure")?.id ?? null;
  const founder = who("founder");
  switch (e.data?.action) {
    case "founded":
      return founder !== null
        ? `${n.name(founder)} led ${e.data?.settlers ?? "a few"} settlers out of ${town} to clear new ground, and founded ${name}${v.namedFor === founder ? `, which still bears ${n.h.figures[founder].sex === "M" ? "his" : "her"} name` : ""}.`
        : `Settlers from ${town}, short of land, founded the village of ${name}.`;
    case "burned":
      return `The village of ${name} was burned in the fighting.`;
    case "resettled":
      return founder !== null ? `${n.name(founder)} brought settlers back to the deserted village of ${name}.` : `Settlers from ${town} came back to the deserted village of ${name}.`;
    case "abandoned": {
      const lord = who("lord");
      if (e.data?.cause === "enclosure" && lord !== null) return `${n.name(lord)} turned the people of ${name} off the land to graze sheep, and the village was deserted.`;
      return `The village of ${name} ${VILLAGE_END[String(e.data?.cause)] ?? "was deserted"}.`;
    }
    default:
      return "";
  }
}

/** A one-line hook for a story, from its shape and facts. */
function hook(n: Narrator, s: Story): string {
  const evs = s.eventIds.map((id) => n.h.events[id]);
  const deaths = evs.filter((e) => (e.type === "vengeance" && e.data?.outcome !== "failed") || (e.type === "duel" && e.data?.fatal) || e.type === "murder" || (e.type === "coup" && e.data?.outcome === "killed")).length;
  const years = n.year(s.toTick) - n.year(s.fromTick);
  const over = evs.find((e) => e.type === "rivalry")?.data?.over;
  switch (s.archetype) {
    case "blood_feud":
      return `A quarrel${over ? ` over ${over}` : ""} that cost ${deaths || "many"} li${deaths === 1 ? "fe" : "ves"} in ${years} years.`;
    case "tragic_misunderstanding":
      return "A secret murder, a wrong accusation, and an innocent man's death.";
    case "hidden_crime":
      return "A death that was no accident, and a killer never named.";
    case "usurpation":
      return evs.some((e) => e.type === "regency") ? "A dead lord, a child heir, and a kinsman who would not wait." : "A seized inheritance, and what it cost.";
    case "war":
      return `${evs.filter((e) => e.type === "battle").length} battles, and the fate of a border.`;
    case "rise_and_fall":
      return evs.some((e) => e.type === "extinction") ? "From nothing to lords, and back to dust." : "How a family of nobodies came to rule.";
    case "hidden_parentage":
      return "An heir who was not his father's son.";
    case "betrayal":
      return "A friend, a wife, and a betrayal.";
    case "forbidden_love":
      return "Two lovers their families would not allow.";
    case "lost_love":
      return "A love lost, and found again in secret.";
    case "rebellion":
      return "Lords against their king.";
    case "scheming_mother":
      return "A mother who would stop at nothing for her son.";
    case "queen":
      return "A woman who held power in a world of men.";
    case "fortune":
      return "How money bought land and a name.";
    case "ruin":
      return "How debt brought down a house.";
    case "conspiracy":
      return "Men who met in secret, and what came of it.";
    case "confession":
      return "A secret kept for years, and spoken at the end.";
    default:
      return "";
  }
}

/** Who fell by violence in an event (for "he left a widow…"). */
function victimOf(e: WorldEvent): Id | null {
  const r = (role: string) => e.participants.find((p) => p.role === role && p.kind === "figure")?.id ?? null;
  if (e.type === "vengeance" && e.data?.outcome === "killed") return r("target");
  if (e.type === "vengeance" && e.data?.outcome === "attacker_died") return r("avenger");
  if (e.type === "duel" && e.data?.fatal) return r("loser");
  if (e.type === "murder" && !e.data?.secret) return r("victim");
  if (e.type === "coup" && e.data?.outcome === "killed") return r("target");
  if (e.type === "execution") return r("condemned");
  return null;
}

/** The actor whose character explains an act. */
function actorOf(e: WorldEvent): [Id | null, "quarrel" | "vengeance" | "murder" | "duel" | "plot"] | null {
  const r = (role: string) => e.participants.find((p) => p.role === role && p.kind === "figure")?.id ?? null;
  if (e.type === "rivalry") return [r("instigator"), "quarrel"];
  if (e.type === "vengeance") return [r("avenger"), "vengeance"];
  if (e.type === "murder" && !e.data?.secret) return [r("murderer"), "murder"];
  if (e.type === "duel") return [r("winner"), "duel"];
  if (e.type === "coup" || (e.type === "conspiracy" && e.data?.stage === "formed")) return [r("leader"), "plot"];
  return null;
}

export function tellStory(n: Narrator, s: Story): string {
  const links = n.links;
  n.links = true; // markup is needed to polish references; stripped again below for plain text
  const h = n.h;
  const lines: string[] = [`### ${s.title}`, `*${s.archetype.replace(/_/g, " ")} · score ${Math.round(s.score)}*`, ""];
  const evs = s.eventIds.map((id) => h.events[id]);
  // Compress repeated failed attempts by the same avenger on the same target.
  const failedBefore = new Map<Id, number>();
  const skip = new Set<Id>();
  const pending = new Map<string, Id[]>();
  for (const e of evs) {
    if (e.type !== "vengeance") continue;
    const key = `${e.participants.find((p) => p.role === "avenger")?.id}:${e.participants.find((p) => p.role === "target")?.id}`;
    if (e.data?.outcome === "failed") pending.set(key, [...(pending.get(key) ?? []), e.id]);
    else {
      const fails = pending.get(key) ?? [];
      for (const f of fails) skip.add(f);
      if (fails.length) failedBefore.set(e.id, fails.length);
      pending.delete(key);
    }
  }
  for (const fails of pending.values())
    if (fails.length > 1) {
      for (const f of fails.slice(0, -1)) skip.add(f);
      failedBefore.set(fails[fails.length - 1], fails.length - 1);
    }
  const WORDS = ["", "one", "two", "three", "four", "five", "six"];
  const sentences: string[] = [];
  // Prologue: when the story ends in a death, start from it.
  const lastDeath = [...evs].reverse().map(victimOf).find((x) => x !== null) ?? null;
  const lastDeathEv = lastDeath !== null ? [...evs].reverse().find((e) => victimOf(e) === lastDeath)! : null;
  if (lastDeath !== null && lastDeathEv && evs.length > 3 && n.year(lastDeathEv.tick) - n.year(evs[0].tick) >= 3)
    sentences.push(`To understand how ${n.name(lastDeath)} came to die at ${n.place(lastDeathEv.place)} in ${n.year(lastDeathEv.tick)}, one must go back to ${n.year(evs[0].tick)}.`);
  const seenTitles = new Set<string>();
  const sworn = new Set<string>();
  const characterized = new Set<Id>();
  let oaths = 0;
  const mourned = new Set<Id>();
  let prev: number | null = null;
  evs.forEach((e, idx) => {
    if (skip.has(e.id)) return;
    if (s.archetype === "rise_and_fall" && e.type === "title") {
      const key = String(e.data?.title);
      if (seenTitles.has(key)) return;
      seenTitles.add(key);
    }
    let sentence = eventSentence(n, e);
    if (!sentence) return;
    if (e.type === "title") {
      const holder = e.participants.find((p) => p.role === "holder")?.id;
      const same = s.eventIds.filter((x) => {
        const o = h.events[x];
        return o.type === "title" && o.tick === e.tick && o.participants.find((p) => p.role === "holder")?.id === holder;
      });
      if (same.length > 1) {
        if (same[0] !== e.id) return;
        const names = same.map((x) => String(h.events[x].data?.title).replace(/^(Lordship|Kingdom) of /, ""));
        sentence = `${n.name(holder!)} inherited ${same.length} titles: ${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}.`;
      }
    }
    // Character explains the act: "Hugh, ambitious and hot-headed, fell out with…"
    const actor = actorOf(e);
    if (actor && actor[0] !== null && !characterized.has(actor[0])) {
      const m = motive(n, actor[0], actor[1]);
      if (m) characterized.add(actor[0]);
      const token = n.name(actor[0]);
      if (m && sentence.startsWith(token)) sentence = `${token}, ${m.slice(0, -2).toLowerCase()},${sentence.slice(token.length)}`;
      else if (m && e.type === "vengeance") sentence = m + sentence;
    }
    const prior = failedBefore.get(e.id);
    if (prior) {
      const k = WORDS[prior] ?? String(prior);
      sentence = e.data?.outcome === "failed" ? sentence.replace(", and failed.", `, and failed again (after ${k} earlier attempt${prior > 1 ? "s" : ""}).`) : `After ${k} failed attempt${prior > 1 ? "s" : ""}, ${sentence.charAt(0).toLowerCase() + sentence.slice(1)}`;
    }
    // An oath before an avenger's first attempt.
    if (e.type === "vengeance") {
      const av = e.participants.find((p) => p.role === "avenger")!.id;
      const tg = e.participants.find((p) => p.role === "target")!.id;
      const key = `${av}:${tg}`;
      if (!sworn.has(key)) {
        sworn.add(key);
        const avenged = e.participants.find((p) => p.role === "avenged")?.id ?? null;
        const o = oaths < 2 ? oath(n, av, tg, avenged) : null;
        if (o) {
          sentences.push(o);
          oaths++;
        }
      }
    }
    const generic = /^(It|At|On|Peace|The|With|Among|After|People|Unable|Nursing|True|Fearless|Ambitious|Hungry|Cold|Greedy|Bold)\b/.test(sentence);
    const conn = connector(n, prev, e.tick, e.id);
    if (sentence.startsWith("[")) sentences.push("[" + conn + (sentence.startsWith("[{{") ? sentence.slice(1) : sentence.charAt(1).toLowerCase() + sentence.slice(2)));
    else sentences.push(conn + (generic && !/^(Unable|Nursing|True|Fearless|Ambitious|Hungry|Cold|Greedy|Bold)/.test(sentence) ? sentence.charAt(0).toLowerCase() + sentence.slice(1) : sentence.replace(/^(Unable|Nursing|True|Fearless|Ambitious|Hungry|Cold|Greedy|Bold)/, (w) => w.toLowerCase())));
    prev = e.tick;
    const said = spoken(n, e);
    if (said) sentences.push(said);
    const v = victimOf(e);
    if (v !== null && !mourned.has(v)) {
      mourned.add(v);
      const lb = leftBehind(n, v, e.tick);
      if (lb) sentences.push(lb);
    }
    const hint = foreshadow(n, e, evs.slice(idx + 1));
    if (hint) sentences.push(hint);
  });
  // Epilogue: graves, tales, the toll.
  const epi: string[] = [];
  const inStory = new Set(evs.flatMap((e) => e.participants.filter((p) => p.kind === "figure").map((p) => p.id)));
  const people = [...new Set(s.protagonists)].filter((p) => inStory.has(p));
  for (const p of people.slice(0, 6)) {
    const f = h.figures[p];
    if (f.burialSiteId !== null && epi.length < 2) epi.push(`${n.name(p)} lies ${h.sites[f.burialSiteId].kind === "battlefield" ? "on" : "in"} the ${h.sites[f.burialSiteId].name}.`);
  }
  const tale = h.legends.find((l) => l.subjectKind === "figure" && people.includes(l.subjectId));
  if (tale) epi.push(`The people of ${n.place(tale.place)} still tell of it: “${tale.versions[tale.versions.length - 1].text}”`);
  // Attribution: the annals of a house of God in the story's country, and their bias.
  const places = new Set(evs.map((e) => e.place).filter((x): x is number => x !== null));
  const abbey = h.sites.find((x) => (x.kind === "abbey" || x.kind === "convent") && places.has(x.settlementId) && x.foundedTick <= s.toTick);
  let source = "";
  if (abbey) {
    const patron = abbey.founderId !== null ? h.figures[abbey.founderId].houseId : null;
    const involved = patron !== null && people.some((p) => h.figures[p].houseId === patron);
    source = `*From the annals of the ${abbey.name}.${involved ? ` The monks owed their house to the ${h.houses[patron!].name}, and their pages are kind to that family.` : ""}*`;
  }
  const hk = hook(n, s);
  if (hk) lines.push(`*${hk}*`, "");
  lines.push(sentences.join(" "));
  if (epi.length) lines.push("", epi.join(" "));
  if (source) lines.push("", source);
  let text = polish(h, lines.join("\n"));
  n.links = links;
  if (!links) text = plain(text);
  return text;
}


/** Interest of an artifact for a reader: many hands, violence, secrets, a resting place to dig. */
export function artifactScore(h: History, a: Artifact): number {
  let s = a.owners.length * 3 + new Set(a.owners.filter((o) => o.figureId !== null).map((o) => h.figures[o.figureId!].houseId)).size * 4;
  for (const o of a.owners) if (["looted", "stolen", "sold", "seized"].includes(o.how)) s += 8;
  if (a.fate.kind === "hoard") s += 25;
  if (a.fate.kind === "lost" || a.fate.kind === "buried") s += 12;
  if (h.legends.some((l) => l.kind === "cursed" && l.subjectId === a.id)) s += 25;
  if (a.kind === "crown" || a.kind === "seal") s = Math.trunc(s / 4); // regalia always change hands; heirlooms are the finds
  return s;
}

const HOW: Record<string, string> = {
  made: "made for", inherited: "inherited by", regalia: "passed with the crown to", dowry: "brought as dowry by", gift: "given to",
  looted: "looted by", stolen: "stolen by", sold: "sold to", donated: "given to", seized: "seized by",
};

/** An artifact's life: its making, every owner, its fate. */
export function tellArtifact(n: Narrator, id: Id): string {
  const h = n.h;
  const a = h.artifacts[id];
  const out = [`### ${a.name.charAt(0).toUpperCase() + a.name.slice(1)}`, `*${a.kind}, ${a.material} · worth ${a.value} marks*`, "", a.description, ""];
  for (const o of a.owners) {
    const who = o.figureId !== null ? n.name(o.figureId) : o.siteId !== null ? `the ${h.sites[o.siteId].name}` : "unknown hands";
    out.push(`- ${n.year(o.tick)}: ${HOW[o.how] ?? o.how} ${who}`);
  }
  const fate = a.fate;
  const where =
    fate.kind === "held" ? `Held by ${n.name(fate.figureId)} at the end of the record.`
    : fate.kind === "buried" ? `Buried with ${n.name(fate.withFigure)} in the ${h.sites[fate.siteId].name}.`
    : fate.kind === "treasury" ? `Kept in the treasury of the ${h.sites[fate.siteId].name}.`
    : fate.kind === "lost" ? `Lost: ${fate.how}${fate.siteId !== null ? ` (${h.sites[fate.siteId].name})` : ""}.`
    : fate.kind === "hoard" ? `[Hidden by ${n.name(fate.hiddenBy)} near ${n.place(fate.settlementId)} in a time of danger; the secret died with ${h.figures[fate.hiddenBy].sex === "M" ? "him" : "her"}.]`
    : "Its fate is unknown.";
  out.push("", `**Where it is now:** ${where}`);
  return out.join("\n");
}

/** A legend: its versions through time, and what the record shows. */
export function tellLegend(n: Narrator, legendId: Id): string {
  const h = n.h;
  const l = h.legends[legendId];
  const MARK: Record<string, string> = { true: "true", exaggerated: "exaggerated", distorted: "distorted", invented: "invented" };
  const out = [`### The legend of ${l.subjectKind === "figure" ? n.name(l.subjectId) : l.subjectKind === "artifact" ? n.artifactName(l.subjectId) : String(h.events[l.subjectId].data?.name ?? h.events[l.subjectId].type)} (${l.kind.replace("_", " ")}, ${n.place(l.place)})`, ""];
  for (const v of l.versions) out.push(`- *c. ${n.year(v.tick)}* — "${v.text}" — [${MARK[v.truth]}]`);
  out.push("", "**What the record shows:**");
  for (const id of l.originEventIds) {
    const e = h.events[id];
    if (!e) continue;
    const sentence = eventSentence(n, e);
    if (sentence) out.push(`- ${n.year(e.tick)}: ${sentence}`);
    else if (e.type === "death") {
      const f = h.figures[e.participants[0].id];
      out.push(`- ${n.year(e.tick)}: ${n.name(f.id)} died at ${n.place(e.place)} (${e.data?.cause}${e.data?.apparent ? `, officially "${e.data.apparent}"` : ""}${e.data?.killer !== undefined ? `, killed by ${n.name(Number(e.data.killer))}` : ""}).`);
    }
  }
  if (l.subjectKind === "figure" && l.kind === "hero") {
    const kills = h.events.filter(
      (e) =>
        (e.type === "duel" && e.data?.fatal && e.participants.some((p) => p.role === "winner" && p.id === l.subjectId)) ||
        (e.type === "vengeance" && e.data?.outcome === "killed" && e.participants.some((p) => p.role === "avenger" && p.id === l.subjectId)),
    ).length;
    const battles = h.events.filter((e) => e.type === "battle" && e.participants.some((p) => p.id === l.subjectId)).length;
    out.push(`- In truth: ${kills} man/men killed in duels or vengeance, ${battles} battle(s) fought.`);
  }
  if (l.scapegoatId !== null) out.push(`- The plague was a plague. ${n.name(l.scapegoatId)} was blamed for it.`);
  return out.join("\n");
}

export function protagonistsLine(n: Narrator, ids: Id[]): string {
  return ids.map((id) => n.name(id)).join(", ");
}
