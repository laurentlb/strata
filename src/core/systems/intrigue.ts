// Intrigue: secrets as currency, and conspiracies.
//
// Secrets: every hidden act (secret murder, affair, secret parentage, theft)
// is known at first only to those involved. Witnesses and gossip spread it.
// A greedy, dishonest knower blackmails the culprit (who may silence him); a
// knower with a grudge, or an honest and pious one, reveals it; the dying
// confess. Revelations have consequences: vengeance for a murder, a disputed
// succession for a secret bastard, a husband's grudge, a theft avenged.
//
// Conspiracies: an ambitious, dishonest leader gathers accomplices (people
// with grudges against the target, the target's rivals, his own friends and
// kin) and waits for an occasion (a feast, the hunting season). Each
// accomplice adds strength — and risk: someone may inform.

import { Id, TICKS_PER_YEAR, Tick } from "../types";
import { World } from "../world";
import { addWealth, householdOf } from "./economy";
import { avengers, grudgeFromKilling, killBy, punish, successorExcluding } from "./drama";
import { die } from "./demography";
import { relation, successor } from "./houses";
import { holderOf, realmOf, setTitleHolder } from "./titles";

export type SecretKind = "murder" | "affair" | "parentage" | "theft";

interface Secret {
  id: number;
  kind: SecretKind;
  culprit: Id; // the murderer, the lover, the real father, the thief
  victim: Id; // the murdered, the betrayed husband, the child, the robbed
  accomplice: Id | null; // the unfaithful wife, the mother
  eventId: Id; // the hidden act
  knowers: Set<Id>;
  revealed: boolean;
  blackmailer: Id | null;
}

interface Conspiracy {
  eventId: Id;
  leader: Id;
  target: Id;
  members: Id[];
  strikeTick: Tick;
  titleId: Id | null;
  motive: string;
}

const secretsOf: WeakMap<World, Secret[]> = new WeakMap();
const plotsOf: WeakMap<World, Conspiracy[]> = new WeakMap();
const secrets = (w: World) => secretsOf.get(w) ?? (secretsOf.set(w, []), secretsOf.get(w)!);
const plots = (w: World) => plotsOf.get(w) ?? (plotsOf.set(w, []), plotsOf.get(w)!);

/** Register a hidden act. Those who took part know; sometimes a servant saw. */
export function addSecret(w: World, tick: Tick, kind: SecretKind, culprit: Id, victim: Id, accomplice: Id | null, eventId: Id): void {
  const s: Secret = { id: secrets(w).length, kind, culprit, victim, accomplice, eventId, knowers: new Set([culprit]), revealed: false, blackmailer: null };
  if (accomplice !== null) s.knowers.add(accomplice);
  secrets(w).push(s);
  const rng = w.rng("secret-witness");
  if (rng.int(100) < 40) {
    const sid = w.state[culprit].settlementId;
    const pool = w.active.filter((x) => x !== culprit && x !== victim && x !== accomplice && w.isActive(x) && w.state[x].settlementId === sid && w.ageYears(w.figures[x], tick) >= 16);
    if (pool.length) learn(w, tick, s, rng.pick(pool), "saw it with their own eyes");
  }
}

/** Mark a secret as public (it came out by other means: an accusation, a discovered affair). */
export function secretOut(w: World, eventId: Id): void {
  for (const s of secrets(w)) if (s.eventId === eventId) s.revealed = true;
}

function learn(w: World, tick: Tick, s: Secret, who: Id, how: string): void {
  if (s.knowers.has(who) || !w.isActive(who)) return;
  s.knowers.add(who);
  w.addEvent({
    tick,
    type: "discovery",
    place: w.state[who].settlementId,
    participants: [
      { kind: "figure", id: who, role: "knower" },
      { kind: "figure", id: s.culprit, role: "culprit" },
      { kind: "figure", id: s.victim, role: "victim" },
    ],
    causes: [s.eventId],
    data: { kind: s.kind, how, secret: 1 },
  });
}

/** The secret comes out: consequences depend on what it was. */
function reveal(w: World, tick: Tick, s: Secret, revealer: Id, how: "revelation" | "confession"): void {
  if (s.revealed) return;
  s.revealed = true;
  const ev = w.addEvent({
    tick,
    type: how,
    place: w.state[revealer]?.settlementId ?? null,
    participants: [
      { kind: "figure", id: revealer, role: how === "confession" ? "penitent" : "revealer" },
      { kind: "figure", id: s.culprit, role: "culprit" },
      { kind: "figure", id: s.victim, role: "victim" },
      ...(s.accomplice !== null ? [{ kind: "figure" as const, id: s.accomplice, role: "accomplice" }] : []),
    ],
    causes: [s.eventId],
    data: { kind: s.kind },
  });
  w.markDrama(tick, revealer, s.culprit, s.victim);
  if (!w.isActive(s.culprit)) return; // the truth, too late for vengeance
  switch (s.kind) {
    case "murder":
      grudgeFromKilling(w, tick, s.victim, s.culprit, ev.id);
      break;
    case "affair": {
      const husband = s.victim;
      if (w.isActive(husband)) w.addGrudge(husband, { target: s.culprit, causeEventId: ev.id, sinceTick: tick, victim: null });
      break;
    }
    case "theft":
      if (w.isActive(s.victim)) w.addGrudge(s.victim, { target: s.culprit, causeEventId: ev.id, sinceTick: tick, victim: null });
      break;
    case "parentage":
      challenge(w, tick, s.victim, ev.id);
      break;
  }
}

/** A secret bastard holds or will hold a title: the next true-born heir disputes it. */
function challenge(w: World, tick: Tick, child: Id, causeEventId: Id): void {
  if (!w.isActive(child)) return;
  const father = w.figures[child].fatherId;
  if (father === null) return;
  const titles = (w.titlesOf.get(child) ?? []).slice();
  const holderIsFather = father !== null && w.isActive(father) ? (w.titlesOf.get(father) ?? []) : [];
  // The rival claimant: the next heir of the house if the bastard is set aside.
  const root = titles.length ? child : father;
  const claimant = successorExcluding(w, root, [root, child]);
  if (claimant === null || !w.isActive(claimant) || claimant === child) return;
  const rng = w.rng("challenge");
  const cl = w.figures[claimant].traits;
  w.addGrudge(claimant, { target: child, causeEventId, sinceTick: tick, victim: null });
  const set = titles.length > 0 && rng.int(200) < 60 + cl.ambition + cl.boldness;
  const ev = w.addEvent({
    tick,
    type: "challenge",
    place: w.state[claimant].settlementId,
    participants: [
      { kind: "figure", id: claimant, role: "claimant" },
      { kind: "figure", id: child, role: "challenged" },
    ],
    causes: [causeEventId],
    data: { outcome: set ? "set aside" : titles.length ? "upheld" : "disputed", title: titles.length ? w.titles[titles[0]].name : holderIsFather.length ? w.titles[holderIsFather[0]].name : "" },
  });
  w.markDrama(tick, claimant, child);
  if (set) for (const t of titles) setTitleHolder(w, t, claimant, tick, "usurpation");
  if (set) w.addGrudge(child, { target: claimant, causeEventId: ev.id, sinceTick: tick, victim: null });
}

/** When someone dies naturally knowing a secret, they may confess it. */
export function deathbed(w: World, tick: Tick, dead: Id, cause: string): void {
  if (["murdered", "slain", "executed", "battle"].includes(cause)) return;
  const rng = w.rng("deathbed");
  const f = w.figures[dead];
  for (const s of secrets(w)) {
    if (s.revealed || !s.knowers.has(dead)) continue;
    const isCulprit = s.culprit === dead || s.accomplice === dead;
    const chance = (isCulprit ? 8 : 4) + Math.max(0, Math.trunc(f.traits.piety / 10));
    if (rng.int(100) < chance) reveal(w, tick, s, dead, "confession");
  }
}

export function yearlyIntrigue(w: World, tick: Tick): void {
  if (tick % TICKS_PER_YEAR !== 0) return;
  const rng = w.rng("intrigue");
  for (const s of secrets(w)) {
    if (s.revealed) continue;
    for (const k of [...s.knowers]) {
      if (!w.isActive(k)) continue;
      const kt = w.figures[k].traits;
      const involved = k === s.culprit || k === s.accomplice;
      if (involved) continue;
      // Gossip: a word to a spouse or friend.
      if (rng.int(100) < 10) {
        const ears = [w.state[k].spouseId, ...w.friendsOf(k)].filter((x): x is Id => x !== null && w.isActive(x));
        if (ears.length) learn(w, tick, s, rng.pick(ears), `heard it from ${w.figures[k].givenName}`);
      }
      if (!w.isActive(s.culprit)) continue;
      // Blackmail: the greedy and dishonest sell their silence.
      if (s.blackmailer === null && kt.greed > 30 && kt.honesty < 0 && rng.int(100) < 15) {
        s.blackmailer = k;
        w.addEvent({
          tick,
          type: "blackmail",
          place: w.state[k].settlementId,
          participants: [
            { kind: "figure", id: k, role: "blackmailer" },
            { kind: "figure", id: s.culprit, role: "victim" },
          ],
          causes: [s.eventId],
          data: { kind: s.kind, secret: 1 },
        });
        w.markDrama(tick, k, s.culprit);
        continue;
      }
      // Revelation: a grudge, or a conscience.
      const grudge = (w.grudges.get(k) ?? []).some((g) => g.target === s.culprit);
      if ((grudge && rng.int(100) < 30) || (kt.honesty > 50 && kt.piety > 30 && rng.int(100) < 10)) {
        reveal(w, tick, s, k, "revelation");
        break;
      }
    }
    // Ongoing blackmail: the culprit pays, or silences the blackmailer.
    if (!s.revealed && s.blackmailer !== null) {
      const b = s.blackmailer;
      if (!w.isActive(b) || !w.isActive(s.culprit)) {
        s.blackmailer = null;
        continue;
      }
      const ct = w.figures[s.culprit].traits;
      if (ct.boldness > 20 && ct.honesty < 0 && rng.int(100) < 20) {
        const ev = w.addEvent({
          tick,
          type: "murder",
          place: w.state[b].settlementId,
          participants: [
            { kind: "figure", id: s.culprit, role: "murderer" },
            { kind: "figure", id: b, role: "victim" },
          ],
          causes: [s.eventId],
          data: { motive: "to silence a blackmailer", secret: 1, method: "a fall on the stairs" },
        });
        killBy(w, tick, b, s.culprit, "murdered", ev.id, { apparent: "a fall on the stairs" });
        addSecret(w, tick, "murder", s.culprit, b, null, ev.id);
        s.blackmailer = null;
      } else {
        const purse = Math.max(0, w.wealth.get(householdOf(w, s.culprit)) ?? 0);
        const pay = Math.min(200, Math.trunc(purse / 10));
        addWealth(w, householdOf(w, s.culprit), -pay);
        addWealth(w, householdOf(w, b), pay);
        if (w.figures[s.culprit].traits.vengefulness > 30) w.addGrudge(s.culprit, { target: b, causeEventId: s.eventId, sinceTick: tick, victim: null });
      }
    }
  }
  conspiracies(w, tick);
}

// ---- conspiracies ----

const OCCASIONS: [number, string][] = [
  [3, "at the Easter feast"],
  [8, "on a hunt"],
  [11, "at the Christmas court"],
  [5, "on the road"],
];

function conspiracies(w: World, tick: Tick): void {
  const rng = w.rng("conspiracy");
  // New conspiracies.
  for (const id of w.active) {
    const f = w.figures[id];
    if (!w.isActive(id) || w.ageYears(f, tick) < 18 || f.traits.ambition < 45 || f.traits.honesty > -10) continue;
    if (plots(w).some((p) => p.leader === id)) continue;
    if (rng.int(1000) >= 60) continue;
    let target: Id | null = null;
    let titleId: Id | null = null;
    let motive = "";
    // A title one stands next in line for…
    for (const t of w.titles) {
      const holder = holderOf(w, t.id);
      if (holder === null || holder === id || w.figures[holder].houseId !== f.houseId) continue;
      if (successor(w, holder, holder) === id) {
        target = holder;
        titleId = t.id;
        motive = `the ${t.name}`;
        break;
      }
    }
    // …or a hated lord or king, or a rival who holds land.
    if (target === null) {
      const g = (w.grudges.get(id) ?? []).find((x) => w.isActive(x.target) && (w.titlesOf.get(x.target) ?? []).length > 0);
      if (g) {
        target = g.target;
        motive = "vengeance";
      }
    }
    if (target === null) {
      for (const key of w.rivalries.keys()) {
        const [a, b] = key.split(":").map(Number);
        const other = a === id ? b : b === id ? a : null;
        if (other !== null && w.isActive(other) && (w.titlesOf.get(other) ?? []).length > 0) {
          target = other;
          motive = "rivalry";
          break;
        }
      }
    }
    if (target === null) continue;
    const month = rng.pick(OCCASIONS)[0];
    const strike = tick + rng.range(1, 3) * TICKS_PER_YEAR + month;
    const ev = w.addEvent({
      tick,
      type: "conspiracy",
      place: w.state[id].settlementId,
      participants: [
        { kind: "figure", id, role: "leader" },
        { kind: "figure", id: target, role: "target" },
      ],
      causes: [],
      data: { stage: "formed", motive, secret: 1 },
    });
    w.markDrama(tick, id, target);
    plots(w).push({ eventId: ev.id, leader: id, target, members: [id], strikeTick: strike, titleId, motive });
  }
  // Ongoing conspiracies: recruit, risk exposure, strike.
  for (const p of plots(w).slice()) {
    if (!w.isActive(p.leader) || !w.isActive(p.target)) {
      plots(w).splice(plots(w).indexOf(p), 1);
      continue;
    }
    // Recruit up to two a year.
    const candidates = new Set<Id>();
    for (const [h, list] of w.grudges) if (list.some((g) => g.target === p.target)) candidates.add(h);
    for (const key of w.rivalries.keys()) {
      const [a, b] = key.split(":").map(Number);
      if (a === p.target) candidates.add(b);
      if (b === p.target) candidates.add(a);
    }
    for (const fr of w.friendsOf(p.leader)) candidates.add(fr);
    const pool = [...candidates].filter((c) => c !== p.target && !p.members.includes(c) && w.isActive(c) && w.ageYears(w.figures[c], tick) >= 16).sort((a, b) => a - b);
    for (let k = 0; k < 2 && pool.length; k++) {
      const c = pool.splice(rng.int(pool.length), 1)[0];
      const ct = w.figures[c].traits;
      const hates = (w.grudges.get(c) ?? []).some((g) => g.target === p.target);
      const loyal = w.friendsOf(p.target).includes(c) || w.figures[c].houseId === w.figures[p.target].houseId;
      if (!loyal && (hates || ct.honesty < 20) && rng.int(100) < 60) {
        p.members.push(c);
        w.markDrama(tick, c);
      } else if ((loyal || ct.honesty > 30) && rng.int(100) < 50) {
        expose(w, tick, p, c);
        break;
      }
    }
    if (!plots(w).includes(p)) continue;
    // Every accomplice is a mouth that might talk.
    if (rng.int(100) < 4 * (p.members.length - 1)) {
      const talker = p.members[1 + rng.int(p.members.length - 1)];
      expose(w, tick, p, talker);
      continue;
    }
    if (tick + TICKS_PER_YEAR > p.strikeTick) pendingStrikes(w).push(p);
  }
}

const strikesOf: WeakMap<World, Conspiracy[]> = new WeakMap();
const pendingStrikes = (w: World) => strikesOf.get(w) ?? (strikesOf.set(w, []), strikesOf.get(w)!);

/** Monthly: conspiracies whose occasion has come strike. */
export function monthlyIntrigue(w: World, tick: Tick): void {
  const due = pendingStrikes(w).filter((p) => p.strikeTick <= tick);
  if (!due.length) return;
  strikesOf.set(w, pendingStrikes(w).filter((p) => p.strikeTick > tick));
  for (const p of due) if (plots(w).includes(p)) strike(w, tick, p);
}

function strike(w: World, tick: Tick, p: Conspiracy): void {
  plots(w).splice(plots(w).indexOf(p), 1);
  if (!w.isActive(p.leader) || !w.isActive(p.target)) return;
  const rng = w.rng("coup");
  const month = ((tick % 12) + 12) % 12;
  const occasion = OCCASIONS.find(([m]) => m === month)?.[1] ?? "by night";
  const success = rng.int(100) < Math.min(85, 40 + 10 * (p.members.length - 1));
  const ev = w.addEvent({
    tick,
    type: "coup",
    place: w.state[p.target].settlementId,
    participants: [
      { kind: "figure", id: p.leader, role: "leader" },
      ...p.members.slice(1).map((m) => ({ kind: "figure" as const, id: m, role: "conspirator" })),
      { kind: "figure", id: p.target, role: "target" },
    ],
    causes: [p.eventId],
    data: { outcome: success ? "killed" : "failed", occasion, motive: p.motive, conspirators: p.members.length },
  });
  w.markDrama(tick, ...p.members, p.target);
  if (success) {
    const deathId = killBy(w, tick, p.target, p.leader, "slain", ev.id, { by: "conspirators" });
    if (deathId !== null) grudgeFromKilling(w, tick, p.target, p.leader, deathId);
    // If the title did not come to the leader by blood, he seizes it.
    if (p.titleId !== null && holderOf(w, p.titleId) !== p.leader && w.isActive(p.leader)) setTitleHolder(w, p.titleId, p.leader, tick, "usurpation");
  } else {
    // The target survives and strikes back.
    for (const m of p.members) if (w.isActive(m)) punish(w, tick, m, ev.id, w.state[p.target].settlementId);
  }
}

function expose(w: World, tick: Tick, p: Conspiracy, informer: Id): void {
  plots(w).splice(plots(w).indexOf(p), 1);
  const ev = w.addEvent({
    tick,
    type: "conspiracy",
    place: w.state[p.target].settlementId,
    participants: [
      { kind: "figure", id: p.leader, role: "leader" },
      ...p.members.slice(1).filter((m) => m !== informer).map((m) => ({ kind: "figure" as const, id: m, role: "conspirator" })),
      { kind: "figure", id: p.target, role: "target" },
      { kind: "figure", id: informer, role: "informer" },
    ],
    causes: [p.eventId],
    data: { stage: "exposed", motive: p.motive },
  });
  w.markDrama(tick, informer, p.target, ...p.members);
  // The informer is rewarded; the conspirators pay.
  addWealth(w, householdOf(w, informer), 60);
  if (!w.friendsOf(p.target).includes(informer) && informer !== p.target) w.addFriendship(p.target, informer, ev.id);
  for (const m of p.members) if (m !== informer && w.isActive(m)) {
    w.addGrudge(m, { target: informer, causeEventId: ev.id, sinceTick: tick, victim: null });
    punish(w, tick, m, ev.id, w.state[p.target].settlementId);
  }
}

export { avengers, relation, realmOf, die };
