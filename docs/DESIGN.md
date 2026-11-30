# Design (draft, under discussion)

Nothing here is final. See QUESTIONS.md for what needs deciding.

## Architecture: three layers

```
 config + content data ──► [ SIMULATION CORE ] ──► history.json ──► [ VIEWER (web) ]
 (seed, size, cultures,       pure, deterministic,     versioned         static site,
  names, rules)               no I/O, no rendering      schema            reads JSON
                                                            │
                                                            └──► game engines / tools
                                       [ NARRATION ] turns events into prose
                                       (separate layer, localizable, replaceable)
```

- **Core** is pure: input = seed + config + content; output = history. Own
  PRNG (e.g. PCG / xoshiro), integer time, no floating-point in decisions that
  affect history if we can avoid it (portability/determinism across languages).
- **History file** is the product. Its schema is the contract between the
  core, the viewer, and game devs. Version it from day one.
- **Narration** (events → sentences/biographies) is separate from the core so
  game devs can use their own text, and so we can localize.
- **Viewer** is a static website (no server needed) → trivial hosting, and the
  same viewer can be offered to game devs for browsing their own world.

## Data model sketch

- **Entities**: Figure (person/creature), Family/Dynasty, Settlement, Site
  (ruin, cave, temple), Faction/Polity, Culture, Religion, Artifact, Region.
- **Events**: `{id, year, (day), type, place, participants[{entity, role}],
  causes[eventId], data}`. Births, deaths, marriages, foundings, battles,
  successions, betrayals, artifact creation/theft/loss, discoveries…
- **Relationships**: typed and evolving (kin, spouse, friend, rival, enemy,
  mentor, liege/vassal), with opinion values driven by events.
- Entity state over time = derived by replaying events (or snapshots), so the
  viewer can show "the world in year 412".

## Simulation approach

- **Level of detail.** Two tiers:
  - *Notable figures* (rulers, heroes, artisans, villains, their families):
    simulated individually with traits, goals, relationships, memory.
  - *Background population*: statistical (counts per settlement/culture),
    promoted to notable figures when the story needs someone
    ("a farmer's daughter who becomes queen").
- **Time step.** Yearly (maybe seasonal) ticks; finer only where needed.
- **Character-driven story engine** (the heart). Characters have traits and
  goals; goals + situation generate intentions (marry, avenge, seize the
  throne, found a town, make a masterpiece); intentions produce events;
  events change opinions and create new goals. Recorded causes ⇒ the viewer
  can explain "why".
- **Systems, roughly in order of priority:**
  1. Population & families (birth, marriage, death, inheritance)
  2. Personalities & relationships (opinion, rivalry, love, revenge)
  3. Settlements & geography (founding, growth, abandonment → ruins)
  4. Polities (rulers, succession, wars, alliances)
  5. Artifacts (made, owned, inherited, stolen, lost, rediscovered)
  6. Culture & religion (spread, schisms, myths)
  7. Economy / resources (abstract)
  8. Fantasy layer: species, monsters, magic (depends on setting decision)

## Viewer ideas (the showcase)

- Wiki-like: every entity has a page, everything is a link.
- Character page: generated biography prose, timeline, family tree,
  relationships, possessions, cause of death, "related stories".
- Map with time slider (borders, settlements, ruins over the centuries).
- "Why?" navigation: from any event, walk back through its causes.
- Curated front page: "notable lives", "great tragedies", "lost artifacts",
  "longest feuds" — computed by an *interest score*.
- **Archaeologist hook (distinctive idea):** start from what remains today
  (ruins, artifacts, inscriptions, legends) and dig back into the true
  history. Possibly in-world sources (chronicles written by biased in-world
  historians) vs. ground truth.

## Implementation language (to decide — see QUESTIONS.md)

| Option | Pros | Cons |
|---|---|---|
| TypeScript | Fastest iteration; runs in the browser (live "generate a world" on the site); one language for core + viewer | Needs a port for engines; slower than native |
| Rust | Native speed; compiles to WASM (browser) *and* C ABI (engines) — may avoid a rewrite | Slower iteration while design is fluid |
| C++ | Directly embeddable; Emscripten for web | Slowest iteration; heavier tooling |
| Python | Very fast prototyping | Slow; no browser; port needed |

**Decided: TypeScript** for the prototype (core + viewer). Port-friendly
style rules:
- Plain data structures (records, arrays, integer ids), no class hierarchies
  or closures holding simulation state.
- Own seeded PRNG; never `Math.random()`. Integer time.
- No reliance on JS object key ordering or `Map` iteration quirks for
  anything that affects history.
- Output schema defined explicitly (JSON Schema or TS types → schema).
- Core has no DOM / Node-specific dependencies; a thin CLI runs it.

## Prototype setting

Medieval, procedural map, no fantasy (pending QUESTIONS #4). All
setting-specific content in data files: cultures, name lists/generators,
titles, professions, building types, event templates.

## Pre-generated worlds ⇒ viewer constraints

Worlds are generated offline and published as static files. A large world
can be tens of MB, so the history must be split: an index (entity names,
types, a few key facts) loaded upfront, entity/event details loaded per page
on demand.
