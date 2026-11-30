// Invariant checks over a History. Any violation is a bug in the simulation.

import { History, TICKS_PER_YEAR } from "../core/types";

export function checkHistory(h: History, maxReported = 20): string[] {
  const out: string[] = [];
  const fail = (msg: string) => {
    if (out.length < maxReported) out.push(msg);
    else if (out.length === maxReported) out.push("... (more violations truncated)");
  };
  const figs = h.figures;
  const end = h.meta.endTick;

  // Tables: ids equal indices.
  figs.forEach((f, i) => f.id !== i && fail(`figure index ${i} has id ${f.id}`));
  h.events.forEach((e, i) => e.id !== i && fail(`event index ${i} has id ${e.id}`));
  h.houses.forEach((x, i) => x.id !== i && fail(`house index ${i} has id ${x.id}`));
  h.settlements.forEach((x, i) => x.id !== i && fail(`settlement index ${i} has id ${x.id}`));

  // Events: chronological, causes point backwards, references valid.
  const table = { figure: figs.length, settlement: h.settlements.length, house: h.houses.length };
  for (const r of h.routes) if (r.a === r.b || r.a >= h.settlements.length || r.b >= h.settlements.length) fail(`route ${r.id} invalid`);
  let prevTick = -Infinity;
  for (const e of h.events) {
    if (e.tick < prevTick) fail(`event ${e.id} out of order (tick ${e.tick} < ${prevTick})`);
    prevTick = e.tick;
    if (e.tick < 0 || e.tick > end) fail(`event ${e.id} tick ${e.tick} outside [0, ${end}]`);
    if (e.place !== null && (e.place < 0 || e.place >= h.settlements.length)) fail(`event ${e.id} bad place ${e.place}`);
    for (const c of e.causes) {
      if (c < 0 || c >= e.id) fail(`event ${e.id} cause ${c} is not an earlier event`);
      else if (h.events[c].tick > e.tick) fail(`event ${e.id} caused by later event ${c}`);
    }
    for (const p of e.participants) {
      if (p.id < 0 || p.id >= table[p.kind]) fail(`event ${e.id} bad ${p.kind} participant ${p.id}`);
    }
  }

  // Figures.
  const birthEvents = new Set<number>();
  const deathEvents = new Map<number, number>();
  for (const e of h.events) {
    if (e.type === "birth") birthEvents.add(e.participants.find((p) => p.role === "child")!.id);
    if (e.type === "death") {
      const id = e.participants[0].id;
      if (deathEvents.has(id)) fail(`figure ${id} has two death events`);
      deathEvents.set(id, e.tick);
    }
  }
  for (const f of figs) {
    if (f.houseId < 0 || f.houseId >= h.houses.length) fail(`figure ${f.id} bad house ${f.houseId}`);
    if (f.deathTick !== null) {
      if (f.deathTick < f.birthTick) fail(`figure ${f.id} dies before birth`);
      if (f.deathCause === null) fail(`figure ${f.id} dead without cause`);
      if (deathEvents.get(f.id) !== f.deathTick) fail(`figure ${f.id} death event missing or mismatched`);
    } else if (deathEvents.has(f.id)) fail(`figure ${f.id} has a death event but is alive`);
    if ((end - f.birthTick) / TICKS_PER_YEAR > 110 && f.deathTick === null && f.fadeTick === null) fail(`figure ${f.id} older than 110`);
    if (f.fadeTick !== null && f.deathTick !== null) fail(`figure ${f.id} both faded and dead`);
    if (f.origin === "born" && !birthEvents.has(f.id)) fail(`born figure ${f.id} has no birth event`);
    if (f.origin !== "born" && birthEvents.has(f.id)) fail(`${f.origin} figure ${f.id} has a birth event`);

    for (const [role, pid] of [["father", f.fatherId], ["mother", f.motherId]] as const) {
      if (pid === null) continue;
      if (pid >= f.id) fail(`figure ${f.id} ${role} ${pid} has a higher id`);
      const p = figs[pid];
      if (!p) continue;
      if (!p.childIds.includes(f.id)) fail(`figure ${f.id} missing from ${role}'s children`);
      const ageAtBirth = (f.birthTick - p.birthTick) / TICKS_PER_YEAR;
      if (ageAtBirth < 12 || ageAtBirth > (role === "mother" ? 55 : 80))
        fail(`figure ${f.id}: ${role} aged ${ageAtBirth.toFixed(1)} at birth`);
      const limit = role === "mother" ? f.birthTick : f.birthTick - 9;
      if (p.deathTick !== null && p.deathTick < limit) fail(`figure ${f.id}: ${role} dead before birth/conception`);
      if (p.fadeTick !== null && p.fadeTick < f.birthTick && f.origin === "born") fail(`figure ${f.id}: ${role} faded before birth`);
      if (p.sex !== (role === "mother" ? "F" : "M")) fail(`figure ${f.id}: ${role} has wrong sex`);
    }
    for (const sp of f.spouseIds) {
      if (!figs[sp]?.spouseIds.includes(f.id)) fail(`figure ${f.id} spouse ${sp} not symmetric`);
      if (figs[sp]?.sex === f.sex) fail(`figure ${f.id} married same sex (not modeled yet)`);
    }
  }

  // Marriages: no bigamy, no marriage of close kin (parents/siblings), both alive.
  const currentSpouse = new Map<number, number>();
  const deathTick = (id: number) => figs[id].deathTick ?? figs[id].fadeTick ?? Infinity; // leaving the record
  for (const e of h.events) {
    if (e.type !== "marriage") continue;
    const [a, b] = e.participants.map((p) => p.id);
    for (const x of [a, b]) {
      if (deathTick(x) < e.tick) fail(`marriage ${e.id}: figure ${x} already dead`);
      const prev = currentSpouse.get(x);
      if (prev !== undefined && deathTick(prev) > e.tick && deathTick(x) > e.tick)
        fail(`marriage ${e.id}: figure ${x} still married to living ${prev}`);
    }
    for (const x of [a, b]) {
      const prev = currentSpouse.get(x);
      if (prev !== undefined && figs[prev].deathTick !== null && e.tick - figs[prev].deathTick! < 12 && e.tick > 0)
        fail(`marriage ${e.id}: figure ${x} remarried within a year of being widowed`);
    }
    currentSpouse.set(a, b);
    currentSpouse.set(b, a);
    const fa = figs[a];
    const fb = figs[b];
    const parentsA = [fa.fatherId, fa.motherId].filter((x) => x !== null);
    const parentsB = [fb.fatherId, fb.motherId].filter((x) => x !== null);
    if (parentsA.includes(b) || parentsB.includes(a)) fail(`marriage ${e.id}: parent and child`);
    if (parentsA.some((p) => parentsB.includes(p))) fail(`marriage ${e.id}: siblings`);
  }
  // Hidden fathers and burials.
  for (const f of figs) {
    if (f.biologicalFatherId !== null) {
      const bf = figs[f.biologicalFatherId];
      if (!bf || bf.sex !== "M") fail(`figure ${f.id} bad biological father`);
      else if (bf.deathTick !== null && bf.deathTick < f.birthTick - 9) fail(`figure ${f.id}: biological father dead before conception`);
    }
    if (f.burialSiteId !== null) {
      const site = h.sites[f.burialSiteId];
      if (!site || !site.burials.some((b) => b.figureId === f.id)) fail(`figure ${f.id} burial site mismatch`);
      if (f.deathTick === null) fail(`figure ${f.id} buried but not dead`);
    }
  }
  for (const site of h.sites) {
    if (site.settlementId < 0 || site.settlementId >= h.settlements.length) fail(`site ${site.id} bad settlement`);
    for (const b of site.burials) if (b.tick < site.foundedTick) fail(`site ${site.id}: burial before foundation`);
  }
  for (const l of h.legends ?? []) {
    if (l.subjectKind === "figure" && !figs[l.subjectId]) fail(`legend ${l.id} bad subject`);
    if (l.subjectKind === "event" && !h.events[l.subjectId]) fail(`legend ${l.id} bad subject event`);
    for (let i = 1; i < l.versions.length; i++) if (l.versions[i].tick < l.versions[i - 1].tick) fail(`legend ${l.id} versions out of order`);
  }
  for (const f of figs) if (f.culture < 0 || f.culture >= (h.cultures ?? []).length) fail(`figure ${f.id} bad culture ${f.culture}`);
  // Artifacts: owners in time order; a held artifact's holder exists; buried ones lie in a real site.
  for (const a of h.artifacts ?? []) {
    for (let i = 1; i < a.owners.length; i++) if (a.owners[i].tick < a.owners[i - 1].tick) fail(`artifact ${a.id} owners out of order`);
    if (a.fate.kind === "held" && !figs[a.fate.figureId]) fail(`artifact ${a.id} held by unknown figure`);
    if (a.fate.kind === "held" && figs[a.fate.figureId].deathTick !== null && figs[a.fate.figureId].deathTick! < end && !["crown", "seal"].includes(a.kind))
      fail(`artifact ${a.id} still held by the dead figure ${a.fate.figureId}`);
    if ((a.fate.kind === "buried" || a.fate.kind === "treasury") && !h.sites[a.fate.siteId]) fail(`artifact ${a.id} in unknown site`);
  }
  // Houses: heads are male members, in chronological order, alive when they take over.
  for (const house of h.houses) {
    let prev = -Infinity;
    for (const hd of house.heads) {
      const f = figs[hd.figureId];
      if (hd.fromTick < prev) fail(`house ${house.id} heads out of order`);
      prev = hd.fromTick;
      if (f.sex !== "M") fail(`house ${house.id} head ${f.id} not male`);
      if (f.deathTick !== null && f.deathTick < hd.fromTick) fail(`house ${house.id} head ${f.id} dead before taking over`);
    }
  }
  return out;
}
