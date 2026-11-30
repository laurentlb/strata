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
  }
}

/** All events a figure participates in, chronological. */
export function eventsOf(h: History, figureId: number): WorldEvent[] {
  return h.events.filter((e) => e.participants.some((p) => p.kind === "figure" && p.id === figureId));
}
