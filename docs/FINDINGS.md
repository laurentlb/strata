# Research findings

A lab notebook: what we tried, what we measured, what we learned. Newest
experiments at the bottom of each section; summary of lessons at the top.

Metrics come from `npm run eval` (8 seeds × 200 years) or `npm run sweep`
(4 seeds per variant) unless noted. Numbers are means across seeds.

## Lessons so far (summary)

1. **Plausible rates ≠ plausible society.** Every demographic rate can sit
   in its historical range while the population still explodes. Historical
   stability came from *feedback* (food, land), not from the rates themselves.
   → Always measure the aggregate (growth, plateau), never only the rates.
2. **The record must be regulated separately from the people.** Who is
   *notable* is a narrative choice, not a demographic one. Fading (leaving
   the record) + rising families give a stable, renewing cast.
3. **The size of the cast is set by the number of houses**, not by how fast
   people fade. Fading rate only changes *when* unanchored people leave;
   the equilibrium is "heads + heirs + spouses + minors" per house.
   The levers are house *supply* (rising families, cadet branches) vs.
   house *extinction*.
4. **Demography alone gives thin lives** (~6 recorded events per adult:
   birth, marriage, children, death). That is a genealogy, not a story.
   Drama systems are required for the archaeologist experience.

---

## E1 — Unregulated demography (2026-11-30)

Setup: 20 random settlements, 60 founding couples, monthly mortality by age,
marriage within the settlement, births with postpartum gap.

| variant | growth %/yr | pop 0 → 200y | notes |
|---|---|---|---|
| base | +2.25 | 320 → 28,000 | e0 32.8, infant 19.5%, 6.4 children/woman — all plausible |
| + 10% never marry, 4% sterile | +1.71 | 320 → 9,600 | 16/17 targets |

**Learned:** see lesson 1. Celibacy and sterility are realistic and help, but
do not regulate.

## E2 — Capacity + fading + rising families (2026-11-30)

Setup: procedural terrain (128×128, integer value noise, rivers), 30
settlements on fertile land, capacity from fertility within 3 cells,
background population with logistic growth (3%/yr), famine chance
∝ (pop/capacity)², plague spreading along routes. Houses have heads
(agnatic primogeniture). Figures not *anchored* (head, heir, their spouses,
head's mother, minors of anchored) may fade from age 18. Married younger sons
may found cadet branches. Rising families fill settlements below a target
of households per 1000 inhabitants.

Result: notables 583 → ~1,580 then **plateau** (CV over second half 5.7%);
houses ~290; 17% of founding houses survive 200 years (historical: ~25% of
noble lines fail per generation ⇒ ~13% over 7 generations). 19/20 targets.

### Sweeps (4 seeds each)

Fading rate (`houses.fadePctPerYear`):

| value | notables end | houses alive | founders surviving | sons as heirs |
|---|---|---|---|---|
| 5 | 1953 | 326 | 25% | 80% |
| 25 | 1660 | 342 | 17% | 85% |
| 100 | 1513 | 328 | 13% | 87% |

→ Weak effect on the cast size (lesson 3). Low fading keeps more brothers
around, so more successions go to brothers/nephews and more founder lines
survive (spare heirs). **Interesting trade-off:** spares make succession
more varied (= more stories: uncles, nephews), but cost cast size.

Cadet branches (`houses.cadetPct`): 0 → 60 grows houses 336 → 475 and
destabilizes the plateau (CV 10%). Keep low (10%).

Rising families (`houses.risePpmPerYear`): 0 → 143 houses, 673 notables;
100k → 342 / 1660; 300k → 372 / 1826. **The main lever on cast size.**
Even without risings, houses don't vanish: commoner grooms marrying notable
women found houses.

### Open issues noticed
- Men's first-marriage age 20.5 (target 21–30): men marry as soon as
  allowed. Real cause: younger sons waited for means. Will come naturally
  with wealth/status; not worth a hack.
- Events per adult ≈ 6 regardless of parameters (lesson 4).
