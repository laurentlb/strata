// Epithets: what a person came to be called, earned by public deeds (never by
// secret ones). Computed once at the end of the simulation. Kings without an
// epithet get a regnal number; a son who shares his father's name gets
// "the Younger" (and the father "the Elder").

import { Id, TICKS_PER_YEAR } from "../types";
import { World } from "../world";

interface Deeds {
  duelWins: number;
  vengeanceKills: number;
  battles: number;
  conquests: number;
  usurpations: number;
  rebellionsLed: number;
  abbeys: number;
  chapels: number;
  castles: number;
  executions: number;
  reconciled: number;
  loveMatch: boolean;
  eloped: boolean;
  regent: boolean;
  killedOpenly: boolean;
}

function deedsOf(w: World, id: Id): Deeds {
  const d: Deeds = {
    duelWins: 0, vengeanceKills: 0, battles: 0, conquests: 0, usurpations: 0, rebellionsLed: 0, abbeys: 0, chapels: 0,
    castles: 0, executions: 0, reconciled: 0, loveMatch: false, eloped: false, regent: false, killedOpenly: false,
  };
  for (const eid of w.eventsByFigure.get(id) ?? []) {
    const e = w.events[eid];
    const role = e.participants.find((p) => p.kind === "figure" && p.id === id)?.role;
    if (e.type === "duel" && role === "winner" && e.data?.fatal) d.duelWins++;
    if (e.type === "vengeance" && role === "avenger" && e.data?.outcome === "killed") d.vengeanceKills++;
    if (e.type === "battle") d.battles++;
    if (e.type === "conquest" && role === "conqueror") d.conquests++;
    if (e.type === "usurpation" && role === "usurper") d.usurpations++;
    if (e.type === "rebellion" && role === "leader") d.rebellionsLed++;
    if (e.type === "foundation" && role === "founder") {
      if (e.data?.kind === "abbey" || e.data?.kind === "convent") d.abbeys++;
      if (e.data?.kind === "chapel") d.chapels++;
      if (e.data?.kind === "castle") d.castles++;
    }
    if (e.type === "execution" && role === "judge") d.executions++;
    if (e.type === "reconciliation") d.reconciled++;
    if (e.type === "marriage" && e.data?.love) d.loveMatch = true;
    if (e.type === "elopement") d.eloped = true;
    if (e.type === "regency" && role === "regent") d.regent = true;
    if (e.type === "death" && e.participants[0].id === id && ["slain", "battle", "executed"].includes(String(e.data?.cause))) d.killedOpenly = true;
  }
  return d;
}

export function assignEpithets(w: World): void {
  const titled = new Set<Id>();
  for (const t of w.titles) for (const h of t.holders) titled.add(h.figureId);
  const heads = new Set<Id>();
  for (const h of w.houses) for (const hd of h.heads) heads.add(hd.figureId);
  for (const f of w.figures) {
    if (!titled.has(f.id) && !heads.has(f.id) && w.legends.every((l) => l.subjectKind !== "figure" || l.subjectId !== f.id)) continue;
    const d = deedsOf(w, f.id);
    const t = f.traits;
    const life = f.deathTick !== null ? (f.deathTick - f.birthTick) / TICKS_PER_YEAR : null;
    const isKing = w.titles.some((x) => x.kind === "realm" && x.holders.some((h) => h.figureId === f.id));
    const female = f.sex === "F";
    let e: string | null = null;
    if (d.usurpations) e = female ? "the Usurper" : "the Usurper";
    else if (d.rebellionsLed) e = "the Rebel";
    else if (d.conquests >= 2) e = "the Conqueror";
    else if (d.vengeanceKills >= 2) e = "the Avenger";
    else if (d.duelWins + d.vengeanceKills >= 3) e = "the Sword";
    else if (d.regent && t.ambition > 30) e = "the Regent";
    else if (d.battles >= 4) e = isKing ? "the Warlike" : "the Warrior";
    else if (d.abbeys) e = "the Pious";
    else if (d.executions >= 2) e = "the Stern";
    else if (d.castles && t.ambition > 40) e = "the Builder";
    else if (d.eloped) e = female ? "the Runaway Bride" : "the Bold Lover";
    else if (life !== null && life >= 80) e = "the Old";
    else if (life !== null && life < 25 && titled.has(f.id)) e = "the Young";
    else if (titled.has(f.id) || heads.has(f.id)) {
      // Lords and heads are remembered for their temperament when nothing else stands out.
      const strong = Object.entries(t).sort((a, b) => Math.abs(b[1]) - Math.abs(a[1]))[0];
      if (Math.abs(strong[1]) >= 70) {
        const words: Record<string, [string, string]> = {
          ambition: ["the Ambitious", "the Content"],
          vengefulness: ["the Grim", "the Merciful"],
          greed: ["the Grasping", "the Generous"],
          boldness: ["the Bold", "the Wary"],
          piety: ["the Pious", "the Godless"],
          honesty: ["the Just", "the Fox"],
        };
        e = words[strong[0]][strong[1] > 0 ? 0 : 1];
      }
    }
    f.epithet = e;
  }
  // Kings who share a name are numbered (regnal numbers), when no epithet distinguishes them.
  for (const t of w.titles) {
    if (t.kind !== "realm") continue;
    const seen = new Map<string, number>();
    for (const h of t.holders) {
      const f = w.figures[h.figureId];
      const n = (seen.get(f.givenName) ?? 0) + 1;
      seen.set(f.givenName, n);
      if (n > 1 && !f.epithet) f.epithet = ["", "", "II", "III", "IV", "V", "VI", "VII"][n] ?? `${n}th`;
    }
  }
  // Father and son of the same name and house.
  for (const f of w.figures) {
    if (f.fatherId === null) continue;
    const father = w.figures[f.fatherId];
    if (father.givenName !== f.givenName || father.houseId !== f.houseId) continue;
    if (!f.epithet) f.epithet = "the Younger";
    if (!father.epithet) father.epithet = "the Elder";
  }
}
