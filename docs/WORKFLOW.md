# Workflow: how we iterate on the simulation

The simulation is tuned by measurement, not by feel alone. Every change goes
through the same loop.

## Commands

```
npm run sim -- --seed 1 [--years 200]     # one world → runs/seed-1/{history.json, stats.json, report.md}
npm run eval                              # 8 seeds: invariants, determinism, targets, Δ vs baseline
npm run eval -- --update-baseline         # accept current metrics as the new reference
npm run compare -- runs/eval/A.json runs/eval/B.json [--threshold 5]
npm run inspect -- runs/seed-1            # overview: largest houses, disasters
npm run inspect -- runs/seed-1 --random 5 --adults [--pick 2]   # read random lives
npm run inspect -- runs/seed-1 --figure 123 | --event 456 | --year 1100 | --house 7 | --busiest 5
npm test                                  # unit tests (vitest)
npm run typecheck
npm run check                             # typecheck + tests + eval
```

## The loop

1. **Change** code or content (`content/medieval/*.json` holds the tunables).
2. **`npm run eval`** and read `runs/eval/latest.md`:
   - *Invariants* must be OK (any violation = bug; eval exits non-zero).
   - *Determinism* must be OK.
   - *Targets* (`eval/targets.json`): plausibility ranges, with the reason.
   - *Δ vs baseline*: ⚠️ marks metrics that moved ≥10%. Check every ⚠️
     is intended.
3. **Read stories**: `inspect --random 5 --adults`, `--busiest`. Numbers
   don't tell whether it's interesting; reading does.
4. **Commit** with the key metric changes in the message
   (e.g. "growth 2.25 → 1.71 %/yr, 16/17 targets").
5. If the change is accepted as the new normal: `eval --update-baseline`,
   commit `eval/baseline.json` (separate commit).
6. To revert: `git revert` / `git checkout <commit> -- <files>`; every eval
   is archived in `runs/eval/<date>_<commit>.json` and can be compared with
   any other using `compare`.

## Principles

- **Separate RNG streams per subsystem** (`Rng.stream(seed, "births")`):
  changing one system does not reshuffle the others, so diffs stay
  attributable.
- **Metrics are flat `name → number`** (`src/analysis/stats.ts`). Adding a
  metric = one line. Add one whenever a new system lands.
- **Invariants** (`src/analysis/checks.ts`) encode things that must never
  happen (dead people marrying, causes after effects…). Add one for every
  bug found.
- **Targets** are about plausibility *and* story value (e.g. enough large
  houses to carry stories). They are not tests; they guide tuning.
- Eval runs at dev scale (8 seeds × 200 years). Scale runs come later.
