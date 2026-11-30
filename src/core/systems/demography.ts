// Monthly deaths, marriages, births of notable figures.

import { PPM } from "../rng";
import { DeathCause, Figure, Id, Origin, Sex, TICKS_PER_YEAR, Tick } from "../types";
import { World } from "../world";
import { inheritGrudges } from "./drama";
import { onDeathLove, onMarriage, takeGriefDeaths } from "./love";
import { onDeathArtifacts, onWedding } from "./artifacts";
import { addSecret, deathbed } from "./intrigue";
import { addWealth, householdOf, mortalityPct, tierIndex } from "./economy";
import { leftRecord } from "./houses";
import { legendOnDeath } from "./legends";
import { bury } from "./sites";
import { biologicalFather } from "./social";

function annualMortalityPpm(w: World, age: number): number {
  const table = w.content.demography.mortalityPpmPerYear;
  let p = table[0][1];
  for (const [a, ppm] of table) if (age >= a) p = ppm;
  return p;
}

/** Every marriage goes through here, so love and heartbreak are noticed. */
export function wed(w: World, tick: Tick, a: Id, b: Id, causes: Id[], data?: Record<string, number>): Id {
  // The bride's family pays a dowry to the groom's household.
  const bride = w.figures[a].sex === "F" ? a : b;
  const groom = bride === a ? b : a;
  const fromHouse = householdOf(w, bride);
  const toHouse = householdOf(w, groom);
  const purse = w.wealth.get(fromHouse) ?? 0;
  const dowry = purse > 0 && fromHouse !== toHouse ? Math.min(300, Math.trunc((purse * w.content.economy.dowryPct) / 100)) : 0;
  const ev = w.marry(tick, a, b, causes, dowry > 0 ? { ...(data ?? {}), dowry } : data);
  if (dowry > 0) {
    addWealth(w, fromHouse, -dowry);
    addWealth(w, toHouse, dowry);
  }
  onMarriage(w, tick, a, b, ev.id);
  onWedding(w, tick, a, b, ev.id);
  return ev.id;
}

export function die(w: World, tick: Tick, id: Id, cause: DeathCause, causes: Id[], extra?: Record<string, string | number>): void {
  const ev = w.kill(tick, id, cause, causes, extra);
  if (!ev) return;
  const battleSite = cause === "battle" && causes.length ? w.events[causes[0]].data?.siteId : undefined;
  bury(w, tick, id, typeof battleSite === "number" ? battleSite : null);
  deathbed(w, tick, id, cause);
  onDeathArtifacts(w, tick, id, ev.id);
  leftRecord(w, tick, id, ev.id);
  inheritGrudges(w, tick, id);
  onDeathLove(w, tick, id, ev.id);
  legendOnDeath(w, tick, id, ev.id);
}

export function deaths(w: World, tick: Tick): void {
  const d = w.content.demography;
  const rng = w.rng("death");
  for (const g of takeGriefDeaths(w, tick)) die(w, tick, g.who, "grief", [g.cause]);
  for (const id of w.active) {
    if (!w.isActive(id)) continue;
    const f = w.figures[id];
    const sid = w.state[id].settlementId;
    const age = w.ageYears(f, tick);
    // The poor die more easily, the rich less (food, warmth, care).
    const base = Math.floor((annualMortalityPpm(w, age) * mortalityPct(w, id)) / 100 / TICKS_PER_YEAR);
    const famine = w.famines[sid];
    const famineExtra = famine ? Math.floor((base * (d.famine.mortalityMultiplierPct - 100)) / 100) : 0;
    const plagueOn = w.plague !== null && w.plague.settlements[sid];
    const plagueExtra = plagueOn ? d.plague.extraMortalityPpmPerMonth : 0;
    const roll = rng.int(PPM);
    if (roll >= base + famineExtra + plagueExtra) continue;
    if (roll < plagueExtra) die(w, tick, id, "plague", [w.plague!.eventId]);
    else if (roll < plagueExtra + famineExtra) die(w, tick, id, "famine", [famine!.eventId]);
    else {
      let cause: DeathCause;
      if (age < 5) cause = "childhood_illness";
      else if (age >= 60) cause = "old_age";
      else cause = rng.int(100) < d.accidentPctOfAdultDeaths ? "accident" : "illness";
      die(w, tick, id, cause, []);
    }
  }
}

export function marriages(w: World, tick: Tick): void {
  const m = w.content.demography.marriage;
  const rng = w.rng("marriage");
  const minAge = (sex: Sex) => (sex === "M" ? m.minAgeM : m.minAgeF);
  /** Eldest surviving son of his father: a proxy for "heir", married early by arrangement. */
  const isEldestSon = (f: Figure) => {
    if (f.fatherId === null) return true;
    const elder = w.figures[f.fatherId].childIds.find((c) => w.figures[c].sex === "M" && w.isActive(c));
    return elder === f.id;
  };
  const eligible = (f: Figure) => {
    if (!w.canMarry(f.id, tick)) return false;
    const age = w.ageYears(f, tick);
    if (f.sex === "M" && age < m.youngMenUntilAge && !isEldestSon(f)) return false; // younger sons wait for means
    return age >= minAge(f.sex) && (f.sex === "M" ? age <= 60 : age <= 45);
  };
  // Singles by settlement and sex. key = settlementId * 2 + (sex === F)
  const singles = new Map<number, Id[]>();
  for (const id of w.active) {
    const f = w.figures[id];
    if (!eligible(f)) continue;
    const key = w.state[id].settlementId * 2 + (f.sex === "F" ? 1 : 0);
    let list = singles.get(key);
    if (!list) singles.set(key, (list = []));
    list.push(id);
  }
  for (const id of w.active) {
    const f = w.figures[id];
    if (!eligible(f)) continue; // may have married earlier this tick
    const age = w.ageYears(f, tick);
    if (!rng.chance(m.seekPpmPerMonth)) continue;
    // A poor family's daughter, without a dowry, finds fewer suitors.
    if (f.sex === "F" && tierIndex(w, householdOf(w, id)) <= 1 && rng.int(100) < 50) continue;
    // Heirs of titled houses often have their marriages arranged; others in love wait for their beloved.
    const heirOfTitle = isHeirOfTitle(w, id);
    const arranged = heirOfTitle && rng.int(100) < w.content.love.arrangedHeirPct;
    if (w.loves.has(id) && !arranged) continue;
    const sid = w.state[id].settlementId;
    const pool: Id[] = [];
    for (const s of w.nearby[sid]) {
      for (const c of singles.get(s * 2 + (f.sex === "F" ? 0 : 1)) ?? []) {
        const cf = w.figures[c];
        if (eligible(cf) && Math.abs(w.ageYears(cf, tick) - age) <= m.maxAgeGap && !w.related(id, c)) pool.push(c);
      }
    }
    if (pool.length > 0) {
      // An arranged match prefers a partner from another titled house.
      const ranked = arranged ? pool.filter((c) => houseHoldsTitle(w, w.figures[c].houseId)) : [];
      let choice: Id;
      let money = false;
      if (ranked.length) choice = rng.pick(ranked);
      else {
        // Otherwise families weigh fortunes: like marries like, and money marries blood.
        const myHouse = householdOf(w, id);
        const myTier = tierIndex(w, myHouse);
        const myTitled = houseHoldsTitle(w, w.figures[id].houseId);
        const weights = pool.map((c) => {
          const ch = householdOf(w, c);
          const t = tierIndex(w, ch);
          let wt = Math.max(1, 10 - 3 * Math.abs(t - myTier));
          if (w.figures[c].culture === f.culture) wt *= 2; // families prefer their own people
          const theirTitled = houseHoldsTitle(w, w.figures[c].houseId);
          if ((myTitled && myTier <= 2 && !theirTitled && t >= 4 && w.houses[ch].occupation === "merchant") ||
              (theirTitled && t <= 2 && !myTitled && myTier >= 4 && w.houses[myHouse].occupation === "merchant")) wt += 30;
          return wt;
        });
        const total = weights.reduce((x, y) => x + y, 0);
        let r = rng.int(total);
        let k = 0;
        while (r >= weights[k]) r -= weights[k++];
        choice = pool[k];
        // "Money marries blood": a poor noble and a rich merchant's child.
        money = weights[k] > 30;
      }
      wed(w, tick, id, choice, [], ranked.length ? { arranged: 1 } : money ? { money: 1 } : undefined);
    } else if (rng.chance(m.commonerSpousePpm)) {
      // Promote a commoner from the background population.
      const sex: Sex = f.sex === "M" ? "F" : "M";
      const spouseAge = Math.max(minAge(sex), Math.min(sex === "F" ? 40 : 60, age + rng.range(-8, 8)));
      const spouse = w.addFigure(
        {
          givenName: w.givenName(sex, new Set(), w.settlementCulture[sid]),
          houseId: -1,
          sex,
          origin: "commoner" as Origin,
          birthTick: tick - spouseAge * TICKS_PER_YEAR - rng.int(TICKS_PER_YEAR),
          fatherId: null,
          motherId: null,
          birthSettlementId: sid,
        },
        sid,
      );
      const house = w.addHouse(tick, spouse.id, "commoner");
      spouse.houseId = house.id;
      if (sex === "M") house.heads.push({ figureId: spouse.id, fromTick: tick });
      wed(w, tick, id, spouse.id, []);
    }
  }
}

function houseHoldsTitle(w: World, houseId: Id): boolean {
  for (const [fig, titles] of w.titlesOf) if (titles.length && w.figures[fig].houseId === houseId && w.isActive(fig)) return true;
  return false;
}

/** Holds a title, or is the eldest son of someone who does. */
function isHeirOfTitle(w: World, id: Id): boolean {
  if ((w.titlesOf.get(id) ?? []).length) return true;
  const f = w.figures[id];
  for (const p of [f.fatherId, f.motherId]) {
    if (p === null || !(w.titlesOf.get(p) ?? []).length) continue;
    const eldest = w.figures[p].childIds.find((c) => w.figures[c].sex === f.sex && w.isActive(c));
    if (eldest === id) return true;
  }
  return false;
}

export function births(w: World, tick: Tick): void {
  const fert = w.content.demography.fertility;
  const rng = w.rng("birth");
  const count = w.active.length; // children born this tick are not iterated
  for (let i = 0; i < count; i++) {
    const id = w.active[i];
    const mother = w.figures[id];
    if (mother.sex !== "F" || !w.isActive(id)) continue;
    const st = w.state[id];
    if (st.spouseId === null || st.sterile || w.state[st.spouseId].sterile) continue;
    const age = w.ageYears(mother, tick);
    if (age < fert.minAge || age > fert.maxAge) continue;
    if (tick - st.lastBirthTick < fert.postpartumMonths + 9) continue;
    let p = fert.conceptionPpmPerMonth;
    if (age > fert.declineFromAge) {
      p = Math.floor((p * (fert.maxAge - age)) / (fert.maxAge - fert.declineFromAge));
    }
    if (!rng.chance(p)) continue;
    const father = w.figures[st.spouseId];
    const sex: Sex = rng.int(2) === 0 ? "M" : "F";
    const siblingNames = new Set(
      mother.childIds.filter((c) => w.isActive(c)).map((c) => w.figures[c].givenName),
    );
    const child = w.addFigure(
      {
        givenName: w.givenName(sex, siblingNames, father.culture),
        houseId: father.houseId, // patrilineal for now (future: per-culture rule)
        sex,
        origin: "born",
        birthTick: tick,
        fatherId: father.id,
        motherId: mother.id,
        birthSettlementId: st.settlementId,
      },
      st.settlementId,
    );
    mother.childIds.push(child.id);
    father.childIds.push(child.id);
    st.lastBirthTick = tick;
    const secret = biologicalFather(w, mother.id);
    if (secret) {
      child.biologicalFatherId = secret.lover;
      child.traits = w.inheritTraits(secret.lover, mother.id, child.culture); // temperament comes from the real father
    }
    const ev = w.addEvent({
      tick,
      type: "birth",
      place: st.settlementId,
      participants: [
        { kind: "figure", id: child.id, role: "child" },
        { kind: "figure", id: mother.id, role: "mother" },
        { kind: "figure", id: father.id, role: "father" },
      ],
      causes: secret ? [secret.affairEventId] : [],
      ...(secret ? { data: { hiddenFather: secret.lover } } : {}),
    });
    if (secret) addSecret(w, tick, "parentage", secret.lover, child.id, mother.id, ev.id);
    if (rng.chance(w.content.demography.childbirthDeathPpm)) die(w, tick, mother.id, "childbirth", [ev.id]);
  }
}
