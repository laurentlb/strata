# Vision

## One-liner
Generate worlds whose history is worth reading.

## Audiences (in order of priority)
1. **Explorers (web visitors).** Open a generated world in the browser and get
   lost in it: biographies, family trees, wars, ruins, artifacts, maps through
   time. The feeling we want: *being an archaeologist / a historian*, pulling a
   thread and discovering a story nobody wrote.
2. **Game developers (lore generation).** Configure a world (setting, cultures,
   species, size, length), run the simulation once, get a `.json` with the full
   history, ship it with the game.
3. **Game developers (embedded).** Run the simulation inside the game (engine
   plugin), possibly at runtime. Likely requires a native port (C++ or a
   language with a C ABI).

## What success looks like
- A visitor spends 20+ minutes on a world and finds a story they want to tell
  someone else.
- Stories are *coherent*: events have causes, characters have motives, and the
  viewer can show "why" (causal chains), not just "what".
- A game dev can get a usable history file with their own names, cultures and
  rules, without touching the engine code.
- Professional quality: deterministic (seeded), documented, versioned output
  schema, stable, fast enough.

## Pillars
1. **Story density over physical fidelity.** Simulate at the level where
   narratives emerge (people, relationships, factions), abstract the rest.
2. **Everything is an event, everything links.** History is a graph of events
   with participants, places, times and causes. The web view and the JSON
   export both derive from it.
3. **Deterministic and portable.** Same seed + config ⇒ same history, on any
   platform. Core written so it can be ported.
4. **Data-driven content.** Cultures, names, species, professions, event
   rules live in data files, not code — this is what game devs customize.
5. **Curation.** A world will have tens of thousands of figures; most are
   boring. The tool must find and surface the interesting stories.

## Non-goals (for now)
- Real-time / tactical simulation (individual combat, pathfinding).
- Being a game ourselves.
- Graphics beyond what the web viewer needs (maps, trees, timelines).
