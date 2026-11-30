// A history of the world, at the scale of a history book: periods cut at the
// real turning points (great plagues, fallen crowns, new kingdoms), each
// told as a historian would — kingdoms and their rulers, wars and what they
// cost, rebellions, pestilence and hunger, the clearing and desertion of
// land, wealth, peoples — then the world as the record leaves it. Only what
// was public: a history book does not know the secrets.

import { History, Id, TICKS_PER_YEAR, WorldEvent } from "../core/types";
import type { Narrator } from "./biography";

export interface Chapter {
  title: string;
  from: number;
  to: number;
  paras: string[];
}

export interface Book {
  title: string;
  preface: string[];
  chapters: Chapter[];
  epilogue: string[];
  note: string;
}

const ROMAN = ["", "I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X", "XI", "XII", "XIII", "XIV", "XV"];
const WORDS = ["no", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve", "thirteen", "fourteen", "fifteen", "sixteen", "seventeen", "eighteen", "nineteen"];
const TENS = ["", "", "twenty", "thirty", "forty", "fifty", "sixty", "seventy", "eighty", "ninety"];
const num = (k: number) => (k < 20 ? WORDS[k] : k < 100 ? TENS[Math.floor(k / 10)] + (k % 10 ? "-" + WORDS[k % 10] : "") : String(k));
const times = (k: number) => (k === 1 ? "once" : k === 2 ? "twice" : `${num(k)} times`);
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const short = (realm: string) => (realm.startsWith("Kingdom of ") ? realm.slice(11) : `the ${realm}`);
const list = (xs: string[]) => (xs.length <= 1 ? xs.join("") : `${xs.slice(0, -1).join(", ")} and ${xs[xs.length - 1]}`);
const pct = (a: number, b: number) => Math.round((100 * (a - b)) / Math.max(1, b));

export function worldHistory(n: Narrator, stories: { id: Id; title: string; from: number; score: number; archetype: string }[] = []): Book {
  const h = n.h;
  const Y = (t: number) => n.year(t);
  const startY = h.meta.config.startYear;
  const endY = Y(h.meta.endTick);
  const realms = h.titles.filter((t) => t.kind === "realm");
  const lordships = h.titles.filter((t) => t.kind === "lordship");
  const towns = h.settlements.length;
  const cons = new Map<Id, Id[]>();
  for (const e of h.events) for (const c of e.causes) cons.set(c, [...(cons.get(c) ?? []), e.id]);
  const after = (e: WorldEvent) => (cons.get(e.id) ?? []).map((id) => h.events[id]);
  const inRange = (e: WorldEvent, a: number, b: number) => Y(e.tick) >= a && Y(e.tick) <= b;
  const ofType = (type: string, a: number, b: number) => h.events.filter((e) => e.type === type && inRange(e, a, b) && !e.data?.secret);

  const realmTowns = (rid: Id, year: number) =>
    lordships.filter((l) => {
      let liege: Id | null = null;
      for (const x of l.lieges) if (Y(x.fromTick) <= year) liege = x.realmId;
      return liege === rid;
    }).length;
  const rulerAt = (rid: Id, year: number): Id | null => {
    let r: Id | null = null;
    for (const hd of h.titles[rid].holders) if (Y(hd.fromTick) <= year) r = hd.figureId;
    return r;
  };
  const realmLink = (rid: Id) => h.titles[rid].name;
  const popAt = (year: number) => {
    const d = Math.max(0, Math.floor((year - startY) / 10));
    const towns = h.settlements.reduce((a, s) => a + (s.populationByDecade[Math.min(d, s.populationByDecade.length - 1)] ?? 0), 0);
    const vill = (h.villages ?? []).reduce((a, v) => a + (v.populationByDecade[Math.min(d, v.populationByDecade.length - 1)] ?? 0), 0);
    return towns + vill;
  };
  const plagueTowns = (e: WorldEvent) => e.participants.filter((p) => p.kind === "settlement").length;

  // ---- periods: cut at turning points ----
  const turning = new Map<number, number>();
  const bump = (y: number, s: number) => turning.set(y, (turning.get(y) ?? 0) + s);
  for (const e of h.events) {
    const y = Y(e.tick);
    if (e.type === "plague") bump(y, plagueTowns(e) * 2);
    if (e.type === "deposition" || e.type === "independence") bump(y, 25);
    if (e.type === "war" && (after(e).filter((x) => x.type === "battle").length ?? 0) >= 3) bump(y, 12);
    if (e.type === "extinction" && realms.some((r) => r.holders.some((hd) => hd.figureId === e.participants.find((p) => p.role === "last")?.id))) bump(y, 15);
  }
  const MIN = 30;
  const MAX = 70;
  const cuts: number[] = [];
  for (const [y] of [...turning].sort((a, b) => b[1] - a[1] || a[0] - b[0])) {
    if (y - startY < MIN || endY - y < MIN / 2) continue;
    if (cuts.some((c) => Math.abs(c - y) < MIN)) continue;
    cuts.push(y);
  }
  cuts.sort((a, b) => a - b);
  const bounds = [startY, ...cuts, endY + 1];
  for (let i = 0; i < bounds.length - 1; i++)
    if (bounds[i + 1] - bounds[i] > MAX) {
      bounds.splice(i + 1, 0, bounds[i] + Math.round((bounds[i + 1] - bounds[i]) / 20) * 10);
      i--;
    }

  // ---- preface ----
  const peoples = h.cultures.filter((c) => h.settlements.some((s) => s.cultureByDecade[0] === c.id));
  const coastal = h.settlements.filter((s) => s.trade > 0).length;
  const preface = [
    `This is a history of the land from ${startY} to ${endY}: ${num(towns)} towns ${towns > 12 ? "" : ""}along rivers and coasts, the villages their people cleared, and the ${peoples.length > 1 ? `${num(peoples.length)} peoples` : "people"} who lived in them${peoples.length > 1 ? ` — ${list(peoples.map((c) => `the ${c.name}`))}` : ""}.`,
    `In ${startY} the land was divided between ${num(realms.filter((r) => r.foundedTick === 0).length)} kingdoms: ${list(
      realms
        .filter((r) => r.foundedTick === 0)
        .sort((a, b) => realmTowns(b.id, startY) - realmTowns(a.id, startY))
        .map((r) => {
          const k = rulerAt(r.id, startY);
          return `the ${realmLink(r.id)} (${realmTowns(r.id, startY)} towns)${k !== null ? ` under ${n.name(k)}` : ""}`;
        }),
    )}. Some ${(Math.round(popAt(startY) / 1000) * 1000).toLocaleString("en-US")} souls lived on the land.`,
  ];
  void coastal;

  // ---- chapters ----
  const chapters: Chapter[] = [];
  let greatPlagues = 0;
  let prevRich: Id | null = null;
  const warPairs = new Map<string, number>();
  const ORD = ["", "first", "second", "third", "fourth", "fifth", "sixth", "seventh", "eighth", "ninth", "tenth"];
  const holdersAt = (year: number) => new Set(lordships.map((l) => rulerAt(l.id, year)).filter((x): x is Id => x !== null).map((id) => h.figures[id].houseId));
  for (let i = 0; i < bounds.length - 1; i++) {
    const a = bounds[i];
    const b = bounds[i + 1] - 1;
    const span = b - a + 1;
    const alive = realms.filter((r) => realmTowns(r.id, a) > 0 || realmTowns(r.id, b) > 0).sort((x, y) => realmTowns(y.id, a) - realmTowns(x.id, a));

    // ---- measures ----
    const wars = ofType("war", a, b).map((e) => {
      const fights = after(e).filter((x) => x.type === "battle");
      const peace = after(e).find((x) => x.type === "peace");
      const won = fights.flatMap((bt) => after(bt).filter((x) => x.type === "conquest"));
      const dead = (bt: WorldEvent) => h.events.filter((x) => x.type === "death" && x.data?.battle === bt.data?.name && Math.abs(x.tick - bt.tick) <= 1).length;
      const worst = fights.map((bt) => [bt, dead(bt)] as [WorldEvent, number]).sort((p, q) => q[1] - p[1])[0];
      return { e, fights, peace, won, worst };
    });
    const big = wars.filter((x) => x.fights.length >= 2).sort((p, q) => q.fights.length - p.fights.length || p.e.tick - q.e.tick).slice(0, 4);
    const battles = wars.reduce((s, x) => s + x.fights.length, 0);
    const reb = ofType("rebellion", a, b);
    const dep = ofType("deposition", a, b).filter((e) => !e.data?.conquest);
    const ind = ofType("independence", a, b);
    const crushed = ofType("submission", a, b);
    const plagues = ofType("plague", a, b);
    const great = plagues.filter((e) => plagueTowns(e) * 100 >= towns * 30);
    const fam = ofType("famine", a, b);
    const p0 = popAt(a);
    const p1 = popAt(Math.min(b + 1, endY));
    const dp = pct(p1, p0);
    const mid = a + Math.floor(span / 2);
    const longReign = alive
      .map((r) => {
        const k = rulerAt(r.id, mid);
        if (k === null) return null;
        const hd = r.holders.find((x) => x.figureId === k)!;
        const f = h.figures[k];
        const until = Math.min(b, f.deathTick !== null ? Y(f.deathTick) : endY);
        return { k, r, years: until - Math.max(a, Y(hd.fromTick)), towns: realmTowns(r.id, mid) };
      })
      .filter((x): x is { k: Id; r: (typeof realms)[number]; years: number; towns: number } => x !== null && x.years >= span * 0.6 && x.towns >= 4)
      .sort((x, y) => y.towns - x.towns)[0];

    // ---- title and topic sentence ----
    let title: string;
    let topic: string;
    const pairName = big[0] ? `${short(String(big[0].e.data?.attacker))} and ${short(String(big[0].e.data?.defender))}` : "";
    if (great.length) {
      greatPlagues++;
      const k = plagueTowns(great[0]);
      title = greatPlagues === 1 ? "The Great Pestilence" : `The ${cap(ORD[greatPlagues] ?? String(greatPlagues))} Pestilence`;
      topic = `In ${Y(great[0].tick)} the plague came${greatPlagues > 1 ? " again" : ""}, ${greatPlagues === 1 ? "the worst the land had known" : "as bad as in the time of the grandfathers"}: it reached ${num(k)} of the ${num(towns)} towns.`;
    } else if (ind.length) {
      const most = [...ind].sort((x, y) => Number(y.data?.lordships) - Number(x.data?.lordships))[0];
      title = ind.length > 1 ? `The Breaking of ${cap(short(String(most.data?.from)))}` : `The Rise of ${cap(short(String(most.data?.realm)))}`;
      topic = ind.length > 1 ? `These were the years when the kingdoms broke apart, and new crowns were made from their pieces.` : `These years saw a new kingdom born out of rebellion: ${String(most.data?.realm).replace(/^Kingdom/, "the kingdom")}.`;
    } else if (dep.length) {
      title = "Crowns Lost and Won";
      topic = "No crown was safe in these years.";
    } else if (battles >= 6 && pairName) {
      title = `The Wars of ${pairName}`;
      topic = `War between ${pairName} dominated these years.`;
    } else if (longReign) {
      const f = h.figures[longReign.k];
      title = `The Reign of ${f.givenName}${f.epithet ? " " + f.epithet : ""}`;
      topic = `${n.name(longReign.k)} reigned over ${short(longReign.r.name)} through most of these years, and gave the age its name.`;
    } else if (dp >= 15 && battles < 4) {
      title = "Years of Plenty";
      topic = "It was a time of peace and growth.";
    } else if (dp <= -15) {
      title = "Hard Years";
      topic = "These were hard years for the land.";
    } else {
      title = battles >= 4 ? "An Age of Strife" : "A Time of Peace";
      topic = battles >= 4 ? "No single war or king gave these years their shape; it was a time of many small quarrels." : "The kingdoms were mostly at peace.";
    }
    const paras: string[] = [topic];

    // ---- crowns ----
    const crown: string[] = [];
    const steady: string[] = [];
    let smallChanges = 0;
    let smallRealms = 0;
    for (const r of alive) {
      const S = short(r.name);
      if (Math.max(realmTowns(r.id, a), realmTowns(r.id, b)) < 4 && !(r.foundedTick > 0 && Y(r.foundedTick) >= a)) {
        smallRealms++;
        smallChanges += r.holders.filter((hd) => Y(hd.fromTick) > a && Y(hd.fromTick) <= b).length;
        continue;
      }
      const hs = r.holders.filter((hd) => Y(hd.fromTick) > a && Y(hd.fromTick) <= b && hd.how !== "founding" && hd.how !== "independence");
      const k0 = rulerAt(r.id, a);
      if (r.foundedTick > 0 && Y(r.foundedTick) >= a) continue; // told with the rebellions
      if (!hs.length) {
        if (k0 !== null && realmTowns(r.id, a) >= 3) steady.push(`${n.name(k0)} in ${S}`);
        continue;
      }
      const notable = hs.filter((hd) => hd.how !== "inheritance" || h.figures[hd.figureId].sex === "F");
      if (!notable.length) {
        let prev = k0;
        const chain = hs.map((hd) => {
          const s = `${prev !== null ? n.rel(prev, hd.figureId) : n.name(hd.figureId)} (${Y(hd.fromTick)})`;
          prev = hd.figureId;
          return s;
        });
        crown.push(`In ${S} the crown passed by blood: ${k0 !== null ? `${n.name(k0)} was followed by ` : ""}${chain.join(", then ")}.`);
        continue;
      }
      const raw = notable.map((hd) => {
        const who = n.name(hd.figureId);
        const y = Y(hd.fromTick);
        const female = h.figures[hd.figureId].sex === "F";
        switch (hd.how) {
          case "rebellion":
            return `rebel lords raised ${who} to the throne in ${y}`;
          case "election":
            return `the lords chose ${who} in ${y}`;
          case "usurpation":
            return `${who} seized the crown in ${y}`;
          case "conquest":
            return `the conqueror ${who} took it in ${y}`;
          case "daughter":
          case "female_line":
          case "inheritance":
            return female ? `${who} ruled as queen in her own right from ${y}` : `${who} inherited it through his mother in ${y}`;
          default:
            return `${who} came to the throne in ${y}`;
        }
      });
      // Group runs of the same kind: "the lords chose A in 1060, B in 1069 and C in 1072".
      const phrases: string[] = [];
      const kinds = notable.map((hd) => (["daughter", "female_line", "inheritance"].includes(hd.how) ? "blood" : hd.how));
      for (let j = 0; j < raw.length; j++) {
        if (j > 0 && kinds[j] === kinds[j - 1] && (kinds[j] === "election" || kinds[j] === "rebellion")) {
          const who = `${n.name(notable[j].figureId)} in ${Y(notable[j].fromTick)}`;
          phrases[phrases.length - 1] = phrases[phrases.length - 1].replace(/( to the throne)?$/, (m) => `${who}${m}`);
        } else phrases.push(raw[j]);
      }
      const joined = phrases.map((p) => {
        const parts = p.split("");
        if (parts.length === 1) return p;
        const tail = parts[parts.length - 1];
        return [parts[0], ...parts.slice(1, -1)].join(", ") + " and " + tail;
      });
      const inherited = hs.length - notable.length;
      crown.push(`${cap(S)} had ${num(hs.length + (k0 !== null ? 1 : 0))} rulers in these years${inherited >= 2 ? `, most by plain inheritance` : ""}: ${joined.join(", then ")}.`);
    }
    if (steady.length) crown.push(`${cap(list(steady))} reigned throughout.`);
    if (smallRealms) crown.push(`In the ${smallRealms === 1 ? "smaller realm" : `${num(smallRealms)} smaller realms`}, the crown changed hands ${times(smallChanges)}.`.replace("changed hands no times", "never changed hands"));
    const regencies = ofType("regency", a, b).filter((e) => String(e.data?.title).startsWith("Kingdom"));
    if (regencies.length) crown.push(`${regencies.length > 1 ? `${cap(times(regencies.length))} a child` : "A child"} came to a throne, and ${regencies.length > 1 ? "mothers" : "his mother"} governed as regent${regencies.length === 1 ? ` (${n.name(regencies[0].participants.find((p) => p.role === "regent")!.id)})` : ""}.`);
    if (crown.length) paras.push(crown.join(" "));

    // ---- wars ----
    const warText: string[] = [];
    for (const x of [...big].sort((p, q) => p.e.tick - q.e.tick)) {
      const A = short(String(x.e.data?.attacker));
      const D = short(String(x.e.data?.defender));
      const key = [A, D].sort().join("|");
      const nth = (warPairs.get(key) ?? 0) + 1;
      warPairs.set(key, nth);
      const ag = x.e.participants.find((p) => p.role === "aggressor")?.id;
      const motive = String(x.e.data?.motive ?? "ambition");
      const why = motive === "ambition" ? "out of ambition" : motive.startsWith("the recovery") ? "to recover lost lands" : `over ${motive}`;
      let s = nth >= 3 ? `In ${Y(x.e.tick)}, for the ${ORD[nth] ?? `${nth}th`} time, ${A} made war on ${D}, ${why}` : `In ${Y(x.e.tick)} ${ag !== undefined ? `${n.name(ag)} of ${A.replace(/^the /, "")}` : A} made war on ${D}, ${why}`;
      s += `. ${cap(num(x.fights.length))} battles were fought`;
      if (x.worst && x.worst[1] >= 2) s += `, the bloodiest being the ${x.worst[0].data?.name}, where ${num(x.worst[1])} men of note fell`;
      s += ".";
      s += x.won.length ? ` ${D} lost ${list([...new Set(x.won.map((c) => n.place(c.place)))])}.` : " Neither side gained a town.";
      s += x.peace ? ` Peace was made in ${Y(x.peace.tick)}.` : ` The war was still unsettled ${endY <= b ? "when the record ends" : "at the close of the period"}.`;
      warText.push(s);
    }
    const lesser = wars.length - big.length;
    if (wars.length === 0) warText.push("There was no war between the kingdoms.");
    else if (lesser > 0) warText.push(big.length ? `There ${lesser === 1 ? "was one lesser war" : `were ${num(lesser)} lesser wars`} besides.` : `${cap(num(lesser))} short ${lesser === 1 ? "war was" : "wars were"} fought, none of them decisive.`);
    paras.push(warText.join(" "));

    // ---- rebellions ----
    const pol: string[] = [];
    if (reb.length) {
      const by = new Map<string, number>();
      for (const e of reb) by.set(short(String(e.data?.realm)), (by.get(short(String(e.data?.realm))) ?? 0) + 1);
      const where = [...by].sort((x, y) => y[1] - x[1]).map(([r, k]) => `${times(k)} in ${r}`);
      pol.push(`The lords rose against their king ${reb.length === 1 ? where[0] : `${times(reb.length)} (${where.length > 3 ? `${where.slice(0, 3).join(", ")}, and in ${num(where.length - 3)} other ${where.length - 3 === 1 ? "realm" : "realms"}` : list(where)})`}${crushed.length ? `; ${crushed.length === reb.length ? "every rising was crushed" : `${num(crushed.length)} ${crushed.length === 1 ? "rising was" : "risings were"} crushed`}` : ""}.`);
    }
    for (const e of dep) {
      const lost = e.participants.find((p) => p.role === "deposed")?.id;
      const nk = e.participants.find((p) => p.role === "new_king")?.id;
      if (lost !== undefined && nk !== undefined) pol.push(`In ${Y(e.tick)} ${n.name(lost)} lost the crown of ${short(String(e.data?.realm))} to ${n.name(nk)}.`);
    }
    for (const e of ind) {
      const nk = e.participants.find((p) => p.role === "new_king")?.id;
      const k = Number(e.data?.lordships ?? 1);
      pol.push(`In ${Y(e.tick)} ${k === 1 ? "a lordship" : `${num(k)} lordships`} broke away from ${short(String(e.data?.from))} and proclaimed ${String(e.data?.realm).replace(/^Kingdom/, "the kingdom").replace(/^Second/, "the Second")}${nk !== undefined ? `, with ${n.name(nk)} as king` : ""}.`);
    }
    const coups = ofType("coup", a, b).filter((e) => e.data?.outcome === "killed");
    if (coups.length) pol.push(`${coups.length === 1 ? "One lord" : `${cap(num(coups.length))} lords`} fell to conspirators of ${coups.length === 1 ? "his" : "their"} own household${coups.length === 1 ? ` (${n.name(coups[0].participants.find((p) => p.role === "target")!.id)}, ${Y(coups[0].tick)})` : ""}.`);
    if (pol.length) paras.push(pol.join(" "));

    // ---- pestilence and hunger ----
    const ph: string[] = [];
    for (const e of plagues) {
      const k = plagueTowns(e);
      const died = h.events.filter((x) => x.type === "death" && x.data?.cause === "plague" && x.tick >= e.tick && x.tick <= e.tick + TICKS_PER_YEAR).length;
      ph.push(`${great.includes(e) ? "The pestilence" : "A plague"} broke out at ${n.place(e.place)} in ${Y(e.tick)} and followed the roads to ${num(k)} ${k === 1 ? "town" : "towns"}${died ? `; ${num(died)} people of note died of it` : ""}.`);
    }
    if (fam.length) {
      const worst = [...new Set(fam.map((e) => e.place))].map((p) => [p, fam.filter((e) => e.place === p).length] as [Id, number]).sort((x, y) => y[1] - x[1])[0];
      const perDecade = (fam.length * 10) / span;
      const OFTEN = [
        `Hunger was never far: some town went short almost every year, ${n.place(worst[0])} most often.`,
        `Bad harvests came year after year somewhere in the land; ${n.place(worst[0])}, with more mouths than fields, suffered most.`,
        `Famine was a common visitor, above all at ${n.place(worst[0])}.`,
      ];
      ph.push(perDecade >= 8 ? OFTEN[i % OFTEN.length] : perDecade >= 3 ? `There were bad harvests and famines here and there, worst at ${n.place(worst[0])}.` : `Famine was rare.`);
    }
    ph.push(Math.abs(dp) < 5 ? `The number of people hardly changed.` : dp > 0 ? `${plagues.length ? "For all that, the" : "The"} people grew in number, by about ${dp}%.` : `The land lost about ${-dp}% of its people.`);
    paras.push(ph.join(" "));

    // ---- the land: villages ----
    const vev = ofType("village", a, b);
    const founded = vev.filter((e) => e.data?.action === "founded");
    const deserted = vev.filter((e) => e.data?.action === "abandoned");
    if (founded.length || deserted.length) {
      const named = founded.filter((e) => e.participants.some((p) => p.role === "founder")).slice(0, 2);
      const causes = new Map<string, number>();
      for (const e of deserted) causes.set(String(e.data?.cause), (causes.get(String(e.data?.cause)) ?? 0) + 1);
      const top = [...causes].sort((x, y) => y[1] - x[1])[0];
      const WHY: Record<string, string> = { plague: "emptied by plague", famine: "given up after famine", war: "burned and not rebuilt", drift: "left as their people went back to the towns", "poor soil": "abandoned on poor soil", enclosure: "cleared by their lords for sheep" };
      let s = founded.length ? `Settlers cleared new land and founded ${num(founded.length)} ${founded.length === 1 ? "village" : "villages"}${named.length ? `, among them ${list(named.map((e) => `${n.village(Number(e.data?.villageId))} (founded by ${n.name(e.participants.find((p) => p.role === "founder")!.id)})`))}` : ""}.` : "";
      if (deserted.length) s += ` ${deserted.length === 1 ? "One village was" : `${cap(num(deserted.length))} villages were`} deserted${top && deserted.length > 1 ? `, ${top[1] === deserted.length ? (deserted.length === 2 ? "both" : "all") : "most of them"} ${WHY[top[0]] ?? top[0]}` : top ? `, ${WHY[top[0]] ?? top[0]}` : ""}.`;
      paras.push(s.trim());
    }

    // ---- wealth and the great families ----
    const ws: string[] = [];
    const d1 = Math.min(Math.floor((b - startY) / 10), h.settlements[0].prosperityByDecade.length - 1);
    const rich = [...h.settlements].sort((x, y) => (y.prosperityByDecade[d1] ?? 0) - (x.prosperityByDecade[d1] ?? 0))[0];
    ws.push(prevRich === rich.id ? `${n.place(rich.id)} remained the richest town.` : `${n.place(rich.id)} ${prevRich === null ? "was" : "became"} the richest town${rich.resources.length ? `, on ${list(rich.resources.slice(0, 2))}` : ""}${rich.trade > 0 ? " and trade" : ""}.`);
    prevRich = rich.id;
    const ennobled = ofType("ennoblement", a, b);
    const ruined = ofType("ruin", a, b).filter((e) => e.participants.some((p) => p.kind === "house"));
    if (ennobled.length) ws.push(`${ennobled.length === 1 ? "One family" : `${cap(num(ennobled.length))} families`} rose from trade into the nobility${ennobled.length <= 2 ? ` (${list(ennobled.map((e) => `the ${n.houseName(e.participants.find((p) => p.kind === "house")!.id)}`))})` : ""}${ruined.length ? `, while ${ruined.length === 1 ? "one house was" : `${num(ruined.length)} houses were`} ruined by debt` : ""}.`);
    const h0 = holdersAt(a);
    const h1 = holdersAt(b);
    const lost = [...h0].filter((x) => !h1.has(x)).length;
    if (h0.size) ws.push(`Of the ${num(h0.size)} families that held lordships in ${a}, ${lost === 0 ? "all still held them" : lost === h0.size ? "none still held one" : `${num(lost)} had lost them`} by ${b}.`);
    paras.push(ws.join(" "));

    // ---- peoples ----
    const changed = h.settlements.filter((s) => {
      const c0 = s.cultureByDecade[Math.floor((a - startY) / 10)];
      const c1 = s.cultureByDecade[Math.min(s.cultureByDecade.length - 1, Math.floor((b - startY) / 10))];
      return c0 !== undefined && c1 !== undefined && c0 !== c1;
    });
    if (changed.length && h.cultures.length > 1) {
      const c1 = (s: (typeof changed)[number]) => h.cultures[s.cultureByDecade[Math.min(s.cultureByDecade.length - 1, Math.floor((b - startY) / 10))]].adjective;
      paras.push(`Under lords of another people, ${changed.length === 1 ? "one town" : `${num(changed.length)} towns`} changed ${changed.length === 1 ? "its" : "their"} speech and customs${changed.length > 4 ? ", among them" : ":"} ${list(changed.slice(0, 4).map((s) => `${n.place(s.id)} became ${c1(s)}`))}.`);
    }

    // ---- what the chronicles remember ----
    const clean = (t: string) => {
      const s = t.replace(/\s*\([^)]*\)/g, "").replace(/, ended by marriage$/, "").trim();
      return s.replace(/^The /, "the ");
    };
    const mem = stories.filter((s) => s.from >= a && s.from <= b).sort((x, y) => y.score - x.score).slice(0, 3);
    const tales = h.legends.filter((l) => Y(l.versions[0].tick) >= a && Y(l.versions[0].tick) <= b);
    const memo: string[] = [];
    if (mem.length) memo.push(`The chronicles of these years remember above all ${list(mem.map((s) => `{{t:${s.id}|${clean(s.title)}}}`))}.`);
    if (tales.length) memo.push(`${tales.length === 1 ? "One tale was" : `${cap(num(tales.length))} tales were`} first told in these years.`);
    if (memo.length) paras.push(memo.join(" "));

    chapters.push({ title: `${ROMAN[i + 1] ?? i + 1}. ${title}`, from: a, to: b, paras: paras.filter((p) => p.trim()) });
  }
  // Same titles twice: number them.
  const seen = new Map<string, number>();
  for (const c of chapters) {
    const base = c.title.replace(/^[IVXL\d]+\. /, "");
    const k = (seen.get(base) ?? 0) + 1;
    seen.set(base, k);
    if (k > 1) c.title = c.title.replace(base, k === 2 ? `${base}, Again` : `${base} (${k})`);
  }

  // ---- epilogue ----
  const endRealms = realms
    .map((r) => ({ r, k: realmTowns(r.id, endY) }))
    .filter((x) => x.k > 0)
    .sort((p, q) => q.k - p.k);
  const biggest = [...h.settlements].sort((p, q) => (q.populationByDecade.at(-1) ?? 0) - (p.populationByDecade.at(-1) ?? 0))[0];
  const ruins = (h.villages ?? []).filter((v) => v.abandonedTick !== null).length;
  const landed0 = new Set(lordships.map((l) => h.figures[l.holders[0].figureId].houseId));
  const landed1 = new Set(lordships.map((l) => h.figures[l.holders[l.holders.length - 1].figureId].houseId));
  const kept = [...landed0].filter((x) => landed1.has(x)).length;
  const epilogue = [
    `By ${endY} the land was shared between ${num(endRealms.length)} kingdoms: ${list(endRealms.slice(0, 6).map((x) => {
      const k = rulerAt(x.r.id, endY);
      return `the ${realmLink(x.r.id)} (${x.k} towns${k !== null ? `, ${n.name(k)}` : ""})`;
    }))}${endRealms.length > 6 ? `, and ${num(endRealms.length - 6)} lesser realms` : ""}.`,
    `Some ${(Math.round(popAt(endY) / 1000) * 1000).toLocaleString("en-US")} souls lived on the land, ${pct(popAt(endY), popAt(startY)) >= 0 ? `${pct(popAt(endY), popAt(startY))}% more` : `${-pct(popAt(endY), popAt(startY))}% fewer`} than in ${startY}; ${n.place(biggest.id)} was the greatest town. Of the families that held lordships in ${startY}, ${kept === 0 ? "not one" : num(kept)} still held one. ${ruins ? `${num(ruins)} deserted villages lay in the fields, ` : ""}${num(h.legends.length)} tales were told by the fireside, and the record was full of names that history books forget.`,
  ];
  const abbeys = h.sites.filter((s) => s.kind === "abbey" || s.kind === "convent").length;
  const note = `A note on sources. This history follows the public record: the annals of ${abbeys ? `${num(abbeys)} abbeys and convents` : "the houses of God"}, royal charters, and the memory of great families. It knows what was said in its time — which is not always what happened. The lives of single men and women, the crimes that were never discovered and the children who were not their fathers' are told elsewhere in this Atlas.`;
  return { title: `A History of the Land, ${startY}–${endY}`, preface, chapters, epilogue, note };
}

export function bookMarkdown(b: Book): string {
  const out = [`# ${b.title}`, "", ...b.preface.flatMap((p) => [p, ""])];
  for (const c of b.chapters) out.push(`## ${c.title} (${c.from}–${c.to})`, "", ...c.paras.flatMap((p) => [p, ""]));
  out.push("## Epilogue", "", ...b.epilogue.flatMap((p) => [p, ""]), `*${b.note}*`, "");
  return out.join("\n");
}

export type { History };
