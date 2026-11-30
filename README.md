# Strata (worldsim)

A procedural world-history simulator. Strata simulates a medieval world over
centuries — families, houses, lordships, kingdoms, feuds, murders, wars — and
records everything as a linked, causal history that is meant to be
**explored like an archaeologist**: read the lives, follow the causes, find
out what really happened behind what the chronicles say.

Main inspiration: *Diol / Diel / Dial* (James Ryan, 2015), an interactive
encyclopedia of a generated world; Dwarf Fortress' legends mode.

**Status:** research prototype (M1–M5 first versions done): simulation,
evaluation tooling, biographies, story sifting, legends, and a static web
**Atlas**. See [STATUS.md](STATUS.md) and [docs/FINDINGS.md](docs/FINDINGS.md).

## What it does today

Run a world, then read it:

```
npm install
npm run sim -- --seed 1                    # → runs/seed-1/{history.json, stats.json, report.md, stories.md}
npm run stories -- runs/seed-1 --top 5     # the best stories, told as prose
npm run inspect -- runs/seed-1 --bio 1693  # a biography
npm run atlas -- --seed 7 --years 300 --settlements 60 --households 180   # → dist/atlas (static website)
npm run eval                               # 8 worlds: invariants, determinism, 34 plausibility & story targets, Δ vs baseline
```

Example story (seed 1, abridged):

> In 1087, Arnaud Marmion fell out with Arnaud Kyme over an insult. In 1107,
> Arnaud Kyme died at Kingsbury, of a fall from his horse — so it was said.
> [In truth, Arnaud Marmion had murdered him.] The next year, Baldwin Kyme
> accused Baldwin Orme of the death of his father. [He was innocent.] …
> It became a blood feud between the Orme and the Kyme. In 1134, Nigel Kyme
> took vengeance for his father, killing Baldwin Orme.

### Simulation features

| Area | What is simulated |
|---|---|
| Geography | Procedural continent (integer value noise), biomes, rivers; settlements placed on fertile land, rivers and coasts; carrying capacity from land; road/sea route network |
| Population | Background population per settlement (logistic growth toward capacity); famines driven by overcrowding; plagues spreading along routes |
| Notable people | Monthly births, marriages (kinship rules, mourning year, younger sons marry later), deaths by age and cause, celibacy, sterility, commoners marrying in |
| The record | Who is *notable* is regulated: house heads, heirs, spouses, minors, title holders and people in recent drama stay in the record; others **fade** ("fate unknown"); new families **rise**; younger sons found **cadet branches** |
| Houses | Heads and agnatic succession, extinction, cadet branches, risen families |
| Titles | One lordship per settlement, kingdoms; succession by blood, female line, royal grant or election; **usurpation** of weak heirs |
| Character | Six inherited personality traits (ambition, vengefulness, greed, boldness, piety, honesty) drive decisions |
| Drama | Rivalries, duels, murder plots (often **secret**, disguised as illness/accident), **false accusations**, grudges inherited across generations (mothers raise sons to avenge), vengeance, **blood feuds**, peace marriages, executions and exile |
| War | Realms declare war (ambition, grudges between kings, lost lands); numbered battles at border lordships; conquest and dispossession; peace |
| Social life | Friendships (friends avenge friends), secret affairs, betrayal by friends, **hidden parentage** (some heirs are not of their house's blood) |
| Places | Family chapels, abbeys, castles, battlefields; burials (tombs to excavate); castles slighted after conquest |
| Legends | Heroes, ghosts, saints, haunted battlefields, plague curses; tales **drift** each generation (exaggeration, forgotten names, shifted blame, monsters, miracles); local saints get chapels dedicated to them |
| Truth vs. record | Secret murders (public cause vs. real), false accusations, hidden parentage, legends vs. what happened: all recoverable by the archaeologist. Biographies mark *[Hidden truth]* |

### The Atlas (web)

A static site (no server code) built from one world: `npm run atlas`.
Stories landing page, parchment map with realms changing over a time slider,
pages for people (biography, family, traits, life path on the map), houses,
places (lords, allegiance, population, chronicle), sites (tombs), legends
(tellings vs. the record), events ("why did this happen?" causal chains).
Hidden truths appear as *dig here* spans the reader uncovers. Data is
chunked: a visitor loads ~1.6 MB (≈400 KB gzipped) first, then small files
per page. Deployment: [docs/DEPLOY.md](docs/DEPLOY.md).

### Output (history JSON, schema v5)

`terrain` (elevation, biome, rivers), `settlements` (with population by
decade), `routes`, `houses` (with successive heads), `titles` (holders and
realm over time), `sites` (with burials), `legends` (versions, each marked
true / exaggerated / distorted / invented), `figures` (traits, family links,
hidden biological father, burial, death or fade), and
`events` — every event has a time, place, participants with roles, and
**causes** (ids of earlier events), so any outcome can be traced back.

### Tooling for research

| Command | Purpose |
|---|---|
| `npm run eval` | 8 seeds × 200 years: invariant checks, determinism, plausibility & story targets ([eval/targets.json](eval/targets.json)), Δ vs [baseline](eval/baseline.json); writes `runs/eval/latest.{md,html}` (HTML report with charts) |
| `npm run sweep -- --param KEY --values a,b,c` | Compare design variants across seeds (`--variants` for multi-parameter) |
| `npm run compare -- A B` | Diff two runs or evals |
| `npm run inspect` | Overview, a figure's events, an event's causal chain, a year, a house, random lives, biographies |
| `npm run stories` | Sifted stories as prose |
| `--set "section.key=value"` | Override any tunable from `content/medieval/*.json` without editing files |

See [docs/WORKFLOW.md](docs/WORKFLOW.md).

## Key choices (and why)

- **TypeScript**, one language for simulation and the future web Atlas;
  written port-friendly (plain data, integer ids, integer math, own PRNG)
  for a possible C++/Rust port.
- **Deterministic**: same seed + config ⇒ identical history. xoshiro128**
  PRNG with **one stream per subsystem**, so changing one system does not
  reshuffle the others (diffs stay attributable).
- **Event log with causes** is the source of truth; the Atlas, biographies
  and stories are derived from it.
- **Data-driven tunables** in `content/medieval/` (names, demography,
  houses, drama): the setting is meant to be swappable.
- **Regulated cast**: the record follows people who matter to a story, not
  everybody (like Diol); the background population is statistical.
- **Characters act on beliefs, not truth**: grudges target the *believed*
  culprit. This is the main source of tragic stories, and of the
  archaeologist's job.
- **Templates only** for text (no LLM) — deterministic, free, localizable.
- **Measure, then read**: every change goes through `eval` *and* reading
  biographies/stories. Findings are logged in [docs/FINDINGS.md](docs/FINDINGS.md).

Full decision log: [docs/DECISIONS.md](docs/DECISIONS.md).

## Project layout

```
src/core/         simulation (pure: config + content → history)
  rng.ts terrain.ts world.ts sim.ts types.ts (schema)
  systems/        geography, disasters, demography, houses, titles, drama, war, social, sites, legends
src/analysis/     stats, invariant checks, story sifting, plain descriptions
src/narrate/      kinship labels, biographies, story prose
src/atlas/        Atlas build (history → chunked static data)
atlas/web/        Atlas client (index.html, app.js, style.css, .htaccess)
src/cli/          run, eval (+HTML report), sweep, compare, inspect, stories, atlas
content/medieval/ names, demography, houses, drama, social, legends tunables
eval/             plausibility targets, baseline metrics
docs/             vision, design, MVP plan, workflow, findings, decisions, questions
```

## Docs

- [docs/VISION.md](docs/VISION.md) — goals, audiences, what success means
- [docs/DESIGN.md](docs/DESIGN.md) — architecture and simulation design
- [docs/MVP.md](docs/MVP.md) — milestone plan
- [docs/WORKFLOW.md](docs/WORKFLOW.md) — how to run, evaluate, compare, inspect
- [docs/DEPLOY.md](docs/DEPLOY.md) — building and uploading the Atlas
- [docs/FINDINGS.md](docs/FINDINGS.md) — research notebook: experiments and lessons
- [docs/DECISIONS.md](docs/DECISIONS.md) — decision log
- [docs/QUESTIONS.md](docs/QUESTIONS.md) — open questions
- [STATUS.md](STATUS.md) — current state, next steps, session log
