# Status

**Phase:** research prototype. Simulation: geography, demography, houses,
titles, drama, war, social life, love, women's power, politics, economy,
artifacts, cultures, intrigue, villages, knowledge and goals, sites,
legends, epithets. Narration with
hooks, motives, oaths, consequences and sources; a history book of the
world (Atlas "History" page, `history.md`). Atlas with open cases,
culture map mode, mobile layout, zoomable map. Live at
https://laurentlb.github.io/strata/ (rebuilt on every push). Atlas v1.1 (family trees, eras, tours, related links).

## Latest eval (8 seeds x 200y, 30 settlements)
56/56 targets, ~2.7 s per world. Villages: ~86 founded, ~29% deserted.
Goals: ~1100 per world, ~15% of vengeance goals achieved; ~28 rumours. Intrigue: ~250 discoveries, ~9
blackmails, ~28 confessions, ~6.5 conspiracies, ~4 coups per world. Economy: Gini 0.79, 47% poor / 16% rich
households, hubs produce 30% of income. ~470 artifacts per world. ~13 rebellions, ~5 royal alliances,
~30 elopements, ~42 regencies, ~8 women holding titles per world; 62% of
adult women and ~60% of all adults have a story beat.

## Known issues
- Narration: friends avenging friends are not named as friends; long
  names ("Fulk Smith of Elmmoor the Rebel"); people sharing a name (father
  and son) stay in full form, which is heavy.
- Public revelations are rare (~1 per world); blackmail rarely escalates.
- "Women in power" stories can be repetitive (lists of wars).
- Atlas: world.json and index.json grow with world size; split them for the
  500-year showcase.
- HTML eval report not visually verified.

## Next steps
Direction (Laurent, 2026-11-30): open cases ✓, cultures ✓, game devs a
little (history format documented ✓, --setting ✓), keep showcase size.
1. Cases v2: more case types (who betrayed the king? where is the hoard?),
   difficulty, a journal of secrets uncovered.
2. Cultures v2: languages for legends and epithets, customs (dowry vs.
   bride price, feud rules), religion differences.
3. Dig-site view per place; tomb inscriptions that may lie.
4. Narration polish (variety, shorter names, friends named as friends).
5. Game devs: JSON Schema file, example of loading a history in a game.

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
- **2026-11-30** — E8: love, women's power, politics, epithets; E9: Atlas
  quick wins (family trees, eras, tours, related). 40/40 targets.
- **2026-11-30** — E10: economy (resources, trade, occupations, wealth,
  debts, land market, effects on mortality/marriage/loyalty) and artifacts
  with full provenance; Atlas treasure pages, fortunes, town economies.
  49/49 targets.
- **2026-11-30** — Atlas polish (mobile, zoom, labels), open cases,
  cultures, history format doc, --setting. 52/52 targets.
- **2026-11-30** — E14: intrigue (secrets, blackmail, revelations,
  confessions, challenges, conspiracies, coups); narration craft (hooks,
  prologues, motives, oaths, spoken lines, consequences, foreshadowing,
  epilogues, sources, names and pronouns). 54/54 targets.
- **2026-11-30** — E15: villages (founding, burning, desertion, resettling,
  dig layers, map), knowledge (who knew, rumours, deathbed whispers) and
  goals in the Atlas ("What drove him", "What he knew"). 56/56 targets.
- **2026-11-30** — E16: a history book of the world (turning-point periods,
  themed chapters, recurring wars, public record only).
