// Goals: what people wanted. A ledger kept from the state of the world each
// year — grudges (vengeance, a score to settle), plots (seizing a title, or
// joining one), blackmail (extorting, or wanting to be rid of the
// blackmailer), a lost love still longed for — with when each began, when
// it ended and how: achieved, failed, betrayed, the target died first, the
// holder died first, laid to rest by a peace, given up. A goal can rest on a
// lie: a wrong accusation, a twisted rumour.

import { Goal, GoalKind, Id, TICKS_PER_YEAR, Tick, WorldEvent } from "../types";
import { World } from "../world";
import { activeBlackmail, activePlots } from "./intrigue";

interface Open {
  goal: Goal;
  seen: boolean;
}

const ledgers: WeakMap<World, { open: Map<string, Open>; done: Goal[] }> = new WeakMap();
function ledger(w: World) {
  let l = ledgers.get(w);
  if (!l) ledgers.set(w, (l = { open: new Map(), done: [] }));
  return l;
}

export function yearlyGoals(w: World, tick: Tick): void {
  if (tick % TICKS_PER_YEAR !== 0) return;
  const l = ledger(w);
  for (const o of l.open.values()) o.seen = false;
  const want = (holder: Id, kind: GoalKind, target: Id, extra: Partial<Goal> = {}) => {
    if (!w.isActive(holder)) return;
    const key = `${holder}:${kind}:${target}:${extra.victim ?? ""}`;
    const o = l.open.get(key);
    if (o) {
      o.seen = true;
      return;
    }
    l.open.set(key, {
      seen: true,
      goal: {
        id: -1,
        holder,
        kind,
        target,
        victim: null,
        titleId: null,
        since: tick,
        until: null,
        outcome: "ongoing",
        causeEventId: null,
        mistaken: false,
        secret: false,
        ...extra,
      },
    });
  };
  for (const [holder, list] of w.grudges)
    for (const g of list) {
      const cause = w.events[g.causeEventId];
      const mistaken = (cause?.type === "accusation" && !cause.data?.true) || (cause?.type === "discovery" && !!cause.data?.false);
      want(holder, g.victim !== null ? "avenge" : "score", g.target, { victim: g.victim, causeEventId: g.causeEventId, mistaken, since: Math.min(tick, g.sinceTick) });
    }
  for (const p of activePlots(w)) {
    want(p.leader, "seize", p.target, { titleId: p.titleId, causeEventId: p.eventId, secret: true });
    for (const m of p.members) if (m !== p.leader) want(m, "conspire", p.target, { titleId: p.titleId, causeEventId: p.eventId, secret: true });
  }
  for (const b of activeBlackmail(w)) {
    want(b.blackmailer, "extort", b.culprit, { causeEventId: b.eventId, secret: true });
    want(b.culprit, "silence", b.blackmailer, { causeEventId: b.eventId, secret: true });
  }
  for (const [holder, f] of w.oldFlames) {
    if (!w.isActive(holder) || !w.isActive(f.partner)) continue;
    if (w.state[holder].spouseId === f.partner) continue;
    want(holder, "longing", f.partner, { causeEventId: f.eventId, secret: true });
  }
  for (const [key, o] of [...l.open]) {
    if (o.seen) continue;
    close(w, o.goal, tick);
    l.done.push(o.goal);
    l.open.delete(key);
  }
}

/** At the end of the history: everything, closed and open, in order. */
export function exportGoals(w: World): Goal[] {
  const l = ledger(w);
  const all = [...l.done, ...[...l.open.values()].map((o) => o.goal)];
  all.sort((a, b) => a.since - b.since || a.holder - b.holder || a.target - b.target);
  all.forEach((g, i) => (g.id = i));
  return all;
}

function close(w: World, g: Goal, tick: Tick): void {
  g.until = tick;
  const evs = (w.eventsByFigure.get(g.holder) ?? []).map((id) => w.events[id]).filter((e) => e.tick >= g.since && e.tick <= tick);
  const role = (e: WorldEvent, r: string) => e.participants.find((p) => p.role === r && p.kind === "figure")?.id;
  const holderGone = !w.isActive(g.holder);
  const targetGone = !w.isActive(g.target);
  switch (g.kind) {
    case "avenge":
    case "score": {
      const won = evs.some(
        (e) =>
          (e.type === "vengeance" && role(e, "avenger") === g.holder && role(e, "target") === g.target && e.data?.outcome === "killed") ||
          (e.type === "duel" && e.data?.fatal && role(e, "winner") === g.holder && role(e, "loser") === g.target) ||
          (e.type === "murder" && role(e, "murderer") === g.holder && role(e, "victim") === g.target) ||
          (e.type === "coup" && role(e, "leader") === g.holder && role(e, "target") === g.target && e.data?.outcome === "killed") ||
          (e.type === "challenge" && role(e, "claimant") === g.holder && e.data?.outcome === "set aside"),
      );
      if (won) g.outcome = "achieved";
      else if (holderGone) g.outcome = "died first";
      else if (targetGone) g.outcome = "target died";
      else if (evs.some((e) => e.type === "reconciliation" && e.tick >= tick - TICKS_PER_YEAR)) g.outcome = "peace";
      else g.outcome = "gave up";
      break;
    }
    case "seize":
    case "conspire": {
      const coup = evs.find((e) => e.type === "coup" && role(e, "target") === g.target);
      const exposed = evs.find((e) => e.type === "conspiracy" && e.data?.stage !== "formed" && role(e, "target") === g.target);
      if (coup) g.outcome = coup.data?.outcome === "killed" ? "achieved" : "failed";
      else if (exposed) g.outcome = role(exposed, "informer") === g.holder ? "betrayed" : "exposed";
      else if (holderGone) g.outcome = "died first";
      else if (targetGone) g.outcome = "target died";
      else g.outcome = "gave up";
      break;
    }
    case "extort":
    case "silence": {
      if (g.kind === "silence" && evs.some((e) => e.type === "murder" && role(e, "murderer") === g.holder && role(e, "victim") === g.target)) g.outcome = "achieved";
      else if (g.kind === "extort" && holderGone && w.figures[g.holder].deathCause === "murdered") g.outcome = "failed";
      else if (holderGone) g.outcome = "died first";
      else if (targetGone) g.outcome = g.kind === "silence" ? "achieved" : "target died";
      else g.outcome = "exposed";
      break;
    }
    case "longing":
      if (!holderGone && w.state[g.holder].spouseId === g.target) g.outcome = "achieved";
      else if (holderGone) g.outcome = "died first";
      else if (targetGone) g.outcome = "lost";
      else g.outcome = "gave up";
      break;
  }
}
