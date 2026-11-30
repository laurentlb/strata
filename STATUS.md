# Status

**Phase:** research prototype. M1, M2 (drama v1), M3 (sifting + narration
v1), M4 (Atlas v1), M5 (legends v1) done. Atlas not yet deployed (Laurent
uploads; see docs/DEPLOY.md).

## Latest eval (8 seeds x 200y, 30 settlements)
34/34 targets. ~2.3 s per world. Notables plateau ~1,900; 60% of adults
have a story beat (21% in conflict); ~15% of adult men die violently;
causal chains up to depth ~15 spanning up to ~110 years; ~44 legends per
world. Scale: 500y x 80 settlements in 15 s, 63 MB JSON.

## Known issues
- Narration: a friend avenging a friend is not named as a friend ("sought
  vengeance for Robert Valence").
- Atlas: world.json (houses, sites) and index.json grow with world size;
  split them for the 500-year showcase.
- Narration: same names across generations are ambiguous; stories don't
  explain step-relations; no "the elder/younger".
- Realms never fragment, rebel, or merge by marriage; no claims.
- Women have few active roles (v1 rules); per-culture rules not yet.
- Legends are rendered text in the history (fine for the Atlas; game devs
  may want the structured facts too).
- HTML eval report not visually verified (sandbox could not serve it).

## Next steps (research agenda)
1. Deploy the Atlas, read it as a visitor, collect what is fun / confusing.
2. Atlas v2: family trees, a "dig site" view per place (tombs, ruins,
   legends), story-guided tours on the map, a world "front page" per era.
3. Rebellions and realm fragmentation; claims through marriage.
4. Narration polish (generational epithets, step-relations, variety).
5. Offices & service (stewards, marshals) and economy-lite (wealth) for
   more non-violent breadth.
6. Per-culture rules (succession, inheritance, women's roles), several
   cultures in the showcase world.

## Session log
- **2026-11-30** — Repo created. Vision, design draft, decisions, questions.
- **2026-11-30** — Answers recorded (Diol, setting, language, etc.).
- **2026-11-30** — Name chosen (Strata). Gemini notes integrated; DESIGN
  rewrite; MVP plan.
- **2026-11-30** — Implementation started: tooling first. TS project, sim
  core, stats/checks, CLI (run/eval/compare/inspect), tests, targets,
  baseline. First tuning round (celibacy, sterility).
- **2026-11-30** — Research mode. HTML eval report; M1 (terrain, routes,
  capacity, background population, fading/rising/cadet regulation, life
  tables, sweep tool); M2 drama (traits, titles & realms, succession and
  usurpation, rivalries, duels, plots, secret murders, false accusations,
  grudges, feuds, reconciliation, war); narration (biographies, kinship);
  story sifting. FINDINGS E2–E4, README rewritten.
- **2026-11-30** — E5 (friendship, affairs, hidden parentage, sites,
  burials), E6 (legends with structured drift), scale test, perf guard.
  34/34 targets.
- **2026-11-30** — Atlas v1 (static, chunked data, map + timeline, stories,
  legends, people/houses/places/sites/events, causal "why?" chains, hidden
  truths to dig up), cache-busting build id, FTPS deploy script, war odds
  normalized per realm. Showcase build: seed 7, 300 years, 60 settlements.
