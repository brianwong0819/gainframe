# Lessons

The project's memory of mistakes. Read "Active rules" before every task. Add an entry in the same PR whenever something goes wrong (see "Learning loop" in `CLAUDE.md`).

## Active rules

Rules from recent lessons that have not yet moved into `CLAUDE.md`, a `docs/*` file or an automated check. Each links to the lesson that created it. At each milestone retro, rules that have proved themselves move into the matching doc (and leave this list); rules that turned out wrong are deleted.

None at the moment: the review of 2026-12-24 after M7-23 found every rule from L-107 to L-116 in its doc or guarded by a test.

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

### L-122 · 2026-12-24 · tooling · The intro page's picture script had stopped working
- **What happened:** `scripts/about-shots.ts` timed out waiting for the "做满" hint, and the task's entry blamed the plan day. Walked through on seven days, both plan days always had the hint, inside an exercise that was closed.
- **Root cause:** M1-22 keeps one exercise open at a time; the script still expected every exercise open. No check runs the script, and its last run was the day before. Once it opened the right exercise it finished but cut a card without its sets, still faded out, which only looking at the picture showed.
- **Fix:** the PR `m7/25-small-faults`: the script opens each exercise until one has the hint and waits for its sets to show.
- **Prevention:** rule in "Tests" of `docs/conventions.md`: a change to a screen these scripts open runs them. Not a CI job, since it would take a minute of each run for pictures cut a few times a year.
- **Status:** documented

### L-121 · 2026-12-24 · food, ui · The Food tab's entry button moved under the tap
- **What happened:** `food.spec.ts` failed once on `main` (issue #430): a tap on "手动添加" opened nothing. Sampled frame by frame on the sample, the button appeared at 317 px and stood at 418 px about 70 ms later.
- **Root cause:** the page waited for the day and the targets only. The meal offer and the usual foods read their own data and stand above the entry buttons. Today and Progress had the gate for this (L-070, L-076); the test of it did not open the Food tab.
- **Fix:** the PR `m3/food-tab-in-place`: the tab's cards are in a `SettleGate`.
- **Prevention:** `e2e/layout-shift.spec.ts` loads the Food tab with the sample and fails when a card or button moves (it failed before the fix).
- **Status:** guarded

### L-120 · 2026-12-24 · ai · The coach would have named another next day than the app
- **What happened:** the review of M1-25 found that `cutShort` got only completed sets on the server, where every workout then looks complete.
- **Root cause:** `readUser` leaves out the sets not done, which no rule had needed before; the types of both logs are the same, so nothing failed.
- **Fix:** the M1-25 PR: `get_plans` reads the sets not done as well.
- **Prevention:** `toolbox.int.test.ts` ends a workout at half and below half of its sets and checks the day the coach names.
- **Status:** guarded

### L-119 · 2026-12-24 · tooling · A failed build left the old app under test
- **What happened:** the new M1-25 spec passed with its rule switched off. The builds before it had failed on a temporary spec's type error, a pipe to `tail` hid that, and Playwright tested the export of an earlier build.
- **Root cause:** a pipe returns the exit status of its last command, and a failed `next build` leaves the old `out/` in place.
- **Fix:** the M1-25 PR; the runs were repeated on builds that had succeeded.
- **Prevention:** "Before pushing" in `docs/conventions.md`: the build and the run are joined with `&&`, without a pipe after the build.
- **Status:** documented

### L-118 · 2026-12-24 · ui · A tapped row still looked pressed after swiping back
- **What happened:** bw's recording: the row "每周总结" on Progress opens its page; swiping back from the screen's edge shows the row still shrunk to 0.96, and about half a second later it jumps to full size. The test below found the same for a row, a tab and a button.
- **Root cause:** when a history entry is added, WebKit takes a picture of the page as last painted (`WebPageProxy::recordNavigationSnapshot`) and shows it during the swipe back until the page has drawn again. Next adds the entry within a few frames of the tap, before the press has sprung back. No test looked at the moment a page is left.
- **Fix:** PR `m1/29-tap-effect-after-back`: a control that opens a page is released without a spring, and the page opens once two frames in a row found every control at rest. The first attempt overrode the pressed look with an `!important` CSS rule: it passed in Chromium and failed 4 of 6 cases in CI's WebKit, because Motion runs the release as a browser animation, which the rule does not reliably stop there. Ending that animation from outside failed too: Motion restarts it each frame. Change a Motion value through Motion's own `transition`.
- **Prevention:** `useOpenPage` is the way to open a page from code (`router.push` is a lint error) and `<PressableLink>` uses it; `e2e/open-page.spec.ts` reads what the screen shows when the entry is added (6 of 6 cases failed before the fix). Rule in "Motion" of `docs/design-system.md`.
- **Status:** guarded

### L-117 · 2026-12-24 · food · An amount within the gram limit could still not be saved
- **What happened:** the self-review of M3-16 found that 1,500 g of whey powder was accepted into a meal, and saving then failed without a word: its protein is over the item schema's limit.
- **Root cause:** only the typed field (grams) was checked against the schema, not the figures worked out from it.
- **Fix:** the M3-16 PR.
- **Prevention:** `fitsMealItem` (`features/food/grams.ts`) checks the whole portion, for the sheet and for the plus button; `e2e/food.spec.ts` types 1,500 g of whey powder.
- **Status:** guarded

## Retros

At the end of each milestone, append a short retro here:

```md
### Retro M0 · YYYY-MM-DD
- Lessons this milestone: L-00x, L-00y
- Promoted to rules: …
- Rules removed or rewritten: …
- What slowed us down most / what to try next milestone: …
```
