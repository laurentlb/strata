# MVP plan (draft — not started)

Adapted from Laurent's notes (Gemini discussion, see
`notes/2026-11-30-gemini.md`) and our design discussion. Changes vs. those
notes: TypeScript instead of Python; target scale 500y / 20k figures /
200 settlements (reached progressively); integer stats; beliefs can be
event causes; legends/faith built on rumors.

## M0 — Skeleton
- TS monorepo: `sim/` (core + CLI), `atlas/` (static web app), `content/`
  (medieval data files), shared schema types.
- Seeded PRNG, test runner, determinism test.

## M1 — Geography + minimal society (small scale)
- Procedural map: heightmap, water, rivers, biomes, resources; ~20
  settlements and a route graph.
- Monthly loop, ~200 years, a few hundred figures: birth, marriage,
  death, inheritance, migration, famine.
- Export history JSON. Invariant tests.

## M2 — Drama
- Traits, affinities, memories/beliefs, goals.
- Factions, rulers, succession, raids, wars, betrayal, murder, feuds.
- Rumor propagation along routes, with distortion.

## M3 — Sifter + narration
- Story pattern queries (revenge cycle, rise & fall, tragic
  misunderstanding, succession crisis), scoring.
- Template prose: event sentences, biographies, story chapters.

## M4 — Atlas MVP
- Map canvas, timeline scrubber with keyframes, stories landing panel,
  inspector drawer with causal links, URL state.

## M5 — Legends & faith, then scale up
- Legends from surviving memories, drift over generations, saints,
  heresies. Legend vs. truth view in the Atlas.
- Scale to the showcase targets; chunked data loading; performance.

## Guardrails
- No DSL, no map editor, no LLM yet.
- Sim outputs static files; Atlas is a pure static client.
- Read the output after every milestone: is it fun? Adjust before adding
  systems.
