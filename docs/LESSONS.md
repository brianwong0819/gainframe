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

### L-136 · 2026-12-25 · ai, ui · The walk of every flow had left out the AI answers on their way
- **What happened:** M7-35 filmed the AI screens only with stored answers. With made-up replies that arrive in parts, four more faults showed: the coach's text jumped 30 px up as the answer ended, the photo and the meal types moved 11 px down as the estimate arrived, the screen was blank while the food table loaded, and on saving a meal the line about today counted it twice.
- **Root cause:** the ordinary build has no sign-in, so its AI calls never start, and no test streamed a reply.
- **Fix:** M7-36, PR `m7/36-ai-steps`.
- **Prevention:** `e2e/ai-steps.spec.ts` runs the build with sign-in against replies made up in the test, and samples every frame. No model is called.
- **Status:** guarded

### L-135 · 2026-12-25 · ci, infra · Five device tests failed once on main, and a planned alarm would have rung on every refusal
- **What happened:** issue #457 collected five tests that failed once and passed on the retry. Separately, M7-33 planned to add the pre sign-up trigger's log group to `runtime_failure_log_groups`, whose pattern matches "Invoke Error", the line the runtime writes for a refused sign-up.
- **Root cause:** two tests lost a tap to something that moved after it could be tapped (the confirm screen of an estimate; the data page). Three acted on the page they were leaving (L-128 again): the next tap or check matched a link or a list item that both pages have. The alarm task was written without reading the variable's description, which ruled the plan out.
- **Fix:** M7-33, PR `m7/33-small-faults`; the data page by M7-35 (PR #468).
- **Prevention:** `e2e/layout-shift.spec.ts` covers the confirm screen; the three tests wait for the next page's address. The trigger has its own pattern (`refusing_log_groups`).
- **Status:** guarded

### L-134 · 2026-12-25 · motion, ui · Fifteen faults that no picture of a page at rest shows
- **What happened:** bw asked for a walk through every flow after the effects of L-131. Filming about 180 steps frame by frame found 15 places where something stood wrong for 50 to 300 ms: a digit that rolled away beside its successor, the page showing under an opening sheet, a sheet that collapsed and sprang back between two days, buttons that moved after the page had appeared.
- **Root cause:** screenshots and the layout tests look at a page at rest, and `layout-shift.spec.ts` only at six page loads. Two causes repeat: a part read later than the part above or beside it, and a view that shows nothing while its next content is read. `popLayout` had a third: Motion holds a leaving element where it was on the screen, not in its place.
- **Fix:** M7-35, PR `m7/35-walk`.
- **Prevention:** `e2e/steps-in-place.spec.ts` samples every frame of a step (seven tests, each red on the build before), and `today-energy.spec.ts` checks that a rolling digit stays inside its number whatever way it is laid out; rules in "Motion" in `docs/design-system.md` and "React" in `docs/conventions.md`.
- **Status:** guarded

### L-133 · 2026-12-25 · ai, workout · The coach's tools never learned about timed sets
- **What happened:** the review after M7-32 found that the coach was told a 20-minute run was 0 kg for 0 reps, and that a weekly plank had never been trained.
- **Root cause:** the tools (M6-02) were built before timed and cardio sets (M1-14 came later in build order). M1-14 changed what a set can hold and updated the app's readers, not the server's; the tools' tests seed only weight and reps.
- **Fix:** M6-06, PR `m6/06-coach-holds-cardio`.
- **Prevention:** `coach/log-types.int.test.ts` runs the tools over one exercise of each log type; rule in `docs/conventions.md`: a change to what a logged row can hold is checked in the server's readers too.
- **Status:** guarded

### L-132 · 2026-12-25 · ci, food · A test took hold of a row of the day it was leaving
- **What happened:** `motion.spec.ts` ("a meal row moved a little") passed when it was written (M7-32) and failed on both devices in the pull request of M3-18, which does not touch that screen: the row it had found left the page.
- **Root cause:** on the Food tab the heading changes with the tap on "前一天", but the day before keeps its meals on the page until the new day is read, 77 to 92 ms in two local runs. The test took the first row at once. The sample has a meal today only from some hour on, so whether there was an old row to find depended on the time of day.
- **Fix:** the pull request of M3-18.
- **Prevention:** the test waits until today's first row has left; the rule on taps in `docs/conventions.md` now covers a change of day.
- **Status:** documented

### L-131 · 2026-12-25 · motion, workout · Finishing a set or a workout threw particles from the wrong place
- **What happened:** bw found the motion after "finish" odd, cheap and out of place on the iPhone.
- **Root cause:** the effects took their size and place from an element's box. They were drawn for the prototype's round check and progress ring; on the full-width button the dust circled a 160 px radius, and on the summary, which has no ring, they were pinned to the record count. No test or review looked at frames of them. M7-32 looked for motion that was missing or uneven, not for motion that should not be there.
- **Fix:** M7-34, PR `m7/34-calm-finish`: the canvas effects are gone.
- **Prevention:** rule in "Motion" in `docs/design-system.md` and `docs/design/workout.md`; `e2e/summary.spec.ts` fails when a canvas is drawn over the workout.
- **Status:** guarded

### L-130 · 2026-12-25 · motion · A meal row let go halfway stayed there
- **What happened:** bw asked whether the app's effects share one code. On the Food tab a row dragged 20 px and let go stayed 20 px off its place. A sheet dragged a little took 780 ms to return, not the 395 ms of `std`, and switches, segments, chips and four of the lists that open in place changed with no motion.
- **Root cause:** the presets were a rule in prose. The row's spring ran only when its `open` changed, and Motion's own drag spring, slower than ours, ran where none was named.
- **Fix:** M7-32, PR `m7/31-one-motion`.
- **Prevention:** lint rejects motion numbers outside `motion.ts` and Tailwind's transition classes; `motion.test.ts` checks `globals.css`; `e2e/motion.spec.ts` drags a row and lets go.
- **Status:** guarded

### L-129 · 2026-12-25 · ui, pwa · Two cards offered the same update
- **What happened:** after a release that raised the sync version, bw saw "Update the app" and "A new version is ready" one above the other on Today.
- **Root cause:** the two cards were built apart (M2 backup, M1 update prompt) and each decides alone whether to show. The state in which both do, too old to back up with the release already downloaded, had no test.
- **Fix:** M7-31, PR `m7/31-one-update-card`.
- **Prevention:** `e2e/update-card.spec.ts` asserts one update button on Today in that state.
- **Status:** guarded

### L-128 · 2026-12-24 · ci · A test acted on the page it was leaving, and main could not deploy
- **What happened:** `new-day.spec.ts` ("Progress left open overnight") failed twice on one device in main's CI after M3-17, so the deploy was skipped. The next merge (M2-13) went in before anyone saw it.
- **Root cause:** after the tap on Progress the test waited for a heading "蛋白质" and for no protein link. Today has that heading and no such link, so both passed before the navigation finished: in 12 of 12 local runs the "next morning" event fired on Today. When Progress had rendered but not yet mounted, it kept the evening's date.
- **Fix:** PR `m7/new-day-test`: the test waits for a sentence only Progress shows.
- **Prevention:** rules in `docs/conventions.md`: after a navigation, wait for something the page being left does not have; before starting a task, look at main's last CI run (`start-task`).
- **Status:** documented

### L-127 · 2026-12-24 · workout, ui · The speed test watched for busy pages, not for late answers
- **What happened:** with two years of log a tap on the weight shows its figure after about 0.4 s, and 0.8 s on a slowed CPU; with eight weeks it is 0.1 and 0.3 s. M7-16 had made long logs fast and its test stayed green. The in-depth review saw the late rest sheet but not that every weight tap has the same cause.
- **Root cause:** `e2e/long-log.spec.ts` measures the longest task while a page loads. The delay here is hundreds of small database reads with the main thread idle, after a tap, which is neither.
- **Fix:** M1-32, PR `m1/32-fast-taps`.
- **Prevention:** `e2e/workout-reads.spec.ts` counts the rows a tap on a set reads, which does not depend on the machine, with eight weeks and with two years of log. The rule for other pages is in "React" in `docs/conventions.md`.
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
