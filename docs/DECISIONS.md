# Decision log

Format: date — decision — why — alternatives considered.

- **2026-11-30** — Project created at `C:\Laurent\git\worldsim`, docs-first,
  no code until MVP scope is agreed. — Laurent wants to discuss design and
  goals before coding.
- **2026-11-30** — Web viewer is the first deliverable/showcase; JSON export
  and engine embedding come later but must shape the architecture
  (deterministic core, versioned history schema, separate narration layer).
  — From Laurent's stated use-cases and priorities.
- **2026-11-30** — Main reference: *Diol / Diel / Dial*, an interactive
  encyclopedia of a generated world created in 2015 by James Ryan (AI &
  generative narrative researcher; also known for *Talk of the Town* and his
  thesis on curating simulated storyworlds). Dwarf Fortress Legends mode is a
  secondary reference. — Laurent's answer.
- **2026-11-30** — Setting: **medieval, on a procedural map** for the
  prototype. Setting must become customizable later, so keep setting-specific
  content (names, professions, titles, event flavors) in data files. —
  Laurent's answer.
- **2026-11-30** — Language: **TypeScript** for the prototype (core + web
  viewer). — One language for simulation and the web atlas; Python was the
  alternative. Write port-friendly code (see DESIGN.md).
- **2026-11-30** — Narration: **templates only** (no LLM) for now. — Keeps
  determinism, zero cost.
- **2026-11-30** — Website: **one or a few large, pre-generated, curated
  worlds**, not live in-browser generation. — Laurent's answer. Consequence:
  generation can be slow-ish (minutes OK); viewer must handle large data
  (lazy loading / splitting the history into chunks).
- **2026-11-30** — Open source assumed in spirit; repo stays private, no
  license yet. — Laurent's answer.
- **2026-11-30** — Scale: 500 years, ~20k notable figures, ~200
  settlements, one continent (reached progressively; dev starts small).
- **2026-11-30** — Atlas v1 includes the **visual map + timeline slider**.
- **2026-11-30** — Realism: plausible medieval demographics, plus "drama
  knobs" in config.
- **2026-11-30** — No real fantasy, but **characters imagine** legends,
  saints, curses, religion. Implemented via the memory/rumor system (beliefs
  drift over retellings and generations). Gives a "legend vs. truth" view.
- **2026-11-30** — Name: **Strata** (simulator), **Strata Atlas** (viewer).
  Strata = layers of history, archaeology metaphor; short. Repo dir stays
  `worldsim`. Check availability/trademark before going public. — Laurent
  delegated the choice. Rejected: Palimpsest (hard to spell), Chronicle
  (generic).
- **2026-11-30** — From Laurent's Gemini notes, adopted: bounded subjective
  memories, trait axes, affinities, settlement/route graph, rumor
  propagation, story sifter patterns, stories-first landing page, causal
  links, URL state, monthly ticks, invariant tests. Changed: TypeScript not
  Python; integer stats not floats; beliefs can be event causes. See
  docs/notes/2026-11-30-gemini.md.
- **2026-11-30** — Trait axes: ambition, vengefulness, greed/generosity,
  boldness/caution, piety, honesty (integers -100..100).
- **2026-11-30** — Map look: parchment / hand-drawn atlas style.
- **2026-11-30** — Social rules (succession, gender roles, inheritance,
  residence after marriage) are per-culture data; showcase world has
  varied cultures.
- **2026-11-30** — Implementation starts with **tooling & workflow first**:
  multi-seed evaluation, statistics, invariant checks, baseline comparison,
  inspection of individual lives. — Laurent: feedback loop needed to
  iterate, fix, revert.
- **2026-11-30** — Population regulation: **carrying capacity** per
  settlement (famine/mortality/migration pressure) **plus fading**: figures
  who matter to no story fade into the background population; biographies may
  end with "fate unknown". — Laurent agreed.
- **2026-11-30** — Eval also produces an **HTML report** (charts, targets,
  deltas vs baseline).
- **2026-11-30** — Working mode: Claude acts as researcher — explores
  alternative designs, plays with rules, records findings in
  `docs/FINDINGS.md`; keeps `README.md` current (state, features, choices).
  Goal: an interesting, credible world that is fun for an archaeologist.
- **2026-11-30** — Direction (Laurent's answers): next Atlas feature = **open
  cases** (mysteries with clues, suspects, revealed truth, a journal); next
  simulation depth = **several cultures** (names, languages, laws, customs);
  game developers: **start a little now** (document the history format,
  configurable setting without code, keep the format stable); showcase world
  stays **300 years / 60 towns**.
- **2026-11-30** — Next depth (Laurent's picks): intrigue = **secrets as
  currency** (characters learn secrets: blackmail, disputed successions,
  deathbed confessions) and **conspiracies** (accomplices, opportunities,
  informers, coups); narration = **motives and natural style**,
  **foreshadowing and story structure**, **voices** (speech, oaths, epitaphs,
  a biased chronicler), **human consequences**.
