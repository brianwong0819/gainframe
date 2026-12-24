# Lessons

The project's memory of mistakes. Read "Active rules" before every task. Add an entry in the same PR whenever something goes wrong (see "Learning loop" in `CLAUDE.md`).

## Active rules

Rules from recent lessons that have not yet moved into `CLAUDE.md`, a `docs/*` file or an automated check. Each links to the lesson that created it. At each milestone retro, rules that have proved themselves move into the matching doc (and leave this list); rules that turned out wrong are deleted.

None at the moment: the review of 2026-12-24 found every rule from L-102 to L-106 in its doc or guarded by a test, after moving L-105's into `docs/conventions.md`.

Lessons whose rule is written in a doc or guarded by a check are in [archive/lessons.md](archive/lessons.md), with their numbers and area tags; search it for the area you are about to touch (`· ui ·`). Where each rule now lives: [archive/lessons-promoted.md](archive/lessons-promoted.md). Past retros: [archive/retros.md](archive/retros.md).

## How to write a lesson

Copy this block to the top of the log. The number is one above the highest in this file or the archive. Keep it short; the point is the rule change.

```md
### L-000 · YYYY-MM-DD · <area tag> · <one-line title>
- **What happened:** the symptom, and how it was noticed (bw / CI / review / prod).
- **Root cause:** why it happened — the actual reason, not "a typo". Was a rule missing, unclear, or ignored?
- **Fix:** PR or commit.
- **Prevention:** what changed so it cannot recur — prefer a lint rule, test, type, CI check or hook; else a doc rule (name the file).
- **Status:** guarded (automated check) | documented (prose rule) | open
```

Area tags: `workout`, `food`, `sync`, `auth`, `ai`, `infra`, `ci`, `ui`, `motion`, `i18n`, `pwa`, `tooling`, `process`.

## Log

_Newest first._

### L-116 · 2026-12-24 · ci · A copied workout overwrote the one it was copied from
- **What happened:** `history-place.spec.ts` failed once on `main`, Pixel 7 (issue #423), and passed on the retry: History listed 311 workouts of 312 for 20 seconds. The app was right; the log held 311.
- **Root cause:** `e2e/two-years.ts` gives each copy of a sample row the row's ID with a fixed variant digit and the copy's number (1 to 12) in place of 14 random bits. A sample row whose own bits already read so is overwritten by its copy. For the 24 workouts that is 24 × 12 / 16,384, or 1.8% of the runs, and it happened in 1 of 40 local runs.
- **Fix:** PR `m7/two-years-ids`: a copy's ID is version 8, which the app never makes.
- **Prevention:** the rule is under "Tests" in `docs/conventions.md`: a seed that derives IDs marks them so that they cannot equal a real one.
- **Status:** documented

## Retros

At the end of each milestone, append a short retro here:

```md
### Retro M0 · YYYY-MM-DD
- Lessons this milestone: L-00x, L-00y
- Promoted to rules: …
- Rules removed or rewritten: …
- What slowed us down most / what to try next milestone: …
```
