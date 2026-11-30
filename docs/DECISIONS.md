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
