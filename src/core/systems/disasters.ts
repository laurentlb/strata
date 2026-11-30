// Background population (logistic growth toward capacity), famines driven by
// overcrowding, plagues spreading along routes.

import { TICKS_PER_YEAR, Participant, Tick } from "../types";
import { World } from "../world";
import { legendOnPlague } from "./legends";

export function recordPopulation(w: World, tick: Tick): void {
  if (tick % (10 * TICKS_PER_YEAR) !== 0) return;
  w.settlements.forEach((s, i) => s.populationByDecade.push(w.bgPop[i]));
}

export function disasters(w: World, tick: Tick): void {
  const d = w.content.demography;
  const rng = w.rng("disaster");
  for (let s = 0; s < w.famines.length; s++) {
    const f = w.famines[s];
    if (f && f.untilTick <= tick) w.famines[s] = null;
  }
  if (w.plague && w.plague.untilTick <= tick) w.plague = null;
  if (tick % TICKS_PER_YEAR !== 0) return;

  // Background growth.
  const g = d.background.growthPpmPerYear;
  for (const s of w.settlements) {
    const pop = w.bgPop[s.id];
    const growth = Math.trunc((Math.trunc((pop * g) / 1_000_000) * (s.capacity - pop)) / Math.max(1, s.capacity));
    w.bgPop[s.id] = Math.max(20, pop + growth);
  }

  // Famines: likelier when the land is overcrowded.
  for (const s of w.settlements) {
    if (w.famines[s.id] !== null) continue;
    const pop = w.bgPop[s.id];
    const ratioPct = Math.trunc((pop * 100) / Math.max(1, s.capacity));
    const ppm = Math.trunc((d.famine.ppmPerYearAtCapacity * ratioPct * ratioPct) / 10000);
    if (!rng.chance(ppm)) continue;
    const ev = w.addEvent({
      tick,
      type: "famine",
      place: s.id,
      participants: [{ kind: "settlement", id: s.id, role: "stricken" }],
      causes: [],
      data: { population: pop, crowdingPct: ratioPct },
    });
    w.famines[s.id] = { eventId: ev.id, untilTick: tick + d.famine.durationMonths };
    w.bgPop[s.id] = Math.trunc((pop * (100 - d.famine.backgroundLossPct)) / 100);
  }

  // Plague: starts somewhere, spreads along routes.
  if (w.plague === null && rng.chance(d.plague.ppmPerYear)) {
    const n = w.settlements.length;
    const hit = new Array(n).fill(false);
    const origin = rng.int(n);
    hit[origin] = true;
    const queue = [origin];
    while (queue.length > 0) {
      const u = queue.shift()!;
      for (const nb of w.neighbors[u]) {
        if (!hit[nb.to] && rng.int(100) < d.plague.spreadPct) {
          hit[nb.to] = true;
          queue.push(nb.to);
        }
      }
    }
    const participants: Participant[] = [];
    hit.forEach((h, i) => {
      if (!h) return;
      participants.push({ kind: "settlement", id: i, role: "stricken" });
      w.bgPop[i] = Math.trunc((w.bgPop[i] * (100 - d.plague.backgroundLossPct)) / 100);
    });
    const ev = w.addEvent({ tick, type: "plague", place: origin, participants, causes: [] });
    w.plague = { eventId: ev.id, untilTick: tick + d.plague.durationMonths, settlements: hit };
    legendOnPlague(w, tick, ev.id, origin);
  }
}
