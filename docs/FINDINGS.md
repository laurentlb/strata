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
11. **Positive bonds multiply drama.** Friendship looked like "breadth"
   content, but it mostly *extended* conflict: friends avenge friends
   (generational chains x2) and betrayal by a friend is one of the most
   readable story shapes.
12. **Truth layers are the archaeologist's game.** Three hidden layers now
   exist: secret murders (public cause vs. real), hidden parentage (recorded
   vs. biological father: some lords are not of their house's blood), and
   legends (tale vs. record). Each adds stories *without* adding events to
   the visible record.
13. **Legends must be structured, not string-edited.** A first version
   drifted by editing text and degenerated ("...or so the old folk say; or
   so the old folk say"). Modelling a tale as facts (subject, culprit, kill
   count, monster, miracles) that drift one at a time, re-rendered each
   generation, gives credible folklore: 2 kills, then 10, then 40, then
   "a knight of Dalbury ... slew a giant".
14. **Performance and analysis must be guarded too.** A naive friend lookup
   made a run 60x slower (126 s); `Math.max(...array)` crashed stats at
   scale. Added a perf target; analysis code avoids spreads.
15. **A web view changes what "interesting" means.** In the Atlas, the
   best moments are navigational: walking back a "why?" chain from a blood
   feud to a secret murder, or opening a lord's page and finding his true
   father under a dig-here mark. Causes and hidden truths, stored once in
   the event log, become the exploration mechanic for free.
16. **Discontent needs real causes, not a lower threshold.** The first
   loyalty model never produced a rebellion (loyalty stayed above -13).
   Adding the causes historians cite (distance from court, a greedy king,
   a king hoarding lordships, ambition) produced rebellions at a plausible
   rate without touching the threshold, and each rebellion has a reason
   the reader can see.
17. **New systems interact with old rules in unplanned ways.** Love
   marriages bypassed "younger sons marry late" (men's marriage age fell
   back to 20.4); kings accumulated lordships through confiscation until one
   heir "became lord of" 12 places at once. Both were caught only by a
   target and by reading a story; both fixed by applying the existing rule
   everywhere.
18. **Agency for women came mostly from roles, not violence.** Letting
   women duel or fight would have been ahistorical; making them regents,
   heiresses, abbesses, accusers, peacemakers and (rarely) poisoners raised
   the share of adult women with a story beat to ~62%, while women in
   violent conflict stay ~5%.
19. **An economy needs sinks as well as sources.** First version: unpayable
   loans worked as a money pump (1,200 loans and 1,100 defaults per world;
   lords at -44 marks, craftsmen at +949). Second: no pump, but fortunes grew
   without limit (lords at 7,000). What worked: only landed houses can
   borrow (against land), and every house spends a share of its fortune
   each year (more if generous), so wealth settles at a level set by income.
20. **Concentration comes from superlinear returns.** With trade linear in
   trade value and rents linear in population, every town looked alike
   (the richest fifth produced 24% of income, barely above uniform). Making
   trade grow with the square of trade value (junctions, market reach,
   ports, rare goods) made hubs rich (30%) and pulled merchants there.
21. **Artifacts are a lens on everything else.** An object's chain of
   owners crosses inheritance, marriage, war, theft, ruin and piety; the
   most readable ones are those with a few violent or secret transfers.
   Regalia change hands too often to be interesting by themselves.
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

## E5 - Breadth: friendship, affairs, sites (2026-11-30)

Added friendships (same settlement, max 2, warmth from honesty/generosity;
friends may avenge), secret affairs (impiety x dishonesty; 35% with the
husband's friend; 50% of children conceived during an affair are the
lover's, giving hidden parentage), discovery leading to betrayal (grudge or
rivalry), sites (family chapels by pious house heads, abbeys by very pious
lords, castles at lordship seats, battlefields), burials (family chapel,
abbey for the great, battlefield for the fallen), castles slighted after
conquest.

| metric (8 seeds) | before | after |
|---|---|---|
| adults with a story beat | 19% | 60% (21% in conflict) |
| generational chains | 42 | 90 |
| violent adult male deaths | 15% | 15.5% |
| hidden parentage (heads/lords) | - | 41 (4.4) |
| lords with a known tomb | - | 25% |

New archetypes: hidden parentage, betrayal by a friend. Example:

> In 1175, Lambert Peverel and Guy Hussey became friends. Two years later,
> [in secret, Richenda Esturmy, wife of Guy Hussey, took Lambert Peverel,
> her husband's friend, as her lover.] That same year, Guy Hussey discovered
> it. Nine years later, Guy Hussey took vengeance, killing Lambert Peverel.
> It became a blood feud ... Alard Lacy took vengeance for his cousin Lambert
> Peverel, killing Guy Hussey.

## E6 - Legends (2026-11-30)

Heroes (fighters with fame), ghosts (murdered people, above all in secret;
the ghost names a culprit: the true killer, or the man wrongly accused),
saints (very pious founders; martyrs if killed; later chapels dedicated to
them), haunted battlefields, plague curses (blamed on the least pious house
head where the plague began; later early deaths in that house become
"proof"). Tales are first told 5-30 years after the event and drift every
~25 years. ~44 legends per world; 92% no longer match the truth by the end.

> c. 1082 "Gerard Thatcher of Dalbury slew 2 men..." [exaggerated];
> c. 1136 "...slew 40 men..."; c. 1161 "a knight of Dalbury slew 40 men..."
> [distorted]; c. 1190 "...and in the end slew a giant that plagued
> Dalbury." [invented]. Record: 1 man killed in a duel, 1 battle.

## Scale test (2026-11-30)

500 years x 80 settlements (240 founding households), seed 1: **15 s**,
65k figures, 183k events, 204 legends, **history.json 63 MB**. Invariants OK.
Observations: the full showcase (200 settlements) will be ~40-60 s and
>150 MB, so the Atlas needs chunked data. War count (131 in 500 years)
scales with the number of realm pairs: normalize declaration odds per realm.

## E7 - The Atlas (2026-11-30)

Static site, chunked data (world + index up front; figures, events and
place chronicles on demand), text pre-rendered with link markup at build
time, hidden truths as click-to-reveal spans. Showcase world (seed 7, 300
years, 60 settlements): 35,871 lives, 99,062 events, 87 legends, 412 files,
44 MB total, ~1.6 MB initial load.

Found while building: duplicate feud stories (same pair of houses, feud
restarted after a reconciliation) - now one story per pair; overlapping town
labels - collision check; secrets leaking through colored badges - CSS hides
all children until revealed; stale data in the browser after a rebuild -
build id stamped into all URLs.

## E8 - Love, women's agency, politics (2026-11-30)

**Love.** Young unmarried people fall in love (same or nearby settlement,
similar age). A match is *forbidden* if their houses are at feud or their
ranks are too far apart (titled house vs. commoner/risen family). Allowed
loves become love matches; forbidden lovers may elope (the bride's father
may take a grudge). If one marries another, or dies, the other is
heartbroken (sometimes never marries); old loves may rekindle as affairs
years later (and give hidden heirs); the survivor of a love match may die
of grief. Heirs of titled houses often have arranged marriages.

**Women.** Half the realms follow male-preference succession: a daughter
inherits before brothers and cousins, so there are ruling ladies and queens
in their own right, whose titles then pass into their husband's house.
A minor heir's mother becomes regent and cuts the odds of usurpation (more
if she is bold and ambitious). Ambitious, dishonest mothers (and
grandmothers) poison the heir who stands before their own son. Vengeful
women sometimes avenge with poison instead of waiting for a son. Bold
widows lead accusations. Forgiving wives and mothers broker peace
marriages. Pious unmarried women and widows found convents and rule them as
abbesses. Ruling ladies and regents enter rivalries and plots (they do not
duel).

**Politics.** Each lord has a loyalty to his king (kinship, friendship,
grudges, ambition, honesty, distance from court, the king's greed and
hoarding, a usurper or child king, a claim of his own). Discontented lords
rebel under the most ambitious of them: battles; then the king is deposed
(killed or exiled), or the rebels proclaim a new kingdom, or the rising is
crushed (leader executed or exiled, lands confiscated and granted to the
king's sons or loyal lords). Kings marry their houses' children to other
royal houses (alliance: no war between them while both kings live);
royal blood gives claims, and a king may go to war "to press his claim".
Taking an enemy's capital takes his crown (personal unions). Kings grant
surplus lordships to sons and loyal lords.

**Epithets.** Earned by public deeds at the end of the run ("the Usurper",
"the Rebel", "the Avenger", "the Pious", "the Bold Lover"…), temperament
for lords ("the Stern", "the Fox"), regnal numbers for kings, "the Elder /
the Younger" for fathers and sons of the same name.

| metric (8 seeds, 200 y) | value |
|---|---|
| love matches | ~7% of marriages |
| elopements / heartbreaks per world | ~30 / ~100 |
| rebellions per world | ~13 (≈2.6 depositions, 1.3 new kingdoms, 9.5 crushed) |
| royal alliances | ~5 |
| women holding titles / queens | ~8.5 / ~1.6 |
| regencies / abbesses / peacemakers | ~42 / ~19 / ~10 |
| adult women with a story beat | ~62% (≈5% in conflict) |
| targets | 40/40 |

Examples (seed 1):

> In 1111, William Giffard the Bold Lover and Petronilla Devereux fell in
> love, though their families stood far apart in rank. The next year, they
> ran away together and married against the will of their families. Six
> years later, Nigel Devereux took vengeance, killing William. It became a
> blood feud between the Devereux and the Giffard. In 1158, Constance Scrope
> brokered a peace: Walter Devereux married Cecily Giffard.

> In 1163, Aldric Basset and Petronilla Mortimer fell in love. That same
> year, Petronilla married another, and Aldric was left heartbroken. The
> next year, [in secret, Petronilla took Aldric as her lover.] Two years
> later, Bertram Warenne was born, a child of Geoffrey Warenne, so all
> believed. [The true father was Aldric Basset.]

Bugs found: no rebellions at all (loyalty model, lesson 16); love matches
ignoring the younger-sons rule; lordship hoarding by kings (lesson 17);
a breakaway kingdom named like an existing one; a dead king still listed as
ruling a landless realm.

## E9 - Atlas quick wins (2026-11-30)

Epithets in every name, family trees (two generations up, two down, the
true father as a secret), "in the chronicles" lists on people and houses,
related stories, era pages (rulers and a chronicle for each quarter-century,
linked from the home page), and guided tours that step a story's events
across the map and timeline.

## E10 - Economy and artifacts (2026-11-30)

**Economy.** Each settlement draws resources from the land within 5 cells
(grain, timber, wool, stone, iron, silver, fish, salt) and has a trade value
(roads meeting, towns within reach, a harbor, a river, rare goods). Every
year it produces rents (proportional to population; the lord's, minus the
king's tax) and trade income (proportional to population and to the
*square* of trade value). Houses live by an occupation (landed, knight,
merchant, craftsman, steward, yeoman, peasant): lords collect rents and keep
a retinue, merchants share their town's trade, craftsmen share some trade
and are paid for commissions, others earn fees and wages; all pay upkeep per
member and spend a share of their fortune. Only landed houses borrow; a
default lets a merchant creditor seize land, or leaves a grudge. Ruined lords
sell land to rich merchants, who become landed; rich merchants may be
knighted. Wealth matters: the poor die more (x1.25 mortality), the rich less
(x0.85); poor daughters find fewer suitors; brides bring dowries; families
prefer partners of similar fortune, and a poor noble may marry a rich
merchant's child; castles, chapels, abbeys and convents cost money; rich
vassals are less loyal, and rebels' strength includes their purses.

**Artifacts.** Crown and seal of each realm (passing with the crown, or
seized); wedding gifts of rich houses; swords made to honour victories;
commissions by the rich (books, chalices, reliquaries, tapestries, swords,
helms, rings, brooches) from named craftsmen of the area, who are paid;
reliquaries and chalices for new abbeys. On a holder's death: looted by an
enemy or lost on the field (battle deaths), buried as grave goods, left to
the Church by the pious, or inherited (rings and brooches to daughters, so
they cross houses; others to the house heir). Rivals steal in secret; ruined
houses sell; in famine or plague people hide treasures, and if they die
within three years the hoard is never found. An object whose owners keep
dying violently becomes a cursed legend.

| metric (8 seeds, 200 y) | value |
|---|---|
| Gini of house wealth | 0.79 |
| households poor / rich | 47% / 16% |
| mean wealth: landed, merchant, craftsman, knight, yeoman | ~430, ~270, ~260, ~160, ~65 marks |
| income of the richest fifth of towns | ~30% |
| adult age at death, rich vs poor | ~47.6 vs ~44.8 |
| artifacts per world | ~470 (51 through 3+ houses; up to 15 owners) |
| fates: in tombs / lost in battle / hoards / abbeys | ~27 / ~10 / ~4 / ~9 |
| cursed objects | ~3.6 |
| targets | 49/49 |

Examples (seed 1):

> **The Ros Brooch**, gilded bronze, by Gerard Vere, commissioned by Alard
> Ros (1021); inherited by Cecily Ros (1044), Edith Dyve (1071), Felice
> Ufford (1077), Guinevere Rivers (1104), …, Beatrix Grey (1197): a
> mother-to-daughter heirloom through six houses.

> **Henry Warenne seizes the lordship of Saltbrook (1084).** In 1075, Aldric
> Umfrey borrowed 46 marks from Henry Warenne. Nine years later he could not
> repay. Henry seized the lordship for the unpaid debt, and the House of
> Warenne, risen in trade, became a landed house.

## E11 - Atlas polish from first real use (2026-11-30)

Feedback from reading the live Atlas on a phone: hard to use on mobile,
duplicate names in story casts, the map stretching vertically, the map hard
to read on a small screen.

- **Stretching:** the canvas was sized from its own bounding box inside a
  flex column, so each resize could grow the layout (a feedback loop,
  worst with mobile address bars). Fix: the canvas is absolutely positioned
  in its box and redrawn from a ResizeObserver; verified stable across
  page changes.
- **Readable map:** zoom and pan (pinch, drag, wheel, double-tap, buttons),
  labels at constant size with a parchment halo, label density that grows
  with zoom, bigger tap radius on touch, recentering on highlighted places.
- **Mobile layout:** sticky compact header, page scrolling instead of an
  inner panel, collapsible map (remembered), single-column cards, trees and
  facts.
- **Duplicates:** "rise and fall" stories listed a holder once per title;
  casts are now de-duplicated in the sifter and the client.
- **Variety:** the front page interleaves story types; a "ruin" story could
  list a century of loans and topped the list — capped to the last steps.
  "Surprise me" picks a story, legend, treasure or life.

Lesson: **real use finds what metrics and desktop testing don't** (layout
feedback loops, phone-only readability, monotonous rankings).

## E12 - Open cases, cultures, label flicker (2026-11-30)

**Label flicker.** Town names appeared and disappeared as the timeline moved:
labels were ranked by current population and placed under dots that grow
with population, so each year a different name won each overlap. Fix: a
fixed rank (capitals, then land capacity) and a fixed placement (below the
largest the dot ever gets). Verified: identical labels and positions at
1000, 1100, 1200, 1299.

**Open cases.** 60 cases per showcase world (27 secret murders, 14 secret
parentages, 19 thefts), each with public evidence only (hidden truths are
stripped from clues), four shuffled suspects, a verdict and the revealed
truth. Building the "whose child?" case exposed a modelling flaw: children
inherited temperament from the *recorded* father, so a resemblance clue
would have pointed at the wrong man. Children now inherit from their real
father — more realistic, and it makes resemblance a fair clue. Lesson:
**turning hidden truths into a game forces them to be consistent.**

**Cultures.** Four peoples with their own names, laws, leanings and trade.
Dev worlds hold three, the showcase four (regions of 5 to 22 towns). Per
dev world: ~12% mixed marriages, ~10% of lordships held by a lord of another
people, ~9% of towns changing culture in 200 years, ~22 elections under the
Caerwyn law. More peoples meant more breakaway kingdoms and more wars
(+35%), so the base war rate was lowered (36000 ppm). 52/52 targets.

## E13 - The world in numbers (2026-11-30)

A "Numbers" page in the Atlas, in the spirit of Civilization's
demographics: stat tiles and a ranking of kingdoms (towns, people, income)
at the timeline's year, then decade-by-decade charts — population, births
and deaths, adult age at death, infant mortality, causes of death, wealth by
class, inequality (Gini, share of the richest tenth), wealth produced,
towns / people / income of each kingdom, towns and population of each
people, wars / battles / rebellions, murders / duels / executions, famines
and plagues, houses rising and dying out, marriages and love matches,
legends and treasures — plus a hall of records. Charts follow the dataviz
rules: validated categorical palette (now also used on the map, replacing
inks that failed the lightness, chroma and contrast checks), one axis per
chart, legends and end labels, hover tooltips, a table view, click to move
the timeline.

**Bug found by the macro view:** inequality rose to 0.99 over 300 years.
Not economics: a house founded mid-history started its wealth record at its
founding decade, so every per-decade reading (charts, biographies, the
rich-vs-poor statistics) took the wrong entry for newer houses. Records are
now aligned with the history (empty before founding). The real curve: Gini
0.27 at the start, ~0.76 plateau; the richest tenth holds ~60%.
Lesson: **aggregate views over time catch indexing bugs that end-of-run
metrics never see.**

## E14 - Intrigue and the craft of narration (2026-11-30)

**Question:** stories had events but little inner life: why did people act,
who knew what, and what did it cost the people left behind?

**Intrigue: secrets as currency.** Every hidden act (secret murder, affair,
theft, a child of another father) now creates a *secret* with a culprit, a
victim and a set of people who know. A witness may see it (40%); knowers
gossip; a greedy, dishonest knower blackmails (yearly payments, or the
culprit silences him for good); a grudge or a conscience makes a knower
reveal it, with consequences by kind (feud for a murder, a challenged
inheritance for a bastard); the dying may confess. **Conspiracies:**
ambitious, dishonest men plot against the lord whose heir they are, a hated
lord or a titled rival; they recruit the target's enemies and their own
friends; a loyal or honest recruit may inform; plots leak; the strike comes
at a feast, a hunt or on the road, and either kills and takes the title or
fails and ends on the scaffold.

Per dev world (8 seeds): ~250 discoveries, ~9 blackmails, ~1 public
revelation, ~28 deathbed confessions, ~6.5 conspiracies (~1.4 betrayed by
an informer), ~4 coups (about half kill the target). Violent adult male
deaths did not change (22.9% vs 22.6%): intrigue redistributes violence
more than it adds to it. 54/54 targets (new: conspiracies, confessions).

**Narration.** Stories now open with a hook ("A secret murder, a wrong
accusation, and an innocent man's death") and, when they end in a death, a
prologue that starts from it ("To understand how Kol Dalgard came to die…").
Acts carry a motive from the actor's traits ("Owain, nursing his hatred,
sought vengeance…"); avengers swear oaths ("I will not rest until Kol pays
for my father's blood"); accusers, rebels and penitents speak; deaths count
the cost ("He left a widow and five children; the eldest, Odo, was nine");
early events foreshadow later ones ("Neither man would forget it"); the
epilogue visits the graves and the tale people still tell, and the text is
attributed to the annals of a nearby abbey, with a note when the monks'
patrons are in the story. A final pass shortens names after the first
mention and uses pronouns when the subject does not change. Biographies
gain tomb inscriptions, the family left behind, and lines for every
intrigue event.

**Bugs met on the way:** an oath read "until Idris pays for my Owain"
(the kinship helper returned a name, not a relation: only kin now swear);
a pronoun pointed to the wrong man after a "He left…" sentence (only known
time phrases may precede a sentence's subject now); a coup by a son read as
any other murder (the family tie is now named: "fell upon his own father").

Lesson 22: **reading twenty generated stories end to end finds more than
any metric** — every bug above was grammatical or referential, invisible to
the eval.

## E15 - Villages, knowledge and goals (2026-11-30)

Prompted by a comparison with Diol (its settlements are founded, annexed and
abandoned; its people track what they know of each other).

**Villages.** Towns stay fixed (a dozen systems hang on them), so villages
are a lighter entity hanging off each town. When a town presses on its land,
a younger son or a yeoman leads 30-70 settlers out to clear new ground 3-7
cells away and often names the place after himself (*Hakonseter*,
*Walterthorpe*, *Mas de Miquel*, *Treowain*). Villages grow, pay a quarter
rent to the town's lord, and take the first blows: plague and famine (worse
on poor land), burning in battles, bad harvests on thin soil, villagers
drifting back to the town when land is freed there, and greedy lords with
wool to sell turning them over to sheep. An established village that falls
to a tenth of what its land can feed after such a blow is deserted; a ruin
may be resettled decades later. Per dev world: ~86 villages founded, ~29%
deserted at the end. Each village has an Atlas page with "what a dig would
find" (post-holes, ash layers, plague graves, house platforms under
pasture), and the map shows villages and ruins at the timeline's year.

**Tuning notes.** First pass: 62% deserted by famine (tiny villages die at
the first blow). Second: 9% (villages recover too fast). The working rule:
desert only *established* villages (15+ years) that fall below 10% of their
capacity after a blow, plus poor-soil failures. Village rents first made
lords 83% richer — and richer lords won more rebellions, which meant more
kingdoms and more wars; rents were cut to a quarter.

**Knowledge.** Every secret now records who learned it, when and how ("saw
it with their own eyes", "heard it from Nest", "was told by his father on
the deathbed"). Tales grow in the telling: a gossip may blame a man he hates,
a rival, or the head of a house at feud with the victim's, and the hearer
believes it; rumours spread on. Kin of a murdered man who learn the truth —
or believe a lie — swear vengeance. The dying may whisper a secret to a
grown child. Per dev world: ~3 people know each secret, ~28 false rumours,
~3 public revelations (was ~1).

**Goals.** A ledger, read each year from the state of the world: to avenge a
death, to settle a score (a wife's lover, a lost title, a bastard heir), to
seize a title by a plot, to join one, to extort, to silence a blackmailer, a
lost love. Each goal has a start, an end and an outcome (achieved, failed,
exposed, the target died first, the holder died first, a peace, given up),
and is flagged when it rests on a false belief. Only ~15% of vengeance goals
are achieved; most end because someone dies first. On a person's Atlas page:
"What drove him" and "What he knew" — including what he *never* knew ("Never
knew that his son Thorir was not his child, but Finn's") — with the lines
true at the timeline's year highlighted.

**Side effect.** Grudges from learned truths and rumours lower vassal
loyalty (a grudge against the king), so more kingdoms break away (~7 at the
end instead of ~5) and wars rose to ~25 per dev world. The war target was
widened to 30 rather than suppressing an emergent effect.

Lesson 23: **a cheap economic hook (village rents) can move politics through
two indirect links** (wealth → rebel strength → realms → wars). Always read
the whole Δ table, not only the targets.

## E16 - A history book (2026-11-30)

**Question:** stories and biographies tell single lives; can the same record
be told at the scale of a history book?

**Method.** No new simulation: aggregate the event log. The hard part is the
*periods*. Fixed quarter-centuries (the existing "Ages" pages) cut through
events; a historian cuts at turning points. Each year gets a score (a plague
weighted by the towns it reached, a deposition or a new kingdom, a long war,
a royal line dying out); the strongest years become chapter breaks, at least
30 years apart, and stretches over 70 years are split. In the showcase world
this gives seven chapters, e.g. *Crowns Lost and Won (1000–1043)*, *The
Breaking of Caerfaen*, *The Great Pestilence (1188–1218)*.

**What makes it read like history rather than a list** (each found by
reading drafts):
- a *topic sentence* from the chapter's dominant theme;
- only notable successions (rebels raised, elections, usurpers, conquerors,
  queens); plain father-to-son chains in one line; small realms summarized;
- *recurring* wars recognised: Montbon fought Everbury for Penacros ten
  times — "for the seventh time, Montbon made war on Everbury, to recover
  lost lands" — a pattern invisible in single stories;
- change, not repetition ("Caerwen remained the richest town");
- measures a historian would give: population change, how many landed
  families lost their land ("Of the sixty families that held lordships in
  1000, twenty-nine had lost them by 1043"), deserted villages and why;
- numbers in words, varied phrasing for recurring facts (famine).

It is deliberately the *public* record: it knows nothing of secret murders
or bastards, and says so in a closing note on sources. The Atlas page moves
the timeline to the chapter being read.

Lesson 24: **the same event log supports several scales of narration; each
scale needs its own selection rule** (single lives: drama; stories: causal
chains; history: turning points and aggregates).
