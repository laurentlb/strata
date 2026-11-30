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
5. **Rivalry is the seed of personal drama.** Of all levers (war, plots,
   vengefulness, rivalry), raising the rivalry rate gave the most stories
   per unit of violence: it feeds duels, plots and feuds, and doubles
   multi-generational chains. War adds deaths but few *personal* stories.
6. **Belief ≠ truth is the best story engine.** Secret murder → false
   accusation → vengeance on an innocent → feud produces the most striking
   stories ("tragic misunderstanding"), and gives the archaeologist a reason
   to dig: the public record is wrong, the truth is recoverable.
7. **Grudges need carriers.** 40% of grudges were held by widows and minors
   who never act. Letting mothers pass grudges to grown sons (and grudges
   pass to heirs) turned single killings into multi-generation feuds — and
   produced unplanned, credible twists (stepsons avenging stepfathers).
8. **Every path to an action must share the same rules.** Twice, a side
   path (reconciliation marriages) bypassed checks of the main path (kinship,
   mourning). Invariants caught both. Lesson: one `canMarry()`, one source
   of truth per rule; keep adding invariants.
9. **Reading beats metrics for quality.** The metrics said "26/27 OK";
   reading biographies revealed same-month remarriages, repetitive battle
   lists and dull "tried and failed" sequences. Each fix was small. The
   reading loop (`inspect --bio`, `stories`) is as important as `eval`.
10. **Good narration compresses.** Merging repeated failures ("after three
   failed attempts…"), keeping only the first acquisition of a title in
   dynastic stories, numbering battles: the same events read far better.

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
- (Resolved in E3: younger sons now wait until 25; eldest sons marry early.) Men's first-marriage age was 20.5 (target 21–30): men married as soon as
  allowed. Real cause: younger sons waited for means. Will come naturally
  with wealth/status; not worth a hack.
- Events per adult ≈ 6 regardless of parameters (lesson 4).

## E3 — Drama v1 (2026-11-30)

Added: inherited personality traits (6 axes); lordships (one per
settlement) and realms (≈1 per 10 settlements, capitals by farthest-point
sampling); title succession (agnatic → female line → royal grant /
election) with usurpation when the heir is weak; rivalries, duels, murder
plots (for titles or against rivals; 60% secret, passed off as illness or
accident); accusations after secret murders (40% true); grudges (inherited,
passed from mothers to grown sons); vengeance; blood feuds (2nd killing
between two houses); reconciliation marriages; execution or exile of
discovered murderers; wars between realms with numbered battles and
conquests. Story-based anchoring: figures involved in drama stay in the
record 15 years.

Drama-intensity sweep (4 seeds, 200y):

| variant | violent ♂ deaths | adults in drama | generational chains | feuds | murders |
|---|---|---|---|---|---|
| base | 8.7% | 12.7% | 22 | 15 | 5 |
| war ×2 | 13.3% | 14.5% | 22 | 15 | 9 |
| rivalry ×3 | 13.0% | 18.7% | 49 | 34 | 23 |
| plots ×3 | 9.9% | 13.1% | 16 | 18 | 20 |
| vengeful (×2.5, 90% inherit) | 9.1% | 12.0% | 24 | 23 | 9 |
| all | 18.4% | 20.2% | 48 | 35 | 40 |

→ Lesson 5. Adopted rivalry ×3 and a moderate war increase.

Bugs found by invariants while sweeping: reconciliation marriage between
half-siblings (mother had remarried into the enemy house — a story in
itself!), remarriage within the mourning year.

## E4 — Narration and sifting (2026-11-30)

Biographies (`inspect --bio`) and sifted stories (`stories`). Archetypes:
blood feud, tragic misunderstanding, hidden crime, usurpation, war, rise
and fall. Example (seed 1, abridged):

> In 1087, Arnaud Marmion fell out with Arnaud Kyme over an insult. In 1107,
> Arnaud Kyme died at Kingsbury, of a fall from his horse — so it was said.
> [In truth, Arnaud Marmion had murdered him.] The next year, Baldwin Kyme
> accused Baldwin Orme of the death of his father. [He was innocent.] ...
> Baldwin Kyme sought vengeance on Baldwin Orme, and was killed in the
> attempt. It became a blood feud between the Orme and the Kyme. In 1134,
> Nigel Kyme took vengeance for his father, killing Baldwin Orme.

Issues found only by reading, all fixed: remarriage in the month of the
spouse's death (added a mourning year), war stories as endless battle lists
(fewer, bloodier, numbered battles; wars scored by conquests and fallen
lords, not battle count), dynastic stories repeating the same title each
generation, repetitive failed attempts.

### Open questions / next experiments
- **Breadth:** only ~18% of adults take part in a story beat. Ordinary
  lives need texture that isn't violence: friendship and loyalty, love
  matches, service and office, piety (pilgrimage, founding a chapel),
  craft. Positive bonds also enable betrayal stories.
- **Material traces for the archaeologist:** sites (castles, churches,
  tombs, battlefields, ruins) and artifacts with their own histories.
- **Legends** built from beliefs (M5).
