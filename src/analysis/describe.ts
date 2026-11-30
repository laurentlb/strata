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
  }
}

/** All events a figure participates in, chronological. */
export function eventsOf(h: History, figureId: number): WorldEvent[] {
  return h.events.filter((e) => e.participants.some((p) => p.kind === "figure" && p.id === figureId));
}
