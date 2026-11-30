# Status

**Phase:** M0/M1. Tooling is in place, plus a minimal demography sim.

## Decided so far
Name: Strata / Strata Atlas · medieval, procedural map (parchment look) ·
realistic, but characters imagine legends & faith · TypeScript · templates
only · a few large pre-generated worlds (500y, ~20k figures, ~200
settlements) · map + timeline slider in v1 · per-culture social rules ·
open source in spirit, private repo. See docs/DECISIONS.md.

## What exists
- `src/core/`: deterministic PRNG (xoshiro128**, per-subsystem streams),
  history schema (`types.ts`), sim (`sim.ts`): random settlements,
  founding families, monthly deaths / marriages / births, famines, plagues,
  celibacy, sterility, commoner spouses promoted from background.
- `src/analysis/`: stats (~45 metrics + per-decade series), invariant
  checks, plain event descriptions.
- `src/cli/`: `run`, `eval`, `compare`, `inspect`. See docs/WORKFLOW.md.
- `eval/targets.json` (17 plausibility targets), `eval/baseline.json`.
- `content/medieval/`: names, demography tunables.
- Tests: 9 (vitest).

## Latest eval (8 seeds × 200y)
16/17 targets. **Notable population grows 1.7%/yr** (320 → ~9,600):
individual rates look plausible, but nothing regulates the total.
Design question pending (QUESTIONS.md #1).

## Known issues
- House names collide (two unrelated "Peverel" houses): small surname pool,
  no uniqueness.
- Settlements are random points (no terrain yet); background population is
  static.
- Lives are dull: no traits, goals, conflicts yet (expected).

## Next steps
1. Population regulation (after Laurent's answer).
2. Procedural terrain + route graph (M1).
3. Unique house names; per-culture rules hook.
4. Then M2: traits, affinities, memories, factions → drama.

## Session log
- **2026-11-30** — Repo created. Vision, design draft, decisions, questions.
- **2026-11-30** — Answers recorded (Diol, setting, language, etc.).
- **2026-11-30** — Name chosen (Strata). Gemini notes integrated; DESIGN
  rewrite; MVP plan.
- **2026-11-30** — Implementation started: tooling first. TS project, sim
  core, stats/checks, CLI (run/eval/compare/inspect), tests, targets,
  baseline. First tuning round (celibacy, sterility).
