# Lessons

The project's memory of mistakes. Read "Active rules" before every task. Add an entry in the same PR whenever something goes wrong (see "Learning loop" in `CLAUDE.md`).

## Active rules

Rules from recent lessons that have not yet moved into `CLAUDE.md`, a `docs/*` file or an automated check. Each links to the lesson that created it. At each milestone retro, rules that have proved themselves move into the matching doc (and leave this list); rules that turned out wrong are deleted.

None now.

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

### L-139 · 2026-12-27 · ci, food · A test of moving a meal failed between 1 and 5 in the morning
- **What happened:** `e2e/move-meal.spec.ts` failed on every run at 04:35 UTC, on `main` too, while CI had been green at 18:30.
- **Root cause:** the test seeds a lunch an hour before now. A meal of the small hours keeps its clock time on the day before (`movedMealTime`), so the test's 13:00 is right only later in the day. `docs/conventions.md` already asks for a fixed clock.
- **Fix:** the test runs at a fixed 14:00 in Kuala Lumpur; PR `m7/38-tab-switch-no-blank`, whose CI it would have failed.
- **Prevention:** "Testing" in `docs/conventions.md`: a test whose result depends on the hour sets the clock; `earlierToday()` is only for tests that depend on the day.
- **Status:** documented

### L-138 · 2026-12-27 · ui · Every tab switch flashed an empty screen
- **What happened:** bw found that switching tabs flashes on the iPhone. The 60 fps recording showed, on each of the ten switches, 1 to 5 frames (17 to 83 ms) with the new title and nothing under it.
- **Root cause:** Next removes the old page as soon as the new one opens, and the new one shows its cards only after its reads (`SettleGate`). The gate had solved cards that push each other, and its empty frames counted as no layout shift. The walk of M7-35 filmed the tabs too, but its tests asked whether what appears moves, not whether anything is there.
- **Fix:** M7-38, PR `m7/38-tab-switch-no-blank`: the old screen stays in front until the new one has read its data.
- **Prevention:** `e2e/steps-in-place.spec.ts` switches through the tabs and finds one title with its cards in every frame; it fails on the build before.
- **Status:** guarded

### L-137 · 2026-12-25 · ui · An unseen tap layer took 4 px from the button below it
- **What happened:** `main` went red after PR #474, so neither part of M1-35 was deployed: on two of the six devices "+" on a past workout took taps on 40 px instead of 44. The pull requests had passed.
- **Root cause:** the change button (PR #473) is drawn 20 px high and takes `tap-area`, whose layer reaches 12 px below it, while the sets stood 8 px below. The page test sees it only where a set wraps to stand under that button, which depends on the screen width and the weights; pull requests run two of the six devices.
- **Fix:** 12 px between the lines of an exercise's card in the summary.
- **Prevention:** `e2e/change-exercise.spec.ts` measures the room below the button on every device, whatever stands there; "Tap targets" in `docs/design-system.md` states the distance `tap-area` needs.
- **Status:** guarded

The lessons up to L-136 are archived.

## Retros

At the end of each milestone, append a short retro here:

```md
### Retro M0 · YYYY-MM-DD
- Lessons this milestone: L-00x, L-00y
- Promoted to rules: …
- Rules removed or rewritten: …
- What slowed us down most / what to try next milestone: …
```
