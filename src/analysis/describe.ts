// Plain, developer-facing descriptions of entities and events (for the
// inspect tool). Not the narration layer: no style, just facts.

import { Figure, History, TICKS_PER_YEAR, WorldEvent } from "../core/types";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export function date(h: History, tick: number): string {
  const y = h.meta.config.startYear + Math.floor(tick / TICKS_PER_YEAR);
  const m = ((tick % TICKS_PER_YEAR) + TICKS_PER_YEAR) % TICKS_PER_YEAR;
  return `${MONTHS[m]} ${y}`;
}

export function year(h: History, tick: number): number {
  return h.meta.config.startYear + Math.floor(tick / TICKS_PER_YEAR);
}

export function figureName(h: History, f: Figure): string {
  return `${f.givenName} ${h.houses[f.houseId].name} #${f.id}`;
}

export function figureSummary(h: History, f: Figure): string {
  if (f.fadeTick !== null) {
    const b = f.origin === "born" ? `b. ${year(h, f.birthTick)}` : `b. ~${year(h, f.birthTick)} (${f.origin})`;
    return `${figureName(h, f)} (${f.sex}, ${b}, left the record ${year(h, f.fadeTick)}: ${f.fadeReason})`;
  }
  const born = f.origin === "born" ? `b. ${year(h, f.birthTick)}` : `b. ~${year(h, f.birthTick)} (${f.origin})`;
  const died =
    f.deathTick === null
      ? "alive"
      : `d. ${year(h, f.deathTick)} aged ${Math.floor((f.deathTick - f.birthTick) / TICKS_PER_YEAR)}, ${f.deathCause}`;
  return `${figureName(h, f)} (${f.sex}, ${born}, ${died})`;
}

export function describeEvent(h: History, e: WorldEvent): string {
  const fig = (role: string) => {
    const p = e.participants.find((x) => x.role === role);
    return p ? figureName(h, h.figures[p.id]) : "?";
  };
  const place = e.place !== null ? h.settlements[e.place].name : "?";
  const house = (role: string) => {
    const p = e.participants.find((x) => x.role === role && x.kind === "house");
    return p ? `House ${h.houses[p.id].name}` : "?";
  };
  switch (e.type) {
    case "birth":
      return `${fig("child")} born in ${place} to ${fig("mother")} and ${fig("father")}`;
    case "death":
      return `${fig("deceased")} died in ${place} (${e.data?.cause}, aged ${e.data?.age})`;
    case "marriage":
      return `${fig("husband")} married ${fig("wife")} in ${place}`;
    case "famine":
      return `Famine struck ${place}`;
    case "plague": {
      const names = e.participants.map((p) => h.settlements[p.id].name);
      return `Plague broke out in ${place}, reaching ${names.length} settlements (${names.join(", ")})`;
    }
    case "fade":
      return `${fig("subject")} leaves the record (${e.data?.reason})`;
    case "rise":
      return `${house("house")} rises in ${place}: ${fig("founder")} (${e.data?.kind})`;
    case "cadet":
      return `${fig("founder")} founds ${house("house")}, a cadet branch of ${house("parent")}`;
    case "succession":
      return `${fig("heir")} (${e.data?.relation}, aged ${e.data?.age}) succeeds ${fig("predecessor")} as head of ${house("house")}`;
    case "extinction":
      return `${house("house")} dies out with ${fig("last")}`;
    case "migration": {
      const from = e.participants.find((p) => p.role === "from");
      return `${fig("leader")} of ${house("house")} leaves ${from ? h.settlements[from.id].name : "?"} for ${place} with ${e.participants.filter((p) => p.role === "follower").length} kin`;
    }
    case "title":
      return `${fig("holder")} takes the ${e.data?.title} after ${fig("predecessor")} (${e.data?.how})`;
    case "usurpation":
      return `${fig("usurper")} seizes the ${e.data?.title} after the death of ${fig("predecessor")}${e.participants.some((p) => p.role === "rightful_heir") ? `, setting aside ${fig("rightful_heir")}` : ""}`;
    case "rivalry":
      return `${fig("instigator")} and ${fig("rival")} fall out over ${e.data?.over}`;
    case "duel":
      return `${fig("winner")} ${e.data?.fatal ? "kills" : "defeats"} ${fig("loser")} in a duel`;
    case "plot":
      return `${fig("plotter")}'s plot against ${fig("target")} (over ${e.data?.title}) is discovered`;
    case "murder":
      return e.data?.secret
        ? `${fig("murderer")} secretly murders ${fig("victim")} (passed off as ${e.data?.method}) — motive: ${e.data?.motive}`
        : `${fig("murderer")} murders ${fig("victim")} — motive: ${e.data?.motive}`;
    case "accusation":
      return `${fig("accuser")} accuses ${fig("accused")} of the death of ${fig("victim")}${e.data?.true ? "" : " [FALSE]"}`;
    case "vengeance":
      return `${fig("avenger")} seeks vengeance on ${fig("target")}${e.participants.some((p) => p.role === "avenged") ? ` for ${fig("avenged")}` : ""}: ${e.data?.outcome}`;
    case "feud":
      return `Blood feud between ${e.participants.map((p) => `House ${h.houses[p.id].name}`).join(" and ")}`;
    case "reconciliation":
      return `Feud ends: ${fig("groom")} weds ${fig("bride")}`;
    case "execution":
      return `${fig("condemned")} is executed by order of ${fig("judge")}`;
    case "war":
      return `${fig("aggressor")} (${e.data?.attacker}) declares war on ${e.data?.defender}, driven by ${e.data?.motive}`;
    case "battle": {
      const dead = h.events.filter((x) => x.type === "death" && x.causes.includes(e.id)).length;
      return `${e.data?.name}: ${e.participants.length} notable combatants, ${dead} fall — victory to ${e.data?.victor}`;
    }
    case "conquest":
      return `${e.data?.title} passes from ${e.data?.from} to ${e.data?.to}; ${e.participants.some((p) => p.role === "former_lord") ? fig("former_lord") : "its lord"} ${e.data?.fate}`;
    case "peace":
      return `Peace between ${e.data?.attacker} and ${e.data?.defender} after ${e.data?.battles} battles, ${e.data?.conquests} lordships taken`;
    case "friendship":
      return `${figureName(h, h.figures[e.participants[0].id])} and ${figureName(h, h.figures[e.participants[1].id])} become friends`;
    case "affair":
      return `[secret] ${fig("wife")}, wife of ${fig("husband")}, begins an affair with ${fig("lover")}${e.data?.withFriend ? " (her husband's friend)" : ""}`;
    case "betrayal":
      return `${fig("betrayed")} discovers that ${fig("lover")}${e.data?.friend ? ", his friend," : ""} is the lover of his wife ${fig("wife")}`;
    case "foundation":
      return `${e.participants.length ? fig("founder") + " founds" : "Founded:"} ${e.data?.name}`;
    case "ruin":
      return `${e.data?.name} is ruined (${e.data?.how})`;
    case "loan":
      return `${fig("debtor")} borrows ${e.data?.amount} marks from ${fig("creditor")}`;
    case "default":
      return `${fig("debtor")} defaults on his debt to ${fig("creditor")}`;
    case "sale":
      return `${fig("buyer")} acquires the ${e.data?.title} from ${fig("seller")} (${e.data?.how})`;
    case "ennoblement":
      return `${fig("head")}'s house is ennobled (${e.data?.how})`;
    case "artifact":
      return `${e.data?.name} (${e.data?.kind}): ${e.data?.action}${e.participants.length ? " — " + e.participants.map((p) => `${p.role} ${figureName(h, h.figures[p.id])}`).join(", ") : ""}`;
    case "love":
      return `${fig("lover")} and ${fig("beloved")} fall in love${e.data?.forbidden ? ` (forbidden: ${e.data.forbidden})` : ""}`;
    case "elopement":
      return `${fig("groom")} and ${fig("bride")} elope (against ${e.data?.against})`;
    case "heartbreak":
      return `${fig("heartbroken")} is heartbroken: ${fig("beloved")} ${e.data?.why}`;
    case "regency":
      return `${fig("regent")} governs the ${e.data?.title} as regent for her son ${fig("ward")}`;
    case "vows":
      return `${fig("subject")} takes vows: ${e.data?.office}`;
    case "alliance":
      return `Royal alliance between ${e.data?.realms}: ${fig("groom")} weds ${fig("bride")}`;
    case "rebellion":
      return `${fig("leader")} leads ${e.participants.filter((p) => p.role === "rebel").length + 1} lords in rebellion against ${fig("king")} (${e.data?.realm})`;
    case "deposition":
      return `${fig("deposed")} loses the crown of ${e.data?.realm} to ${fig("new_king")} (${e.data?.fate})`;
    case "independence":
      return `${fig("new_king")} proclaims the ${e.data?.realm}, breaking away from the ${e.data?.from}`;
    case "submission":
      return `The rebellion in the ${e.data?.realm} is crushed`;
    case "legend": {
      const l = h.legends[Number(e.data?.legendId)];
      return `A tale is first told in ${place}: "${l.versions[0].text}"`;
    }
    case "discovery":
      return e.data?.false
        ? `${fig("knower")} wrongly comes to believe ${fig("blamed")} guilty of a ${e.data?.kind} (from ${fig("teller")})`
        : `${fig("knower")} learns the ${e.data?.kind} secret of ${fig("culprit")} (${e.data?.how})`;
    case "village":
      return `Village of ${e.data?.name}: ${e.data?.action}${e.data?.cause ? ` (${e.data.cause})` : ""}`;
    case "blackmail":
      return `${fig("blackmailer")} blackmails ${fig("victim")} over a ${e.data?.kind}`;
    case "revelation":
      return `${fig("revealer")} reveals the ${e.data?.kind} of ${fig("culprit")} against ${fig("victim")}`;
    case "confession":
      return `${fig("penitent")} confesses on the deathbed: the ${e.data?.kind} of ${fig("culprit")} against ${fig("victim")}`;
    case "challenge":
      return `${fig("claimant")} challenges ${fig("challenged")} as a bastard (${e.data?.outcome})`;
    case "conspiracy":
      return e.data?.stage === "formed" ? `${fig("leader")} begins a conspiracy against ${fig("target")}` : `${fig("informer")} exposes ${fig("leader")}'s conspiracy against ${fig("target")}`;
    case "coup":
      return `${fig("leader")} strikes at ${fig("target")} ${e.data?.occasion} (${e.data?.outcome})`;
    default:
      return `${e.type}`;
  }
}

/** All events a figure participates in, chronological. */
export function eventsOf(h: History, figureId: number): WorldEvent[] {
  return h.events.filter((e) => e.participants.some((p) => p.kind === "figure" && p.id === figureId));
}
