# Design (draft, under discussion)

Nothing here is final. See QUESTIONS.md for what needs deciding,
DECISIONS.md for what is settled, MVP.md for the build plan.

Product name: **Strata** (simulator) and **Strata Atlas** (web viewer).
Directory/repo stays `worldsim`.

## Architecture: three layers

```
 config + content data ──► [ SIMULATION CORE ] ──► history (JSON) ──► [ ATLAS (web) ]
 (seed, size, cultures,       pure, deterministic,      versioned           static site,
  names, rules)               no I/O, no rendering       schema              reads JSON
                                    │                        │
                              [ STORY SIFTER ]               └──► game engines / tools
                              finds narrative arcs
                                    │
                              [ NARRATION ] events → prose (templates, localizable)
```

- **Core** is pure: seed + config + content → history. Own PRNG, integer
  time, integers for anything that affects decisions (traits, affinities,
  wealth) — floats behave differently across languages/compilers.
- **History** is the product and the contract (core ↔ Atlas ↔ game devs).
  Versioned schema from day one.
- **Sifter** and **Narration** are post-processing passes over the history.
  They never change it. Game devs can skip or replace them.
- **Atlas** is a static website, no server.

## Time and scale

- 1 tick = 1 month. 500 years = 6,000 ticks.
- Targets for the showcase world: 500 years, ~20k notable figures in total
  (~1–3k alive at once), ~200 settlements (incl. ruins), one continent.
- Development starts much smaller (~200 years, ~20 settlements, a few hundred
  figures) to iterate on drama fast, then scales up.

## Geography

- Procedural terrain raster (heightmap → water, mountains, forests, plains,
  rivers, coast) for **display** and for placing things.
- On top, a **graph** for simulation: settlements = nodes, routes = edges
  with travel cost from terrain. Sim logic only touches the graph (cheap,
  port-friendly).
- Regions with resource asymmetries (grain, timber, iron, salt, fish, wool…)
  so that trade, dependency and conflict arise naturally.

## Entities

- **Figure** (notable person): id, name, sex, birth/death tick, cause of
  death, parents, spouses, children, culture, faith, home & current
  settlement, faction, role/title, occupation, wealth (int).
  - **Traits:** 4–6 bipolar axes, integers in [-100, 100]. Candidates:
    ambition, vengefulness, greed/generosity, boldness/caution,
    piety, honesty. They make two characters react differently to the same
    situation.
  - **Affinities:** sparse map `figureId → [-100, 100]` for people they know.
  - **Memories/beliefs:** bounded list (~30) of the most impactful events
    they witnessed or heard about, each with *what they believe* (perceived
    actor/target), source, and whether it's firsthand or rumor. **Characters
    act on beliefs, not on ground truth.**
  - **Goals:** 1–3 active goals (avenge X, marry, gain title, enrich, found a
    settlement, protect family, pilgrimage…) with the event that caused them.
- **Background population:** counts per settlement (by culture/faith).
  Figures are promoted from it when needed.
- **Family/House** (dynasty), **Settlement**, **Site** (ruin, shrine,
  battlefield), **Faction** (lordship, kingdom, guild, bandit band,
  religious order), **Culture**, **Faith**, **Legend**, **Artifact** (later).
- State over time is reconstructible from events (event sourcing). For the
  Atlas, the exporter also writes **keyframes** (e.g. every 10 years) of map
  state: settlement owner/population, borders, routes.

## Events

`{id, tick, type, place, participants: [{id, role}], causes: [eventId |
beliefId], data}`

- Only state-changing or narratively meaningful events are logged.
- **Every event records its causes.** A cause can be a previous event *or a
  belief* (a character's possibly wrong memory of an event). This gives the
  "why?" chain, including "because she *believed* he had killed her
  brother".
- Initial catalogue (MVP): birth, death (age, illness, famine, plague,
  violence, execution), marriage, inheritance/succession, migration,
  settlement founded/grew/abandoned, famine, plague, trade deal, raid,
  war declared/battle/siege/peace, betrayal, murder/assassination, feud
  started, rumor spread, legend born/changed, conversion, pilgrimage.

## Beliefs, rumors, legends and religion (the "imaginary" layer)

Decided: the world is realistic, but characters imagine things. This is
built on the memory system:

- **Rumors:** when figures travel (merchants, soldiers, pilgrims) they carry
  memories along routes; retelling can distort them (wrong culprit,
  exaggeration). → false accusations, tragic misunderstandings.
- **Legends:** memories that survive their witnesses (told over
  generations) become legends, attached to places, people or houses, and
  keep drifting: a successful defender becomes a giant-slayer, a plague
  becomes a curse, a murdered prince becomes a saint who will return.
- **Faith:** people explain disasters and fortune through religion; saints
  and miracles are legends the faith adopts; heresies/schisms when
  interpretations diverge between regions.
- For the Atlas this gives the archaeologist hook for free: every legend
  can be compared with what *really* happened.

## Story engine (how drama arises)

Per tick, for each figure (or a subset per tick, for performance):
1. Life events (aging, illness, births) from demographic rules.
2. Situation + traits + beliefs + goals → candidate actions, each with a
   weight. Pick (seeded).
3. Actions produce events; events update affinities, create memories in
   witnesses, spawn goals (e.g. a murder spawns "avenge" in vengeful kin).
4. Faction-level decisions (war, peace, tribute, succession) are made by the
   ruler figure, using the same trait/belief machinery.

Realism first (plausible demographics, plagues, famines), with "drama knobs"
in the config (feud likelihood, ambition distribution, etc.).

## Story sifting (curation)

The term and idea come from James Ryan's work. Pattern queries over the
causal event graph detect arcs, scored for drama/length/reach:
- Revenge cycle (harm → belief → retaliation, ≥3 causal steps, possibly
  multi-generational)
- Rise and fall of a house
- Tragic misunderstanding (retaliation caused by a false belief)
- Succession crisis, trade war, forbidden marriage, legend vs. truth…

Output: stories `{id, title, archetype, score, eventIds, protagonistIds}`.
Also an interest score per figure/settlement for "notable" lists.

## Atlas (web viewer)

- **Landing:** curated stories panel (top 10 arcs), not an empty map.
  Selecting a story steps through its chapters on map + timeline.
- **Map + timeline scrubber:** terrain, settlements (size = population,
  color = owner), borders, routes, ruins; event-density marks on the slider.
- **Inspector/drawer** for any figure, settlement, faction, event, legend:
  biography (templated prose), traits, family tree, life path on the map,
  "caused by / led to" links.
- **Wiki-style:** everything is a link; every view has a URL
  (`#year=142&story=12`, `#figure=88`) so discoveries are shareable.
- **Data loading:** index file upfront; details chunked and loaded on
  demand (a 500-year world is too big for one file).

## Implementation: TypeScript

Port-friendly style rules:
- Plain data (records, arrays, integer ids, flat tables), no class
  hierarchies or closures holding simulation state, no reference cycles.
- Own seeded PRNG; never `Math.random()`. Integer time and integer stats.
- Deterministic iteration order (arrays sorted by id; no reliance on
  object/`Map` ordering for decisions).
- Explicit output schema (TS types → JSON Schema).
- Core has no DOM/Node dependencies; a thin CLI runs it and writes files.
- Invariant tests: same seed ⇒ identical output; valid foreign keys; causal
  graph is acyclic and causes precede effects.
- Data-driven content (names, cultures, titles, occupations, templates) in
  data files so the setting can be swapped later.
