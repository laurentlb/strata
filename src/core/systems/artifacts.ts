// Artifacts with histories: crowns and seals pass with the realm; rings and
// brooches pass from mother to daughter (and so travel between houses);
// swords, reliquaries, books and tapestries are commissioned by the rich from
// named craftsmen. They are inherited, given, looted after battles, lost on
// battlefields, stolen, sold by ruined houses, given to abbeys, buried with
// their owners, or hidden in hoards whose secret died with their owner.
// Every artifact keeps its full chain of owners: ready-made loot with lore.

import { Artifact, ArtifactHow, ArtifactKind, Id, TICKS_PER_YEAR, Tick } from "../types";
import { World } from "../world";
import { addWealth, householdOf, spend, takeRuined, tierIndex } from "./economy";
import { addSecret } from "./intrigue";

const PREFIX = ["Grey", "Raven", "Thorn", "Ash", "Storm", "Dusk", "Wolf", "Iron", "Frost", "Ember", "Red", "Bright", "Briar", "Hollow", "Winter", "Sorrow", "Oak", "Night"];
const SUFFIX = ["fang", "brand", "bite", "song", "edge", "wake", "mourn", "tongue", "warden", "thorn", "light", "fall", "call", "reaver"];
const MATERIALS: Record<ArtifactKind, string[]> = {
  crown: ["gold set with garnets", "gold and pearls", "gilded silver"],
  seal: ["silver", "bronze", "gold"],
  sword: ["steel with a gilded hilt", "pattern-welded steel", "steel with a silver pommel"],
  ring: ["gold with a sapphire", "gold with a garnet", "silver with an amethyst", "plain gold"],
  brooch: ["enamelled gold", "silver and garnet", "gilded bronze"],
  chalice: ["silver gilt", "gold", "silver"],
  reliquary: ["gilded copper and enamel", "silver set with crystal", "carved ivory"],
  tapestry: ["wool and silk", "dyed wool"],
  book: ["vellum, illuminated in gold", "vellum with painted miniatures"],
  helm: ["steel with a gilded crest", "steel and brass"],
};
const MAKER_TRADE: Record<ArtifactKind, string> = {
  crown: "goldsmith", seal: "goldsmith", sword: "swordsmith", ring: "goldsmith", brooch: "goldsmith", chalice: "goldsmith",
  reliquary: "goldsmith", tapestry: "weaver", book: "scribe", helm: "armourer",
};
const VALUE: Record<ArtifactKind, number> = { crown: 400, seal: 60, sword: 60, ring: 40, brooch: 30, chalice: 80, reliquary: 120, tapestry: 90, book: 70, helm: 50 };
const PERSONAL = new Set<ArtifactKind>(["sword", "ring", "brooch", "helm"]);
const FEMININE = new Set<ArtifactKind>(["ring", "brooch"]);

function nameOf(w: World, id: Id): string {
  const f = w.figures[id];
  return `${f.givenName} ${w.houses[f.houseId].name}`;
}

export function giveTo(w: World, a: Artifact, figureId: Id | null, siteId: Id | null, tick: Tick, how: ArtifactHow, eventId: Id | null): void {
  const prev = a.fate.kind === "held" ? a.fate.figureId : null;
  if (prev !== null) w.possessions.set(prev, (w.possessions.get(prev) ?? []).filter((x) => x !== a.id));
  a.owners.push({ tick, figureId, siteId, how, eventId });
  if (figureId !== null) {
    a.fate = { kind: "held", figureId };
    w.possessions.set(figureId, [...(w.possessions.get(figureId) ?? []), a.id]);
  } else if (siteId !== null) a.fate = { kind: "treasury", siteId };
}

function artifactEvent(w: World, tick: Tick, a: Artifact, action: string, people: [Id, string][], place: Id | null, causes: Id[], extra?: Record<string, string | number>): Id {
  return w.addEvent({
    tick,
    type: "artifact",
    place,
    participants: people.filter(([id]) => id !== null).map(([id, role]) => ({ kind: "figure" as const, id, role })),
    causes: causes.filter((c) => c >= 0),
    data: { artifactId: a.id, name: a.name, kind: a.kind, action, ...extra },
  }).id;
}

/** A craftsman of the place (or nearby) makes it, and is paid. */
function findMaker(w: World, sid: Id, kind: ArtifactKind): { id: Id | null; name: string } {
  for (const s of w.nearby[sid]) {
    for (const h of w.houses) {
      if (h.occupation !== "craftsman") continue;
      const head = w.currentHead(h.id);
      if (head !== null && w.state[head].settlementId === s) return { id: head, name: nameOf(w, head) };
    }
  }
  return { id: null, name: `a ${MAKER_TRADE[kind]} of ${w.settlements[sid].name}` };
}

export function makeArtifact(w: World, tick: Tick, kind: ArtifactKind, owner: Id | null, site: Id | null, sid: Id, occasion: string, causes: Id[], name?: string): Artifact {
  const rng = w.rng("artifact-make");
  const maker = findMaker(w, sid, kind);
  const material = rng.pick(MATERIALS[kind]);
  let n = name;
  if (!n) {
    const ownerName = owner !== null ? w.figures[owner] : null;
    const house = ownerName ? w.houses[ownerName.houseId].name : w.settlements[sid].name;
    switch (kind) {
      case "sword":
        n = rng.pick(PREFIX) + rng.pick(SUFFIX);
        break;
      case "ring":
        n = `the Ring of ${ownerName ? ownerName.givenName + " " + house : house}`;
        break;
      case "brooch":
        n = `the ${house} Brooch`;
        break;
      case "helm":
        n = `the Helm of ${ownerName ? ownerName.givenName : house}`;
        break;
      case "book":
        n = rng.int(2) ? `the ${house} Psalter` : `the Book of Hours of ${ownerName ? ownerName.givenName + " " + house : house}`;
        break;
      case "tapestry":
        n = `the ${w.settlements[sid].name} Tapestry`;
        break;
      case "chalice":
        n = `the Chalice of St. ${rng.pick(w.content.names.saints)}`;
        break;
      case "reliquary":
        n = `the Reliquary of St. ${rng.pick(w.content.names.saints)}`;
        break;
      default:
        n = `the ${kind} of ${house}`;
    }
  }
  const a: Artifact = {
    id: w.artifacts.length,
    kind,
    name: n,
    material,
    description: `${kind === "tapestry" || kind === "book" ? "Made" : "Wrought"} of ${material} by ${maker.name}, ${occasion}.`,
    makerId: maker.id,
    makerName: maker.name,
    madeTick: tick,
    madeAt: sid,
    value: VALUE[kind] + rng.int(VALUE[kind]),
    owners: [],
    fate: { kind: "unknown" },
  };
  w.artifacts.push(a);
  if (maker.id !== null) addWealth(w, w.figures[maker.id].houseId, Math.trunc(a.value / 4));
  const ev = artifactEvent(w, tick, a, "made", [...(owner !== null ? ([[owner, "owner"]] as [Id, string][]) : []), ...(maker.id !== null ? ([[maker.id, "maker"]] as [Id, string][]) : [])], sid, causes, { occasion });
  giveTo(w, a, owner, site, tick, "made", ev);
  return a;
}

// ---- hooks ----

/** Each realm's crown and seal, made for its first king. */
export function setupRegalia(w: World, tick: Tick): void {
  for (const t of w.titles) {
    if (t.kind !== "realm" || t.holders.length === 0) continue;
    const king = t.holders[t.holders.length - 1].figureId;
    const place = w.settlements[t.seat].name;
    makeArtifact(w, tick, "crown", king, null, t.seat, `for the first king of ${place}`, [], `the Crown of ${place}`);
    makeArtifact(w, tick, "seal", king, null, t.seat, `the great seal of the ${t.name}`, [], `the Great Seal of ${place}`);
  }
}

/** Crown and seal follow the realm title. */
export function regaliaFollow(w: World, tick: Tick, titleId: Id, holder: Id, how: string): void {
  const t = w.titles[titleId];
  if (t.kind !== "realm") return;
  const place = w.settlements[t.seat].name;
  for (const a of w.artifacts) {
    if ((a.kind !== "crown" && a.kind !== "seal") || !a.name.endsWith(place)) continue;
    if (a.fate.kind === "held" && a.fate.figureId === holder) continue;
    if (a.fate.kind !== "held" && a.fate.kind !== "unknown") continue; // lost or buried crowns stay lost
    const seized = ["usurpation", "rebellion", "conquest", "independence"].includes(how);
    giveTo(w, a, holder, null, tick, seized ? "seized" : "regalia", null);
  }
  // A new realm gets its own regalia.
  if (how === "independence" && !w.artifacts.some((a) => a.kind === "crown" && a.name === `the Crown of ${place}`)) {
    makeArtifact(w, tick, "crown", holder, null, t.seat, `for the new king of ${place}`, [], `the Crown of ${place}`);
  }
}

/** Rich weddings bring a ring or brooch for the bride. */
export function onWedding(w: World, tick: Tick, a: Id, b: Id, marriageEventId: Id): void {
  const bride = w.figures[a].sex === "F" ? a : b;
  const groom = bride === a ? b : a;
  const hh = householdOf(w, groom);
  if (tierIndex(w, hh) < 4) return;
  const rng = w.rng("artifact-wedding");
  if (rng.int(100) >= w.content.artifacts.weddingGiftPct) return;
  if (!spend(w, hh, w.content.economy.costs.artifact)) return;
  makeArtifact(w, tick, rng.int(2) ? "ring" : "brooch", bride, null, w.state[groom].settlementId, `a wedding gift from ${nameOf(w, groom)}`, [marriageEventId]);
}

/** A victorious lord may have a sword made to honour the day. */
export function onBattleWon(w: World, tick: Tick, battleEventId: Id, winners: Id[]): void {
  const rng = w.rng("artifact-victory");
  const lords = winners.filter((id) => w.isActive(id) && (w.titlesOf.get(id) ?? []).length > 0);
  if (lords.length === 0 || rng.int(100) >= w.content.artifacts.victorySwordPct) return;
  const lord = lords[0];
  if (!spend(w, householdOf(w, lord), w.content.economy.costs.artifact)) return;
  const battle = w.events[battleEventId];
  makeArtifact(w, tick, "sword", lord, null, battle.place ?? w.state[lord].settlementId, `to honour the victory at the ${battle.data?.name}`, [battleEventId]);
}

/** A new abbey or convent receives a reliquary or chalice for its treasury. */
export function onFoundation(w: World, tick: Tick, siteId: Id, founder: Id | null, foundationEventId: Id): void {
  const s = w.sites[siteId];
  if (s.kind !== "abbey" && s.kind !== "convent") return;
  const rng = w.rng("artifact-foundation");
  makeArtifact(w, tick, rng.int(2) ? "reliquary" : "chalice", null, siteId, s.settlementId, founder !== null ? `given by ${nameOf(w, founder)} to the ${s.name}` : `for the ${s.name}`, [foundationEventId]);
}

/** When a holder dies: loot, loss on the battlefield, grave goods, gifts to the Church, or inheritance. */
export function onDeathArtifacts(w: World, tick: Tick, id: Id, deathEventId: Id): void {
  const held = (w.possessions.get(id) ?? []).slice();
  if (held.length === 0) return;
  const ac = w.content.artifacts;
  const rng = w.rng("artifact-death");
  const f = w.figures[id];
  const de = w.events[deathEventId];
  const battle = de.data?.cause === "battle" && de.causes.length ? w.events[de.causes[0]] : null;
  const sid = w.state[id].settlementId;
  for (const aid of held) {
    const a = w.artifacts[aid];
    if (a.kind === "crown" || a.kind === "seal") continue; // follows the title
    if (hidden.get(w)?.has(aid)) {
      // The hiding place died with its owner.
      hidden.get(w)!.delete(aid);
      a.fate = { kind: "hoard", settlementId: sid, hiddenBy: id };
      w.possessions.set(id, (w.possessions.get(id) ?? []).filter((x) => x !== aid));
      continue;
    }
    if (battle) {
      const myRole = battle.participants.find((p) => p.id === id)?.role;
      const enemies = battle.participants.filter((p) => p.role !== myRole && w.isActive(p.id)).map((p) => p.id);
      const roll = rng.int(100);
      if (roll < ac.lootPct && enemies.length) {
        const taker = rng.pick(enemies);
        const ev = artifactEvent(w, tick, a, "looted", [[taker, "taker"], [id, "fallen"]], battle.place, [deathEventId]);
        giveTo(w, a, taker, null, tick, "looted", ev);
        continue;
      }
      if (roll < ac.lootPct + ac.lostInBattlePct) {
        const site = typeof battle.data?.siteId === "number" ? battle.data.siteId : null;
        artifactEvent(w, tick, a, "lost", [[id, "owner"]], battle.place, [deathEventId], { where: String(battle.data?.name) });
        w.possessions.set(id, (w.possessions.get(id) ?? []).filter((x) => x !== aid));
        a.fate = { kind: "lost", settlementId: battle.place ?? sid, siteId: site, how: `lost at the ${battle.data?.name}` };
        continue;
      }
    }
    if (PERSONAL.has(a.kind) && f.burialSiteId !== null && rng.int(100) < ac.graveGoodsPct) {
      w.possessions.set(id, (w.possessions.get(id) ?? []).filter((x) => x !== aid));
      a.fate = { kind: "buried", siteId: f.burialSiteId, withFigure: id };
      a.owners.push({ tick, figureId: null, siteId: f.burialSiteId, how: "donated", eventId: null });
      continue;
    }
    if (f.traits.piety > 50 && rng.int(100) < ac.donatePct) {
      const abbey = w.sites.find((s) => (s.kind === "abbey" || s.kind === "convent") && s.settlementId === sid && s.ruinedTick === null);
      if (abbey) {
        const ev = artifactEvent(w, tick, a, "donated", [[id, "donor"]], sid, [deathEventId], { site: abbey.name });
        giveTo(w, a, null, abbey.id, tick, "donated", ev);
        continue;
      }
    }
    const heir = heirFor(w, id, a);
    if (heir !== null) giveTo(w, a, heir, null, tick, "inherited", null);
    else {
      w.possessions.set(id, (w.possessions.get(id) ?? []).filter((x) => x !== aid));
      a.fate = { kind: "unknown" };
    }
  }
}

/** Rings and brooches pass to daughters; other things to the house heir, a child, or the spouse. */
function heirFor(w: World, id: Id, a: Artifact): Id | null {
  const f = w.figures[id];
  const kids = f.childIds.filter((c) => w.isActive(c));
  if (FEMININE.has(a.kind)) {
    const daughter = kids.find((c) => w.figures[c].sex === "F");
    if (daughter !== undefined) return daughter;
  }
  const head = w.currentHead(f.houseId);
  if (head !== null && head !== id) return head;
  const son = kids.find((c) => w.figures[c].sex === "M");
  if (son !== undefined) return son;
  if (kids.length) return kids[0];
  for (const sp of f.spouseIds) if (w.isActive(sp)) return sp;
  return null;
}

const hidden: WeakMap<World, Map<Id, Tick>> = new WeakMap();

export function yearlyArtifacts(w: World, tick: Tick): void {
  if (tick % TICKS_PER_YEAR !== 0) return;
  const ac = w.content.artifacts;
  const rng = w.rng("artifacts");
  // Commissions by the rich.
  for (const h of w.houses) {
    const head = w.currentHead(h.id);
    if (head === null || tierIndex(w, h.id) < 4) continue;
    if (!rng.chance(ac.commissionPpmPerYear)) continue;
    if (!spend(w, h.id, w.content.economy.costs.artifact * 2)) continue;
    const t = w.figures[head].traits;
    const kinds: ArtifactKind[] = t.piety > 40 ? ["book", "chalice", "reliquary"] : h.occupation === "merchant" ? ["tapestry", "ring", "brooch", "book"] : ["sword", "helm", "tapestry", "brooch"];
    const kind = rng.pick(kinds);
    const sid = w.state[head].settlementId;
    const occasion = kind === "tapestry" ? `depicting the deeds of the House of ${h.name}` : `commissioned by ${nameOf(w, head)}`;
    makeArtifact(w, tick, kind, head, null, sid, occasion, []);
  }
  // Ruined houses sell their treasures.
  for (const hId of takeRuined(w)) {
    const head = w.currentHead(hId);
    if (head === null) continue;
    for (const member of w.active) {
      if (householdOf(w, member) !== hId) continue;
      for (const aid of (w.possessions.get(member) ?? []).slice()) {
        const a = w.artifacts[aid];
        if (a.kind === "crown" || a.kind === "seal" || rng.int(100) >= ac.salePct) continue;
        const buyer = richestBuyer(w, w.state[member].settlementId, hId, a.value);
        if (buyer === null) continue;
        addWealth(w, householdOf(w, buyer), -a.value);
        addWealth(w, hId, a.value);
        const ev = artifactEvent(w, tick, a, "sold", [[member, "seller"], [buyer, "buyer"]], w.state[member].settlementId, [], { price: a.value });
        giveTo(w, a, buyer, null, tick, "sold", ev);
      }
    }
  }
  // Thefts: a dishonest, greedy rival steals in secret.
  for (const [key] of [...w.rivalries.entries()]) {
    const [x, y] = key.split(":").map(Number);
    for (const [thief, victim] of [[x, y], [y, x]]) {
      if (!w.isActive(thief) || !w.isActive(victim)) continue;
      const tt = w.figures[thief].traits;
      if (tt.honesty > -20 || tt.greed < 20) continue;
      const loot = (w.possessions.get(victim) ?? []).filter((aid) => !["crown", "seal"].includes(w.artifacts[aid].kind));
      if (!loot.length || !rng.chance(ac.theftPpmPerYear * 10)) continue;
      const a = w.artifacts[rng.pick(loot)];
      const ev = artifactEvent(w, tick, a, "stolen", [[thief, "thief"], [victim, "owner"]], w.state[victim].settlementId, [w.rivalries.get(key) ?? -1], { secret: 1 });
      giveTo(w, a, thief, null, tick, "stolen", ev);
      addSecret(w, tick, "theft", thief, victim, null, ev);
      w.markDrama(tick, thief, victim);
    }
  }
  // In hard times, people hide their treasures; most dig them up again.
  let hid = hidden.get(w);
  if (!hid) hidden.set(w, (hid = new Map()));
  for (const [aid, since] of [...hid.entries()]) if (tick - since > 3 * TICKS_PER_YEAR) hid.delete(aid);
  for (const [owner, list] of w.possessions) {
    if (!w.isActive(owner) || list.length === 0) continue;
    const sid = w.state[owner].settlementId;
    const danger = w.famines[sid] !== null || (w.plague !== null && w.plague.settlements[sid]);
    if (!danger || rng.int(100) >= ac.hoardPct) continue;
    const aid = rng.pick(list);
    if (["crown", "seal"].includes(w.artifacts[aid].kind)) continue;
    hid.set(aid, tick);
  }
  cursedObjects(w, tick);
}

function richestBuyer(w: World, sid: Id, exclude: Id, price: number): Id | null {
  let best: Id | null = null;
  let bw = price * 2;
  for (const h of w.houses) {
    if (h.id === exclude) continue;
    const head = w.currentHead(h.id);
    if (head === null || !w.nearby[sid].includes(w.state[head].settlementId)) continue;
    const wl = w.wealth.get(h.id) ?? 0;
    if (wl > bw) [best, bw] = [head, wl];
  }
  return best;
}

/** An object whose owners keep dying violently is said to be cursed. */
function cursedObjects(w: World, tick: Tick): void {
  for (const a of w.artifacts) {
    if (w.legends.some((l) => l.subjectKind === "artifact" && l.subjectId === a.id)) continue;
    const violent = a.owners.filter((o) => o.figureId !== null && ["murdered", "slain", "executed", "battle"].includes(String(w.figures[o.figureId].deathCause)));
    if (violent.length < 4 || violent.length * 100 < a.owners.length * 60) continue;
    const names = violent.slice(0, 3).map((o) => nameOf(w, o.figureId!));
    const place = a.fate.kind === "held" ? w.state[a.fate.figureId].settlementId : a.madeAt;
    const id = w.legends.length;
    w.legends.push({
      id,
      kind: "cursed",
      subjectKind: "artifact",
      subjectId: a.id,
      place,
      originEventIds: [],
      versions: [{ tick, text: `${a.name.charAt(0).toUpperCase() + a.name.slice(1)} is cursed: ${names.join(", ")} all owned it, and all died by violence. Whoever holds it will be next.`, truth: "invented" }],
      scapegoatId: null,
    });
    w.addEvent({ tick, type: "legend", place, participants: [], causes: [], data: { legendId: id, kind: "cursed", artifactId: a.id } });
  }
}
