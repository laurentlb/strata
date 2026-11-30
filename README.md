# Strata

**A procedural world-history generator.** Strata simulates a medieval land
over centuries: tens of thousands of people, their houses, lordships and
kingdoms, marriages and successions, feuds, secret murders, wars, chapels and
tombs, and the legends people tell afterwards. Everything is recorded as a
history in which **every event knows its causes**.

The result is meant to be **explored like an archaeologist**: read the lives,
follow chains of consequences back through generations, and find out what
really happened behind what the chronicles say.

![The Atlas: map of a generated world and its chronicles](docs/images/atlas-home.jpg)

Inspired by *Diol / Diel / Dial* (James Ryan, 2015), an interactive
encyclopedia of a generated world, and by Dwarf Fortress's legends mode.

## What a generated history looks like

From one world (seed 7), as told by the story generator:

> In 1166, Cedric Dyve fell out with Arnaud Stafford over an insult. In 1170,
> Arnaud Stafford died at Whitford, of a sudden fever — so it was said.
> *[In truth, Cedric Dyve had murdered him.]* That same year, Warin Stafford
> accused Simon Mandeville of the death of his father. *[He was innocent.]*
> In 1180, Merek Esturmy took vengeance for Arnaud Stafford, killing Simon
> Mandeville. It became a blood feud between the Esturmy and the Mandeville.
> … In 1198, peace came at last when William Mandeville married Emma Esturmy.

Nobody wrote this story. It emerged from a rivalry, a dishonest man's plot,
a murder disguised as illness, a rumor that blamed the wrong man, and a
grudge carried for ten years. The Atlas lets you walk back that chain:

![An event page: "Why did this happen?" walks back through the causes](docs/images/atlas-why.jpg)

And the legends drift away from the facts. A man who killed one rival in a
duel becomes, over five generations of retelling:

> c. 1082 "Gerard Thatcher of Dalbury slew 2 men…" *(exaggerated)* →
> c. 1136 "…slew 40 men…" → c. 1161 "a knight of Dalbury slew 40 men…"
> *(distorted)* → c. 1190 "…and in the end slew a giant that plagued
> Dalbury." *(invented)*

## What is simulated

| Area | Depth |
|---|---|
| **Peoples** | Two to four cultures per world (Anglo-Norman, Norse, Welsh, Occitan flavours) with their own names, laws (sons only, daughters too, or the ablest kinsman elected) and leanings; they hold regions, prefer to marry their own, rebel against foreign kings, and slowly absorb each other |
| **Geography** | Procedural continent (noise terrain, biomes, rivers); settlements on fertile land, rivers and coasts; carrying capacity; road and sea routes |
| **Population** | Background population per settlement growing toward its capacity; famines caused by overcrowding; plagues spreading along routes; famine migration |
| **People** | Monthly births, marriages and deaths for every notable person: age-based mortality, childbirth, kinship rules, mourning, younger sons marrying late, celibacy, infertility, commoners marrying in |
| **The record** | Like a chronicle, it follows people who matter (heads, heirs, lords, people caught up in events). Others fade from the record; new families rise; younger sons found cadet branches. The cast stays stable over centuries |
| **Houses & titles** | Heads and primogeniture, extinction; a lordship per settlement and a few kingdoms; inheritance through the female line, royal grants, elections, **usurpation** of weak heirs |
| **Personality** | Six inherited traits (ambition, vengefulness, greed, boldness, piety, honesty) that drive decisions; families have temperaments |
| **Conflict** | Rivalries, duels, murder plots (often **secret**), **false accusations**, grudges inherited across generations (widows raise sons to avenge), vengeance, **blood feuds**, peace marriages, executions, exile |
| **War** | Kings declare war out of ambition, grudges or to recover lost lands; battles at border lordships; conquest, dispossession, castles slighted; peace |
| **Private lives** | Friendships (friends avenge friends), secret affairs, betrayal by a friend, **hidden parentage**: some heirs are not of their house's blood |
| **Intrigue** | **Secrets** with witnesses and gossip; **blackmail**; revelations out of spite or conscience; **deathbed confessions**; bastards challenged for their inheritance; **conspiracies** that recruit the target's enemies, are betrayed by informers, and strike at a feast or a hunt |
| **Love** | Falling in love, love matches vs. arranged marriages, **forbidden love** (feuding houses, unequal rank), elopements, heartbreak, old loves rekindled, death from grief |
| **Women** | Kingdoms with male-preference succession (heiresses, **queens in their own right**), **regent mothers** who resist usurpers, scheming mothers who poison the heir, widows who poison or accuse, peacemakers, abbesses |
| **Politics** | Vassal loyalty (kinship, grudges, distance, a greedy or hoarding king), **rebellions** that depose kings, found new kingdoms or end in confiscation; royal marriage alliances; claims through blood; taking a capital takes the crown |
| **Economy** | Resources from the land, trade from roads, ports and rare goods (hubs grow rich); houses live by an occupation (lords, merchants, craftsmen, knights, yeomen); rents, taxes, upkeep; **poverty kills**, dowries, money marrying blood, debts, defaults, ruined lords selling land to merchants who become nobles |
| **Artifacts** | Crowns and seals, named swords, rings and brooches passed mother to daughter, reliquaries, tapestries — made by named craftsmen, then inherited, looted, lost on battlefields, stolen, sold, buried in tombs or hidden in hoards; each keeps its **full chain of owners** (loot with lore for games) |
| **Villages** | Daughter villages founded under land pressure, often **named after their founder**; burned in wars, emptied by plague and famine, abandoned on poor soil or **cleared for sheep**; resettled later — each a dig site with its layers |
| **Minds** | Who **knew** each secret and how, **rumours** that blame the wrong man, and a ledger of **goals** (vengeance, plots, blackmail, lost loves) with how each ended — and what people never knew about their own lives |
| **Places** | Family chapels, abbeys, convents, castles, battlefields; burials — every chapel is a row of tombs to excavate |
| **Legends** | Heroes, ghosts, saints, haunted battlefields, plague curses; tales drift each generation (exaggeration, forgotten names, shifted blame, monsters, miracles), each version labelled true / exaggerated / distorted / invented |

People are remembered by **epithets** earned from their public deeds
(*the Usurper*, *the Bold Lover*, *the Stern*, *Hamon Dyve II*).

A typical dev world (30 settlements, 200 years) has ~12,000 recorded lives,
~35,000 events and ~40 legends, and takes ~2 seconds to generate. The
showcase world (60 settlements, 300 years) has ~36,000 lives and ~100,000
events.

**How it works, system by system, with the actual rules and what is not
simulated yet: [docs/HOW_IT_WORKS.md](docs/HOW_IT_WORKS.md).**

**Live test build of the Atlas:** https://laurentlb.github.io/strata/ (rebuilt
by GitHub Actions on every push; work in progress).

## Try it

Requires Node.js 20+.

```
npm install
npm run atlas -- --seed 7 --years 300 --settlements 60 --households 180
```

This simulates a world and builds the website into `dist/atlas/`. Serve that
folder with any static web server (for example `python -m http.server -d dist/atlas`)
and open it in a browser. Other entry points:

```
npm run sim -- --seed 1                    # one world → runs/seed-1/ (history.json, stats, report, stories.md)
npm run stories -- runs/seed-1 --top 10    # the best stories, told as prose
npm run inspect -- runs/seed-1 --bio 1693  # a biography
npm run eval                               # evaluate 8 worlds against 52 plausibility and story targets
```

## The Atlas

A static website (no server code) built from one world: a parchment map whose
kingdoms change as you drag the timeline, the best stories on the front page,
**a history book** of the whole world (chapters cut at its turning points:
kingdoms and rulers, wars, rebellions, plagues, the land, wealth and peoples;
the map follows the chapter you read — [example](docs/examples/history-seed7.md)),
**the world in numbers** (Civilization-style charts of population, wealth,
kingdoms, peoples and turmoil, decade by decade, and a hall of records),
**open cases** (unsolved murders, secret fathers, thefts: read the evidence,
name the guilty, then see the truth), a map that shows kingdoms or peoples,
guided tours that step a story across the map, a page for each quarter-century
of history, and a page for every person (with family tree), house (with its
fortune), place (with its economy), tomb, treasure, legend and event. Every
event page answers *why did this happen?* by walking back through its causes.
Hidden truths (secret murders, true fathers, what really happened behind a
legend) appear as *dig here* marks for the reader to uncover.

Data is split into chunks: a visitor first loads ~1.6 MB (≈400 KB
compressed), then a few small files per page. See [docs/DEPLOY.md](docs/DEPLOY.md).

## The history file

The simulation is a pure function: `(seed, config, content) → history`. The
history is a JSON document (schema v8): terrain, settlements, routes, houses
(with successive heads), titles (holders and realm over time), sites (with
burials), legends (versions with truth labels), artifacts (owners and fate), figures (traits, family,
hidden biological father, burial, death or fading) and events. Every event has
a time, a place, participants with roles, and the ids of the events that
caused it.

Full reference: [docs/HISTORY_FORMAT.md](docs/HISTORY_FORMAT.md). That file is the product: the Atlas, the biographies and the stories are all
derived from it, and a game developer could ship it as the lore of a game —
its `artifacts` list, for example, is a ready-made loot table where every
item has a maker, a value, a chain of owners and a resting place.

## Design choices

- **Deterministic and portable.** Same seed, same world, on any machine. A
  seeded PRNG with one stream per subsystem, integer arithmetic, plain data:
  written in TypeScript, but meant to be portable to C++ or Rust.
- **Causes are first-class.** Every event links to what caused it; stories
  and the "why?" navigation come from these links.
- **Characters act on beliefs, not on the truth.** A grudge targets the man
  who was *accused*, who may be innocent. This is the main source of tragic
  stories, and of the archaeologist's work.
- **Story density over physical detail.** The simulation works at the level
  where stories emerge (people, families, titles) and abstracts the rest.
- **Data-driven.** Tunables, names and rates live in `content/medieval/`, so
  the setting can be changed without touching code.
- **Templates, not language models,** for all text: deterministic, free,
  translatable.
- **Measured and read.** Each change is evaluated on 8 worlds against
  invariants and 52 targets, and the output is read. What each experiment
  taught is in [docs/FINDINGS.md](docs/FINDINGS.md).

## Status

Research prototype. Next steps are listed in [STATUS.md](STATUS.md): open
cases and earned secrets in the Atlas, dig-site views with tomb inscriptions
and artifacts, unreliable in-world sources, more cultures, and scaling to a
500-year world.

## Repository layout

```
src/core/          the simulation (pure): rng, terrain, world state, schema
  systems/         geography, disasters, demography, houses, titles, drama,
                   war, social, sites, legends
src/analysis/      statistics, invariant checks, story sifting
src/narrate/       kinship labels, biographies, story prose
src/atlas/         builds the website data from a history
src/cli/           command-line tools: run, eval, sweep, compare, inspect, stories, atlas
atlas/web/         the website (HTML, JS, CSS)
content/medieval/  tunables and name lists for the medieval setting
eval/              evaluation targets and baseline
docs/              documentation (below)
```

## Documentation

- [docs/HOW_IT_WORKS.md](docs/HOW_IT_WORKS.md) — how a world is generated, rule by rule
- [docs/WRITING.md](docs/WRITING.md) — how the English text is generated, and what makes it readable
- [docs/KNOWLEDGE.md](docs/KNOWLEDGE.md) — secrets, who knows them, rumours and false beliefs, goals
- [docs/HISTORY_FORMAT.md](docs/HISTORY_FORMAT.md) — the history file, field by field, and how to customize a world
- [docs/FINDINGS.md](docs/FINDINGS.md) — research notebook: experiments, numbers, lessons
- [docs/WORKFLOW.md](docs/WORKFLOW.md) — running, evaluating and comparing worlds
- [docs/DEPLOY.md](docs/DEPLOY.md) — building and uploading the Atlas
- [docs/VISION.md](docs/VISION.md) — goals and audiences
- [docs/DESIGN.md](docs/DESIGN.md) — original architecture notes
- [docs/DECISIONS.md](docs/DECISIONS.md) — decision log
- [STATUS.md](STATUS.md) — current state and next steps
