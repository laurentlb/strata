// Monthly deaths, marriages, births of notable figures.

import { PPM } from "../rng";
import { DeathCause, Figure, Id, Origin, Sex, TICKS_PER_YEAR, Tick } from "../types";
import { World } from "../world";
import { inheritGrudges } from "./drama";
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

export function die(w: World, tick: Tick, id: Id, cause: DeathCause, causes: Id[], extra?: Record<string, string | number>): void {
  const ev = w.kill(tick, id, cause, causes, extra);
  if (!ev) return;
  const battleSite = cause === "battle" && causes.length ? w.events[causes[0]].data?.siteId : undefined;
  bury(w, tick, id, typeof battleSite === "number" ? battleSite : null);
  leftRecord(w, tick, id, ev.id);
  inheritGrudges(w, tick, id);
  legendOnDeath(w, tick, id, ev.id);
}

export function deaths(w: World, tick: Tick): void {
  const d = w.content.demography;
  const rng = w.rng("death");
  for (const id of w.active) {
    if (!w.isActive(id)) continue;
    const f = w.figures[id];
    const sid = w.state[id].settlementId;
    const age = w.ageYears(f, tick);
    const base = Math.floor(annualMortalityPpm(w, age) / TICKS_PER_YEAR);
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
    const sid = w.state[id].settlementId;
    const pool: Id[] = [];
    for (const s of w.nearby[sid]) {
      for (const c of singles.get(s * 2 + (f.sex === "F" ? 0 : 1)) ?? []) {
        const cf = w.figures[c];
        if (eligible(cf) && Math.abs(w.ageYears(cf, tick) - age) <= m.maxAgeGap && !w.related(id, c)) pool.push(c);
      }
    }
    if (pool.length > 0) {
      w.marry(tick, id, rng.pick(pool), []);
    } else if (rng.chance(m.commonerSpousePpm)) {
      // Promote a commoner from the background population.
      const sex: Sex = f.sex === "M" ? "F" : "M";
      const spouseAge = Math.max(minAge(sex), Math.min(sex === "F" ? 40 : 60, age + rng.range(-8, 8)));
      const spouse = w.addFigure(
        {
          givenName: w.givenName(sex, new Set()),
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
      w.marry(tick, id, spouse.id, []);
    }
  }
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
        givenName: w.givenName(sex, siblingNames),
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
    if (secret) child.biologicalFatherId = secret.lover;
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
    if (rng.chance(w.content.demography.childbirthDeathPpm)) die(w, tick, mother.id, "childbirth", [ev.id]);
  }
}
