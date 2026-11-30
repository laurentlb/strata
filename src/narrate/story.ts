// Tell a sifted story as prose: event sentences with time and causal connectors.

import { Artifact, History, Id, TICKS_PER_YEAR, WorldEvent } from "../core/types";
import type { Story } from "../analysis/sift";
import { Narrator } from "./biography";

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

function connector(prevTick: number | null, tick: number, n: Narrator): string {
  if (prevTick === null) return `In ${n.year(tick)}, `;
  const gap = Math.floor((tick - prevTick) / TICKS_PER_YEAR);
  if (gap === 0) return n.year(tick) === n.year(prevTick) ? "That same year, " : `In ${n.year(tick)}, `;
  if (gap === 1) return "The next year, ";
  if (gap < 10) return `${cap(["", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine"][gap])} years later, `;
  return `In ${n.year(tick)}, `;
}

export function tellStory(n: Narrator, s: Story): string {
  const lines: string[] = [`### ${s.title}`, `*${s.archetype.replace(/_/g, " ")} · score ${Math.round(s.score)}*`, ""];
  let prev: number | null = null;
  const sentences: string[] = [];
  const seenTitles = new Set<string>();
  // Compress repeated failed attempts by the same avenger on the same target.
  const failedBefore = new Map<Id, number>(); // event id → number of prior failures merged into it
  const skip = new Set<Id>();
  const pending = new Map<string, Id[]>();
  for (const id of s.eventIds) {
    const e = n.h.events[id];
    if (e.type !== "vengeance") continue;
    const av = e.participants.find((p) => p.role === "avenger")?.id;
    const tg = e.participants.find((p) => p.role === "target")?.id;
    const key = `${av}:${tg}`;
    if (e.data?.outcome === "failed") {
      pending.set(key, [...(pending.get(key) ?? []), id]);
    } else {
      const fails = pending.get(key) ?? [];
      for (const f of fails) skip.add(f);
      if (fails.length) failedBefore.set(id, fails.length);
      pending.delete(key);
    }
  }
  for (const fails of pending.values()) if (fails.length > 1) {
    // Only failures: keep the last, mention the count.
    for (const f of fails.slice(0, -1)) skip.add(f);
    failedBefore.set(fails[fails.length - 1], fails.length - 1);
  }
  const WORDS = ["", "one", "two", "three", "four", "five", "six"];
  for (const id of s.eventIds) {
    if (skip.has(id)) continue;
    const e = n.h.events[id];
    // In dynastic stories, only the first acquisition of each title is worth telling.
    if (s.archetype === "rise_and_fall" && e.type === "title") {
      const key = String(e.data?.title);
      if (seenTitles.has(key)) continue;
      seenTitles.add(key);
    }
    let sentence = eventSentence(n, e);
    if (!sentence) continue;
    // Several titles taken at once by the same person: one sentence.
    if (e.type === "title") {
      const holder = e.participants.find((p) => p.role === "holder")?.id;
      const same = s.eventIds.filter((x) => {
        const o = n.h.events[x];
        return o.type === "title" && o.tick === e.tick && o.participants.find((p) => p.role === "holder")?.id === holder;
      });
      if (same.length > 1) {
        if (same[0] !== id) continue;
        const names = same.map((x) => String(n.h.events[x].data?.title).replace(/^(Lordship|Kingdom) of /, ""));
        sentence = `${n.name(holder!)} inherited ${same.length} titles: ${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}.`;
      }
    }
    const prior = failedBefore.get(id);
    if (prior) {
      const k = WORDS[prior] ?? String(prior);
      sentence = e.data?.outcome === "failed"
        ? sentence.replace(", and failed.", `, and failed again (after ${k} earlier attempt${prior > 1 ? "s" : ""}).`)
        : `After ${k} failed attempt${prior > 1 ? "s" : ""}, ` + sentence;
    }
    // Lowercase only generic sentence openings; names keep their capital.
    const generic = /^(It|At|Peace|The|With|Among|After) /.test(sentence);
    sentences.push(connector(prev, e.tick, n) + (generic ? sentence.charAt(0).toLowerCase() + sentence.slice(1) : sentence));
    prev = e.tick;
  }
  // Keep proper nouns capitalized after the connector (names start uppercase in templates).
  lines.push(sentences.join(" "));
  return lines.join("\n");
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
