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

### L-139 · 2026-12-27 · pwa · A lost connection was recorded as an error
- **What happened:** bw switched airplane mode during the check walk and Diagnostics listed `api /` "Load failed".
- **Root cause:** a failed `fetch` counted as expected only when `navigator.onLine` was false, and Safari can still report true when a request is lost on the way.
- **Fix:** M7-39.
- **Prevention:** the request itself raises `ConnectionError` (`apps/web/src/api/connection-error.ts`), which `reportError` leaves out; unit tests cover a lost request while the device reports being online.
- **Status:** guarded

### L-138 · 2026-12-27 · ci · A page test passed or failed by the hour it ran
- **What happened:** CI failed on PR #479, which does not touch meals: `e2e/move-meal.spec.ts` read 03:29 on a moved meal where it expected 13:00.
- **Root cause:** the spec seeded its meal with `earlierToday()` on the runner's UTC clock. Run before 06:00 UTC, the meal fell in the small hours, and M3-19 keeps the time of such a meal when it moves to the day before. The rule from L-065 covered the day a seed lands on, not the hour.
- **Fix:** the spec fixes its time zone, the meal's time and the browser clock.
- **Prevention:** "Testing" in `docs/conventions.md` asks a spec whose result depends on the time of day to fix the browser clock.
- **Status:** documented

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
