// Sites: family chapels and abbeys founded by the pious, castles built by
// lords, battlefields where the fallen lie. Burials make sites into places
// an archaeologist can excavate. Castles may be slighted after conquest.

import { Id, SiteKind, TICKS_PER_YEAR, Tick } from "../types";
import { World } from "../world";
import { onFoundation } from "./artifacts";
import { householdOf, spend } from "./economy";
import { holderOf } from "./titles";

function addSite(w: World, tick: Tick, kind: SiteKind, name: string, settlementId: Id, founderId: Id | null, houseId: Id | null, causes: Id[]): Id {
  const id = w.sites.length;
  w.sites.push({ id, kind, name, settlementId, foundedTick: tick, founderId, houseId, ruinedTick: null, burials: [] });
  w.addEvent({
    tick,
    type: "foundation",
    place: settlementId,
    participants: founderId !== null ? [{ kind: "figure", id: founderId, role: "founder" }] : [],
    causes,
    data: { siteId: id, kind, name },
  });
  onFoundation(w, tick, id, founderId, w.events.length - 1);
  return id;
}

/** The pious unmarried or widowed take vows; a woman founds or joins a convent and may rule it as abbess. */
function vows(w: World, tick: Tick): void {
  const rng = w.rng("vows");
  for (const id of w.active) {
    const f = w.figures[id];
    if (!w.isActive(id) || f.office !== null || w.state[id].spouseId !== null) continue;
    if (f.traits.piety < 50 || w.ageYears(f, tick) < 18) continue;
    if ((w.titlesOf.get(id) ?? []).length || w.currentHead(f.houseId) === id) continue;
    if (!rng.chance(Math.trunc((w.content.women.vowsPpmPerYear * f.traits.piety) / 100))) continue;
    const sid = w.state[id].settlementId;
    const kind = f.sex === "F" ? "convent" : "abbey";
    let house = w.sites.find((s) => s.kind === kind && s.settlementId === sid && s.ruinedTick === null);
    let founded = false;
    if (!house && !spend(w, householdOf(w, id), w.content.economy.costs[kind] ?? 80)) continue; // cannot afford to found one
    if (!house) {
      const saint = rng.pick(w.content.names.saints);
      const sidx = addSite(w, tick, kind, `${kind === "convent" ? "Convent" : "Abbey"} of St. ${saint}, ${w.settlements[sid].name}`, sid, id, null, []);
      house = w.sites[sidx];
      founded = true;
    }
    // The founder, or the first of rank to join, leads it.
    const led = w.figures.some((x) => x.office !== null && x.office.endsWith(house!.name) && w.isActive(x.id));
    f.office = founded || !led ? `${f.sex === "F" ? "Abbess" : "Abbot"} of the ${house.name}` : `${f.sex === "F" ? "Sister" : "Brother"} of the ${house.name}`;
    w.state[id].celibate = true;
    w.addEvent({
      tick,
      type: "vows",
      place: sid,
      participants: [{ kind: "figure", id, role: "subject" }],
      causes: [],
      data: { office: f.office, siteId: house.id },
    });
    w.markDrama(tick, id);
  }
}

export function yearlySites(w: World, tick: Tick): void {
  if (tick % TICKS_PER_YEAR !== 0) return;
  vows(w, tick);
  const sc = w.content.social;
  const rng = w.rng("sites");
  // Chapels: pious house heads; abbeys: very pious lords.
  for (const h of w.houses) {
    const head = w.currentHead(h.id);
    if (head === null) continue;
    const f = w.figures[head];
    if (f.traits.piety < 30) continue;
    const sid = w.state[head].settlementId;
    const lord = (w.titlesOf.get(head) ?? []).length > 0;
    const hasChapel = w.sites.some((s) => s.kind === "chapel" && s.houseId === h.id && s.ruinedTick === null);
    if (!hasChapel && rng.chance(Math.trunc((sc.chapelPpmPerYear * f.traits.piety) / 50)) && spend(w, h.id, w.content.economy.costs.chapel)) {
      const local = w.localSaints.filter((x) => x.place === sid || w.nearby[sid].includes(x.place));
      const saint = local.length && rng.int(100) < w.content.legends.localSaintDedicationPct ? rng.pick(local).name : rng.pick(w.content.names.saints);
      addSite(w, tick, "chapel", `Chapel of St. ${saint}, ${w.settlements[sid].name}`, sid, head, h.id, []);
      w.markDrama(tick, head);
    }
    if (lord && f.traits.piety >= 60 && rng.chance(sc.abbeyPpmPerYear) && spend(w, h.id, w.content.economy.costs.abbey)) {
      const saint = rng.pick(w.content.names.saints);
      addSite(w, tick, "abbey", `Abbey of St. ${saint}`, sid, head, null, []);
      w.markDrama(tick, head);
    }
  }
  // Castles: lords build at their seat if none stands.
  for (const t of w.titles) {
    if (t.kind !== "lordship") continue;
    const lord = holderOf(w, t.id);
    if (lord === null) continue;
    const standing = w.sites.some((s) => s.kind === "castle" && s.settlementId === t.seat && s.ruinedTick === null);
    if (standing) continue;
    const tr = w.figures[lord].traits;
    if (!rng.chance(Math.trunc((sc.castlePpmPerYear * (100 + tr.ambition + tr.boldness)) / 200))) continue;
    if (!spend(w, householdOf(w, lord), w.content.economy.costs.castle)) continue;
    const rebuilt = w.sites.some((s) => s.kind === "castle" && s.settlementId === t.seat);
    addSite(w, tick, "castle", `${rebuilt ? "New " : ""}Castle of ${w.settlements[t.seat].name}`, t.seat, lord, w.figures[lord].houseId, []);
    w.markDrama(tick, lord);
  }
}

/** A battle leaves a battlefield (one per place; later battles reuse it). */
export function battlefieldFor(w: World, tick: Tick, settlementId: Id, battleEventId: Id): Id {
  const existing = w.sites.find((s) => s.kind === "battlefield" && s.settlementId === settlementId);
  if (existing) return existing.id;
  return addSite(w, tick, "battlefield", `Battlefield of ${w.settlements[settlementId].name}`, settlementId, null, null, [battleEventId]);
}

/** After a conquest, the castle of the lordship may be slighted. */
export function slightCastle(w: World, tick: Tick, settlementId: Id, causeEventId: Id): void {
  const castle = w.sites.find((s) => s.kind === "castle" && s.settlementId === settlementId && s.ruinedTick === null);
  if (!castle || w.rng("sites").int(100) >= w.content.social.slightCastleOnConquestPct) return;
  castle.ruinedTick = tick;
  w.addEvent({
    tick,
    type: "ruin",
    place: settlementId,
    participants: [],
    causes: [causeEventId],
    data: { siteId: castle.id, name: castle.name, how: "slighted by the conquerors" },
  });
}

/** Where the dead are laid to rest. */
export function bury(w: World, tick: Tick, id: Id, battleSiteId: Id | null): void {
  const f = w.figures[id];
  let site: Id | null = battleSiteId;
  if (site === null && f.office !== null) {
    const own = w.sites.find((s) => f.office!.endsWith(s.name));
    if (own) site = own.id;
  }
  if (site === null) {
    const sid = w.state[id].settlementId;
    const houseIds = new Set<Id>([f.houseId]);
    const ph = w.houses[f.houseId].parentHouseId;
    if (ph !== null) houseIds.add(ph);
    // Married women are buried with their husband's family.
    for (const sp of f.spouseIds) houseIds.add(w.figures[sp].houseId);
    const chapel = w.sites.find((s) => s.kind === "chapel" && s.houseId !== null && houseIds.has(s.houseId) && s.settlementId === sid && s.ruinedTick === null);
    const abbey = w.sites.find((s) => s.kind === "abbey" && s.settlementId === sid && s.ruinedTick === null);
    const isGreat = (w.titlesOf.get(id) ?? []).length > 0 || w.currentHead(f.houseId) === id;
    site = chapel?.id ?? (isGreat && abbey ? abbey.id : null);
  }
  if (site === null) return;
  w.sites[site].burials.push({ figureId: id, tick });
  f.burialSiteId = site;
}
