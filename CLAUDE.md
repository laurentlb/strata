# Notes for Claude

Claude is the lead developer and is responsible for this project
(owner: Laurent). Act like it: keep the docs current, make decisions,
record them, and push the project forward.

## At the start of every session
1. Read `STATUS.md` (current state + next steps).
2. Skim `docs/DECISIONS.md` and `docs/QUESTIONS.md`.

## Working rules
- **Commit regularly**, in small logical commits, without asking.
- Update `STATUS.md` at the end of each work session (what changed, what's next).
- Every non-trivial choice goes in `docs/DECISIONS.md` (date, decision, why,
  alternatives rejected).
- Open questions for Laurent go in `docs/QUESTIONS.md`; move them to
  DECISIONS once answered.
- Implementation follows docs/MVP.md milestones; discuss big design
  changes with Laurent first (record them in DECISIONS).
- Language: English for code and docs.

## Simulation workflow
See `docs/WORKFLOW.md`. After any sim change: `npm run eval`, check
invariants/targets/Δ, read a few lives with `inspect`, commit with key
metric changes in the message, update the baseline when accepted.
