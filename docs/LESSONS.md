# Lessons

The project's memory of mistakes. Read "Active rules" before every task. Add an entry in the same PR whenever something goes wrong (see "Learning loop" in `CLAUDE.md`).

## Active rules

Rules from recent lessons that have not yet moved into `CLAUDE.md`, a `docs/*` file or an automated check. Each links to the lesson that created it. At each milestone retro, rules that have proved themselves move into the matching doc (and leave this list); rules that turned out wrong are deleted.

None at the moment: the review of 2026-12-24 found every rule from L-102 to L-106 in its doc or guarded by a test, after moving L-105's into `docs/conventions.md`.

Promoted at the M1 retro (2026-11-16), so read them where they now live:

| Area | Lessons | Now in |
|---|---|---|
| WebKit and the iPhone: a UI change is done only when CI's WebKit devices are green | L-015, L-016, L-019, L-020, L-023, L-027, L-028, L-029, L-033 | `CLAUDE.md` work loop step 5 |
| e2e tests: wait for stored values, `fill`, sheets, touch swipes, offline by stopping the server, `--repeat-each` | L-024, L-027, L-029, L-033 | "Tests" in `docs/conventions.md` |
| Prerendered buttons that write wait for their data; `useLiveQuery` reads Dexie directly | L-026, L-028 | "React" in `docs/conventions.md` |
| Sheets, back links, Reduce Motion, focus ring, safe areas | L-015, L-018 to L-021, L-023, L-025 | `docs/design-system.md` (Navigation, Sheets, Motion, Screen edges; L-020, L-025 lint- and test-guarded) |
| Measure a visual glitch before fixing it | L-023 | "When things go wrong" in `CLAUDE.md` |
| Read current vendor and platform docs before planning | L-004, L-016 | `CLAUDE.md`, after the context7 rule |
| Steps written for bw (PowerShell, `cd`, prerequisites, masking, home-screen app) | L-001, L-005, L-010, L-011, L-017 | "Environment notes" in `CLAUDE.md` |
| Workflow scripts, AWS CLI output, verifying IAM from the real caller, public logs | L-012, L-013, L-014 | "Workflows" in `docs/infra.md` |
| `pnpm check` last before each commit; verify with the command that proves it | L-002, L-031 | `CLAUDE.md` work loop step 5 |
| Look ahead and mid-milestone review; branch names | L-008, L-009 | `CLAUDE.md` work loop, "Git" in `docs/conventions.md` |
| Actions minutes | L-030 | "Cost watch" in `docs/infra.md` (the repository is public, so the USD 12 cap no longer applies) |
| Deploy only the latest `main` commit | L-022 | guarded in `deploy.yml` |

Promoted at the M4 retro (2026-12-03), covering L-034 to L-059:

| Area | Lessons | Now in |
|---|---|---|
| A wire value both apps use is defined once in `packages/shared` | L-042 | "API" in `docs/conventions.md` (guarded by `token-header.test.ts`) |
| A user's choice the app cannot infer again is a synced row | L-051 | "Data correctness" in `CLAUDE.md` (guarded by `plans.test.ts`) |
| gitleaks before a branch's first push; `**/` deny patterns | L-006, L-050 | "Git" in `docs/conventions.md`, `/finish-task` step 7 |
| Frame-time tests: a percentile plus a stall limit, sampled from the DOM change | L-034, L-054, L-056 | "Tests" in `docs/conventions.md` |
| e2e on card pages, catalog changes, delayed chunks, shared test database | L-036, L-040, L-043, L-058 | "Tests" in `docs/conventions.md` |
| Keyboard-open screens, units on steppers, back links | L-035, L-045, L-046, L-059, L-067 | `docs/design-system.md` (L-035, L-059 test-guarded) |
| Token counts measured, provider schema transforms | L-047, L-057 | "Models and cost" and "Rules" in `docs/ai.md` |
| Dexie upgrades name their own tables | L-048 | "Tests" in `docs/conventions.md` (upgrade tests) |
| Conflict markers, main's run after a merge | L-044, L-049 | "Git" in `docs/conventions.md`; L-049 stays a habit (see the retro) |
| IndexedDB after a cross-site redirect; every user-facing error recorded | L-055 | the lesson; candidate check below |
| Platform bugs cited from the vendor's tracker; PowerShell 5.1 | L-038, L-052 | `CLAUDE.md` |

Promoted at the M5 retro (2026-12-06), covering L-060 to L-064:

| Area | Lessons | Now in |
|---|---|---|
| A rule reads the time of one choice from its own field, not `updatedAt` | L-060 | "TypeScript" in `docs/conventions.md` (guarded for the energy target by `profile.test.ts`) |
| Workout state outlives the page that shows it | L-064 | "React" in `docs/conventions.md` (guarded by `screen-on.test.ts`) |
| Food estimates: the named dish only, local food first, entry names checked in code | L-061, L-062, L-063 | "Food estimates" and "Evals" in `docs/ai.md` (L-061 guarded by `nameIssues`) |

Promoted at the M6 retro (2026-12-10), covering L-065 to L-067:

| Area | Lessons | Now in |
|---|---|---|
| Tests that read something outside the test: the real clock in e2e seeds, another file's job in the shared database | L-065, L-066 | "Tests" and "Integration" in `docs/conventions.md` |
| A page whose own text field sits in its bottom dock is fixed to the visual viewport | L-067 | "Coach" in `docs/design-system.md` (guarded by `e2e/coach.spec.ts`) |

Promoted at the M9 retro (2026-12-22), covering L-068 to L-081 (M7, M9 and the M1 to M3 additions between them):

| Area | Lessons | Now in |
|---|---|---|
| Cards and buttons that move while a page loads or under a tap | L-070, L-076 | "React" and "Tests" in `docs/conventions.md` (guarded by `e2e/layout-shift.spec.ts`) |
| A relative change is worked out from the stored row | L-073 | "React" in `docs/conventions.md` (guarded by `e2e/stepper-taps.spec.ts`) |
| `useLiveQuery` with an inline function | L-069 | lint rule |
| Tests that depend on the weekday, two frames or the default timeout | L-068, L-081 | "Tests" in `docs/conventions.md` |
| Food photos: package labels, whole foods, limits stated in the prompt | L-071, L-075 | "Food estimates" in `docs/ai.md` |
| Radius classes, prefilled reps, screenshot size, slow mirror, database wake-up | L-072, L-074, L-077, L-078, L-079 | tests or CI steps named in each lesson |
| What a schedule costs in database hours | L-080 | "Cost watch" in `docs/infra.md` (guarded by `nudge-schedule.test.ts`) |

Promoted at the M8 retro (2026-12-22), covering L-082 to L-092:

| Area | Lessons | Now in |
|---|---|---|
| Rules tested only on tidy fixtures: partly logged days, weekly sets against a plan's, odd weights, split slots, warm-ups, breaks, partial records | L-082 to L-088 | "Tests" in `docs/conventions.md` (guarded by `awkward-log.test.ts` since M9-12) |
| Outside data checked in every cell | L-089 | "Tests" in `docs/conventions.md` (guarded by `strength-norms.test.ts`) |
| A card with its own read on a page without a gate | L-090 | "React" in `docs/conventions.md` (guarded by `e2e/layout-shift.spec.ts`) |
| A time limit is tried by the clock | L-091 | the CI step |
| Screens judged on two years of log | L-092 | "Tests" in `docs/conventions.md` (guarded by `e2e/long-log.spec.ts`) |

Checked at the review after M1-18 (2026-12-23), covering L-093 to L-101:

| Area | Lessons | Now in |
|---|---|---|
| Tests: reload after a seed, read each new result line, every stop of a stepper | L-093, L-097, L-098 | "Tests" in `docs/conventions.md` |
| Rules over an awkward log, shares that do not divide evenly | L-094, L-096 | guarded by `awkward-log.test.ts` and `plan-fit.test.ts` |
| Spacing classes outside the scale | L-095 | guarded by `spacing.test.ts` |
| A feature nobody can find | L-099, L-101 | "Tests" in `docs/conventions.md` (pages guarded by `e2e/reachable.spec.ts`) |
| A tap before hydration | L-100 | "React" in `docs/conventions.md` (guarded on every page by `e2e/first-tap.spec.ts`) |

Checked at the review after M3-15 (2026-12-24), covering L-102 to L-106:

| Area | Lessons | Now in |
|---|---|---|
| What the build prerendered: the clock's choice, early typing | L-102 | "React" in `docs/conventions.md` (guarded by `e2e/first-tap.spec.ts`) |
| Two cards that judge the same thing | L-103 | Usability rule 9 in `docs/design-system.md` |
| Dates on a sheet after midnight | L-104 | "React" in `docs/conventions.md` |
| A rule that leaves rows out is applied by every reader | L-105 | "TypeScript" in `docs/conventions.md` |
| Repeated foods | L-106 | guarded by `food-table.test.ts` |

## How to write a lesson

Copy this block to the top of the log. Keep it short; the point is the rule change.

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

### L-115 · 2026-12-24 · ci · A text that fitted in one place did not fit in CI
- **What happened:** the new English check (M7-22) passed in the cloud container and failed in CI twice. The first fix, 8 px of spare room for "a slightly wider browser build", guessed the cause and failed too.
- **Root cause:** the app uses the phone's own font. The container has Inter installed and CI does not, so CI drew DejaVu Sans, 6% wider than Inter and 13% wider than Liberation Sans (measured on one sentence at 13 px). Setting DejaVu Sans locally gave CI's failures.
- **Fix:** PR `m7/22-english-fits`: the check names Liberation Sans, which both have, on a screen narrowed by the difference to Inter.
- **Prevention:** the rule is under "Tests" in `docs/conventions.md`.
- **Status:** documented

### L-114 · 2026-12-24 · ui · A tap on Today right after loading the sample was lost
- **What happened:** `standing.spec.ts` ("the sample leads from Today to the full comparison by taps") failed once in CI on the iPhone SE in M7-22's pull request: after the tap on "进度" the page stayed on Today.
- **Root cause:** the spec tapped as soon as the sample's notice showed. Measured in Chromium at 375 px: the link then moves three more times (866, 585, 646, 787 px) over 100 ms, or 500 ms on a slow machine, as each card reads its data. That the press and the release fell on different elements is inferred from that and L-112; the CI run left no trace of the tap.
- **Fix:** PR `m7/22-english-fits`: the two specs that tap a link there wait for the page's reads (`dataLoaded`).
- **Prevention:** the rule is under "Tests" in `docs/conventions.md`. The same movement for a person who loads the sample is a follow-up in STATUS.
- **Status:** documented

### L-113 · 2026-12-24 · ui · The workout page moved down a frame after it appeared
- **What happened:** `layout-shift.spec.ts` ("an exercise opens where its row was tapped") failed once on `main`, iPhone 17e, with the row 9 px off, and passed on the retry (issue #418).
- **Root cause:** the header reads the plan day's names after the workout itself. Its first frame had one line, "训练中"; the second had the day and the plan, 8 px taller in Chromium. The test measured the row between the two. The app moved, not the test: a set's check moved under a tap made in that moment.
- **Fix:** PR `m1/22-open-in-place-flake`: the header holds both lines blank until the names are read.
- **Prevention:** a test in `e2e/layout-shift.spec.ts` loads a workout started from a plan and fails when anything in it moves. The page had no such test because the spec covered only pages with cards of their own reads.
- **Status:** guarded

### L-112 · 2026-12-24 · ui · Typed digits joined the old number, and the tap that ended typing was lost
- **What happened:** M1-23 measured two suspicions in WebKitGTK 2.52. "85" typed after a tap on a stepper showing 2.5 gave "285.5", "2.585" or "852.5", depending on where the finger was. A tap from the food search onto "记入…" did nothing: the press landed on the button and the release on the tab bar. The set panel had the same fault between a typed weight and "完成".
- **Root cause:** (1) WebKit places the caret after the focus event, and even after the click, so selecting the text on focus did not last ([WebKit bug 22691](https://bugs.webkit.org/show_bug.cgi?id=22691)). (2) The press moves the focus, the rule for the open keyboard follows the focus at once, and the dock moved 72 px under the finger. iOS hit-tests the press and the release of a tap separately (`completeSyntheticClick` in WebKit's source). Chromium keeps the tap on the pressed button, so local runs passed, and the first was even noted in a test ("where a tap leaves the caret differs by engine") without asking what the user gets.
- **Fix:** PR `m1/23-typing-quick-taps`: `useNumberField` selects again in the task after the click, and `data-typing` changes the layout only once the tap has ended. A first version kept the `:focus` rule and blocked it from a `focusin` handler; the browser had already laid the page out for the keyboard by then, which stopped the coach's conversation from following its end (`e2e/coach.spec.ts` caught it).
- **Prevention:** `e2e/leave-field.spec.ts` fails without either fix; the rules are under "React" and "Tests" in `docs/conventions.md`.
- **Status:** guarded

### L-111 · 2026-12-24 · ui · The film's play button lay under the video in WebKit
- **What happened:** after L-110's fix, CI's iPhone SE never requested the film: the tap on the play button did nothing.
- **Root cause:** WebKit gives a `<video>` a layer of its own, painted above later siblings that are not positioned. Measured in WebKitGTK 2.52: the element at the button's centre was the video. Chromium puts the button on top.
- **Fix:** PR `m7/24-intro-video`: the button is `relative`, and the film plays in WebKitGTK after a real click.
- **Prevention:** `e2e/about.spec.ts` taps the button on every device. `docs/conventions.md` says to position anything laid over a video.
- **Status:** guarded

### L-110 · 2026-12-24 · ui · WebKit downloaded a film nobody had played
- **What happened:** the intro film (M7-24, 6 MB) was a `<video preload="none">` with a poster. CI's iPhone SE requested the file as soon as `/about` opened; Chromium did not.
- **Root cause:** `preload` is only a hint in the HTML standard, and a browser may ignore it. The local run has Chromium only, so it could not show this.
- **Fix:** PR `m7/24-intro-video`: the player gets its file on the tap that plays it, behind a play button of our own.
- **Prevention:** `e2e/about.spec.ts` fails when the film is requested before the tap, on every device of the matrix.
- **Status:** guarded

### L-108 · 2026-12-24 · process · A finished fix stayed unmerged for a day
- **What happened:** the review after M3-15 found #400 open since 2026-12-23 with green CI. It fixes a fault bw can meet: the plan editor's sheet shows a day's old name right after a rename. Nine later pull requests were merged past it.
- **Root cause:** the thread was resolved when its first pull request (#399) merged, while its second was still in CI. The next thread looked at STATUS, which did not mention #400, and not at the open pull requests, although "Check before starting" asks for it.
- **Fix:** reported to the coordinator for its own thread to finish.
- **Prevention:** "Close finished threads" in `docs/working-with-claude.md`: before resolving, list the open pull requests and leave none of the thread's own. `/start-task` lists the open pull requests too.
- **Status:** documented

### L-107 · 2026-12-24 · ui · The add-exercise sheet kept the day's old name
- **What happened:** after #399 merged, main's device run failed on iPhone SE: a test renamed a plan's day to "推", opened the sheet and never found "加入「推」". The deploy was held back. #399 had not touched this code.
- **Root cause:** the sheet stored the whole day row when it opened. The new name is saved asynchronously, so a sheet opened right after typing showed the old name until it was closed. Reproduced in Chromium by renaming and opening in one task; the CI failure is consistent with it, but its trace could not be read.
- **Fix:** the sheet looks the day up in the live plan by its id.
- **Prevention:** `e2e/plans.spec.ts` renames and opens in one task; "React" in `docs/conventions.md` has the rule.
- **Status:** guarded for the plan editor, documented for other sheets

### L-106 · 2026-12-24 · food · The task listed seven repeated foods; the table had 32
- **What happened:** the review of 2026-12-23 named seven foods listed twice. A comparison of every English name found 32, among them pineapple, potato chips and rolled oats. One of the seven, "Beef burger", was two different foods from the same source.
- **Root cause:** SG FoodID rows that repeat a MyFCD or USDA food are left out by hand in the curation, and nothing checked the result. The one name test compared Chinese names, which the curation had made different ("榔色果" and "榔色果（Langsat）").
- **Fix:** PR `m3/15-food-table-clean-up`.
- **Prevention:** `food-table.test.ts` fails when two sources give one English name, whatever its word order or punctuation.
- **Status:** guarded

### L-109 · 2026-12-24 · workout · A set picked right after "加一组" lost the panel to the new set
- **What happened:** after #408 merged, main's device run failed once on iPhone 17 and the deploy was skipped: `workout.spec.ts` tapped "加一组", then "组 1", and waited 30 s for the panel's "完成第 1 组". The pull request ran the same test green on two other iPhones.
- **Root cause:** "加一组" selects the new set once it is stored. A row tapped before that is selected first and then loses the panel to the new set. The CI log shows the panel's button found, then detached for good; two taps in the same tick gave the same result in Chromium, 3 of 3. The superset tests already waited for each new set (L-076), this older test did not.
- **Fix:** PR `m1/21-add-set-test`: the test waits until the new set is the selected one.
- **Prevention:** "Tests" in `docs/conventions.md` names the wait. A user would have to tap a row within the few milliseconds of the write, so the app was left unchanged at first. M1-23 made the later choice win (`e2e/leave-field.spec.ts`).
- **Status:** guarded

### L-105 · 2026-12-24 · workout · The day offered again would have named the given-up workout as its last time
- **What happened:** the review of M1-19 found that `nextPlanDay` skipped a workout with only warm-ups done while `lastOfPlanDay` and the finish screen, which describe the same day, still read it. The card would have offered the day with the warm-up's few minutes as "last time". Found before the merge.
- **Root cause:** which workouts count for a plan day was decided in each reader. The change was planned and tested for one of them.
- **Fix:** PR `m1/19-heavy-light-slots`: one rule, `onlyWarmedUp`, used by all three.
- **Prevention:** a unit test for each reader, and the awkward log's check now expects the workout before the given-up one. When a rule starts to leave rows out, search for the other readers of the same rows (`planDayId` here) first.
- **Status:** guarded

### L-104 · 2026-12-24 · ui · A sheet would have named yesterday's dates after midnight
- **What happened:** the review of M9-15 found that the lighter week sheet read its dates when the Workout tab opened. With the app left open past midnight it would have promised a last day one day before the one saved. Found before the merge.
- **Root cause:** a live query runs again when a row changes, not when the clock does, and the hook sat in the page's lifetime although only the sheet shows the result.
- **Fix:** PR `m9/15-start-lighter-week`: the query lives in a component mounted while the sheet is open.
- **Prevention:** an e2e test with the clock moved past midnight (`e2e/lighter-week.spec.ts`), and the rule beside `useLiveQuery` in `docs/conventions.md`.
- **Status:** guarded for this sheet, documented for others

### L-103 · 2026-12-24 · ui · Today said the weight was on target and asked to change the energy target
- **What happened:** layout review 4 found, on the sample data, the weight card reading "在目标范围 · 每周 +0.27" directly above the energy card's "偏快 · 每周 +0.33" with a button to eat 150 kcal less. The weight page's food check added that the current eating works.
- **Root cause:** the cards measure the rate differently, the difference of two weekly averages (M4-02) and the slope of 21 days (M4-11). Each was built and tested alone, and near a limit of the target range the two fall on either side of it. The screens had also grown by a card per feature, so nobody read them as one page.
- **Fix:** PR `m7/18-simplify-today`: `energyCalibration` speaks only when the weekly rate is off target on the same side.
- **Prevention:** a unit test holds a series where only the slope is off target; Usability rule 9 and the "Today" section in `docs/design-system.md` (one verdict per question, one suggestion at a time, no card per feature).
- **Status:** guarded for the weight, documented for other verdicts

### L-102 · 2026-12-23 · ui · A page opened by its address showed the wrong meal and dropped typed text
- **What happened:** M7-17 found that at noon `/food/describe` showed "早餐" as picked while the meal was logged as lunch, and that text typed right after the page appeared was cleared. `/food/add` had the first fault and the exercise search the second. Both were reproduced by tests before the fix.
- **Root cause:** the static export draws a page at build time. React does not correct an attribute that differs while it hydrates, so a choice worked out from the clock kept the build's hour. A controlled field keeps early text through hydration, but the next render puts the empty state back.
- **Fix:** the meal type shows as picked only once hydrated, and `useEarlyText` moves early text into the state.
- **Prevention:** `e2e/first-tap.spec.ts` opens both pages at three hours and types early into every prerendered text field of the build; "React" in `docs/conventions.md` has the rule.
- **Status:** guarded

### L-101 · 2026-12-23 · ui · More features were built and hard to find
- **What happened:** after L-099 a review followed every link from Today on an empty device, after one workout and with the sample. "What it knows about you" opened only from the end of "Since day one", which itself needs a finished workout, although its facts can be filled in by hand on the first day. The verdict "is the gain muscle?" showed only on the weight page, not where the measurements are now logged. The page with the energy chart was called "Protein". "Set targets" and the strength standing's "fill in your sex and birth year" led to the Food tab and left the user to find the sheet.
- **Root cause:** each feature was attached to the page it was built with, and L-099's test covers only the feature it was written for.
- **Fix:** PR `m4/findable-features`: a row and a card on Progress, names that say what is on the page, and `/food#targets`.
- **Prevention:** `e2e/reachable.spec.ts` fails when a page has no link leading to it, empty or with data, unless the page is listed there with the reason.
- **Status:** guarded for pages, documented for cards within a page (L-099's rule)

### L-100 · 2026-12-23 · ui · "Previous day" on the Food tab did nothing when tapped right after the page opened
- **What happened:** after #394 merged, main's device run failed once on iPhone 17 Pro Max: the test opened `/food`, tapped "前一天" and stayed on today. The deploy was held back.
- **Root cause:** the class of L-028 and L-043. The arrows are prerendered and enabled before React attaches their handlers, so an early tap is lost. The rule covered only buttons that write. Reproduced in Chromium with the chunks delayed by 400 ms; the CI failure itself is consistent with it but its trace could not be read.
- **Fix:** the arrows are disabled until the page is hydrated.
- **Prevention:** a delayed-chunk test in `e2e/food.spec.ts`, and "React" in `docs/conventions.md` now covers buttons that only change the view. Since M7-17 `<Pressable>` itself waits for hydration, and `e2e/first-tap.spec.ts` fails on any built page with an enabled button.
- **Status:** guarded

### L-099 · 2026-12-23 · ui · A shipped feature that a new user could not reach
- **What happened:** bw could not find the body measurements on the iPhone. The card was on `/progress/weight`, but the Progress page's weight card opens that page only from the seventh weigh-in on; its first-days version had no link.
- **Root cause:** the e2e tests opened the page with `goto`, and the screenshots used the sample, whose eight weeks of weigh-ins show the linked card. Nobody walked the path from a tab with little data.
- **Fix:** the card is also on the Progress page, and the first-days weight card links to the weight page.
- **Prevention:** `e2e/measurements.spec.ts` starts on an empty Today and reaches the card and the weight page by taps only. "Tests" in `docs/conventions.md`: a new screen or card has one test that gets there by taps from a tab with no data.
- **Status:** guarded

### L-098 · 2026-12-23 · workout · Plates that made none of the weights the stepper offers
- **What happened:** `/code-review` of M1-18 found that with a barbell step of 10 lb no weight the stepper reaches could be loaded, and that the warm-ups offered for a trap bar were lighter than the bar.
- **Root cause:** the plan's rule "the smallest plate follows the weight step" assumed that the bar is a multiple of the step, which a 45 lb bar is not of 10 lb. The fixtures used only the default steps. The bar became a value per exercise while the warm-up rule still read the standard one.
- **Fix:** M1-18: a coarse step takes no plate away, and `warmUpOffer` takes the exercise's own bar.
- **Prevention:** `plate-load.test.ts` loads every weight the stepper stops at for each step the plates can make; `warm-up.test.ts` has a bar heavier than the standard one. "Tests" in `docs/conventions.md`: a rule about a weight on screen is tested at every step the settings offer.
- **Status:** guarded

### L-097 · 2026-12-22 · ci · A new test was called passing without its result being read
- **What happened:** the first CI run of M9-14 failed on the plan page's part of `layout-shift.spec.ts`, which the PR listed as passing. Its locator matched nothing, and once that was fixed the test still passed with the page's `SettleGate` removed.
- **Root cause:** the local run printed only the end of a long list of failures expected without the dev-only pages, and the new failure was above the cut. The sampler also looked only at certain wrappers, so it never saw the plan's days.
- **Fix:** M9-14: the plan page has its own test, and the sampler reads every `section`; without the gate it now reports a shift of 180 px.
- **Prevention:** "Tests" in `docs/conventions.md`: read the result line of each new or changed test, and see it fail once without the code it guards.
- **Status:** documented

### L-096 · 2026-12-22 · workout · A rounded-up share asked for one set too many
- **What happened:** `/code-review` of M9-14 found that a plan of 6.5 sets a round, trained on two of its three days a week, was told to add two sets where one reaches the limit.
- **Root cause:** the sets a week were multiplied by a ratio first (`2 / 3`), and `Math.ceil` turned the last-digit error of dividing by it into a whole set. The fixtures used only ratios that are exact.
- **Fix:** M9-14: `plannedWeeklySets` multiplies before it divides, and the missing sets are worked out for a round.
- **Prevention:** `plan-fit.test.ts` covers a plan whose days do not divide evenly into the week.
- **Status:** guarded

### L-095 · 2026-12-22 · ui · A gap outside the scale left no gap
- **What happened:** in the first screenshot of M1-17 the delete button touched the hint above it. The new sheet used `gap-24`; the scale goes from 20 to 28.
- **Root cause:** Tailwind ignores a class whose token does not exist. L-074 met the same with a radius, and its test covers radii only. The new test found one more, `h-24` on the training-day chart of the fun facts, which had never had an effect.
- **Fix:** M1-17: `gap-28`; the dead `h-24` is removed, which changes nothing on screen.
- **Prevention:** `src/styles/spacing.test.ts` fails on a spacing or size class with a step outside the scale.
- **Status:** guarded

### L-094 · 2026-12-22 · workout · The awkward log found five more faults on its first run
- **What happened:** M9-12 ran every rule over one log with the shapes of L-082 to L-088. With an exercise in two slots, last time's sets of both came mixed by position, the workout summary compared every slot with the earlier workout's later one, and the recent records showed the first slot's record instead of the last. A workout given up after its warm-up counted as a round of the plan with everything skipped, and as the latest workout of a plateau, which changed both suggestions.
- **Root cause:** each earlier fix covered the rule in which its shape was met (two slots in `latestSlots`, warm-ups in the prefill), and nothing ran the same shape through the other rules.
- **Fix:** PR `m9/12-awkward-log`: `previousPerformance`, `compareSummaries`, `recentRecords`, `planSetAdvice` and `latestSlots`.
- **Prevention:** `awkward-log.test.ts` in `packages/shared` and `apps/web`; an exported function in no check fails it.
- **Status:** guarded

### L-093 · 2026-12-22 · ci · A seed written behind Dexie's back was not seen
- **What happened:** the first CI run of M7-16 failed on both devices: the weight chart test seeded 30 weigh-ins, went from Today to Progress and found the empty card.
- **Root cause:** `put` in `e2e/seed.ts` writes to IndexedDB directly. Dexie answers a repeated whole-table `toArray()` from its cache, which only its own writes update; the `filter()` read it replaced was never cached. The app writes only through Dexie, so users are not affected. The local run had left out the `@timing` specs, so CI found it.
- **Fix:** M7-16: the spec reloads after its seed.
- **Prevention:** the comment on `put` and "Tests" in `docs/conventions.md` ask for the reload; run the `@timing` specs locally when a page they open changes.
- **Status:** documented

### L-092 · 2026-12-22 · ui · Screens slow down as the log grows
- **What happened:** the M8 review loaded the app with the sample repeated to two years (312 workouts, 4,833 sets, 2,963 meals) in Chromium at a quarter of the container's speed. Compared with the eight-week sample, the last change on screen came at 2.8 s instead of 0.9 s on Today, 3.9 s instead of 0.5 s on History and 5.6 s instead of 1.3 s on Progress, and one task blocked the page for up to 2.1 s. Single runs, so read them as sizes, not as exact figures. Completing a set did not slow down.
- **Root cause:** found by profiling in M7-16, and not the one the review named. The largest cost was `weightTrend`, which parsed the date of every weigh-in again for each weigh-in (1.4 s of Progress, 0.9 s of Today); `summarizeHistory` compared each workout with every earlier set, a smaller cost of the same shape. Next came Dexie's `filter().toArray()`, which walks a cursor one row at a time where `toArray()` reads the table in one request, and an `Intl.DateTimeFormat` made for every date shown. Every speed check so far (M7-06, Lighthouse) used the sample or an empty device.
- **Fix:** M7-16: the weight trend and the records walk the log once (`weightTrend`, `recordBook`), whole tables are read through `liveRows`, food habits read only their window, formats are kept (`dateFormat`), and History draws its first 20 workouts before the rest.
- **Prevention:** `e2e/long-log.spec.ts` loads two years at a quarter of the speed and fails when a task on seven pages takes 400 ms (the old build fails it). Profile before naming a cause: the review's guess would have fixed the smaller part.
- **Status:** guarded

### L-091 · 2026-12-22 · ci · A time limit that could not stop what it limited
- **What happened:** the second try from L-079 never started. Three runs (#381's first, and `main` after #383 and #384) sat in "Install browsers" past the 180 s limit for 11 to 20 minutes until they were cancelled, by the job's limit or by the next push, and #384 was not deployed until a second run.
- **Root cause:** `timeout` sends its first signal to pnpm and then waits for it, and pnpm was still waiting for apt, which runs as root and does not receive the signal. L-079's own trial used a 15 s limit on fast mirrors, where apt most likely finished by itself soon after, so the second try started and the fault did not show.
- **Fix:** PR `m8/slow-apt-limit`: `timeout -k 5` kills pnpm five seconds later, and the next line stops apt.
- **Prevention:** the trial run with a short limit was read by the clock: the second try has to start within seconds of the limit, not merely start. It started 13 s after an 8 s limit, in the middle of a download.
- **Status:** guarded

### L-090 · 2026-12-22 · ui · A card with its own read went onto a page without a gate
- **What happened:** `/code-review` on M8-03, before the PR: on the exercise page the strength standing appeared after the cards below it and pushed them down.
- **Root cause:** L-070's rule names pages made of cards that each read Dexie. The exercise page read everything in one place until this card was added, so it had no `SettleGate`, and the layout shift test did not visit it.
- **Fix:** M8-03: the page's cards are inside a `SettleGate`.
- **Prevention:** `e2e/layout-shift.spec.ts` also loads the exercise page with the sample.
- **Status:** guarded

### L-089 · 2026-12-22 · workout · A check on the whole hid a fault in one part
- **What happened:** the first strength norms table counted para powerlifters, whose bench press is a different sport, and the 95th percentile of the lightest men's bench band read 2.99 times body weight instead of 2.30. Every check passed; the code review found it.
- **Root cause:** the only check on the data compared all adult men together with the published figure. Para powerlifters are few overall and a large share of the lightest band.
- **Fix:** M8-01, before its PR: World Para Powerlifting and adapted divisions are left out (`packages/shared/scripts/norms-table.ts`).
- **Prevention:** `strength-norms.test.ts` compares each band's 95th percentile with its neighbour's; the first table fails it. Rule in "Tests" in `docs/conventions.md`.
- **Status:** guarded

### L-088 · 2026-12-22 · body · One more measurement took a valid verdict away
- **What happened:** `/code-review` on M9-11, before the PR: with the waist and arms measured on two days, measuring the waist and chest a few days later turned the verdict back into "measure again in 4 weeks".
- **Root cause:** the rule always compared the newest measuring day, and the fixtures measured the same places every time.
- **Fix:** PR `m9/11-gain-muscle`: the latest day that can be compared is used.
- **Prevention:** a test with a newer day of other places (`gain-verdict.test.ts`); "Tests" in `docs/conventions.md` asks for a case in which one more, partial record must not remove a conclusion.
- **Status:** guarded for this rule, documented for the next

### L-087 · 2026-12-22 · workout · A lighter week was planned without the rules already running
- **What happened:** `/code-review` on M9-10, before the PR: with a lift still climbing back after a break (M9-07), the lighter week raised its weight under a header that says "same weight", and the workout after the week could fall back to an older weight. The server also kept the old AI analysis for a plateau that came back.
- **Root cause:** each rule was tested alone. `easeBack`, the progression and the plateau job share the same log, and no fixture held two of them at once. The week's first day also came from the day the page was opened, not the day of the tap.
- **Fix:** PR `m9/10-lighter-week`.
- **Prevention:** tests for a break followed by a lighter week and for a renewed plateau (`workout-session.test.ts`, `plateau.int.test.ts`); the store takes the time zone and reads the clock itself; "Tests" in `docs/conventions.md` asks for a case with a break or lighter week for a rule that reads earlier workouts.
- **Status:** guarded for these rules, documented for the next

### L-086 · 2026-12-22 · workout · A warm-up logged last time took a working set's place
- **What happened:** found while planning M9-09: the next workout copied last time's sets by index, so a plan day of three sets after a workout with three warm-ups would have started with three warm-ups and no working set. A completed warm-up also gave its weight to the working sets that had none.
- **Root cause:** `nextSetValues`, `setsTakingWeight` and the superset rounds treated every set of a slot alike. Warm-ups were rare, because each was marked by hand, so nobody met it.
- **Fix:** PR `m9/09-warm-up-sets`: the prefill counts sets without warm-ups, a warm-up's weight stays its own, and leading warm-ups are not rounds.
- **Prevention:** tests for each (`workout.test.ts`, `superset.test.ts`, `workout-session.test.ts`); "Tests" in `docs/conventions.md` asks for a case with warm-ups before the working sets.
- **Status:** guarded for these readers, documented for the next

### L-085 · 2026-12-22 · workout · Splitting a superset broke readers that took a slot for a whole workout
- **What happened:** `/code-review` on M9-08, before the PR: a superset swapped mid-way gives its partner a second slot in the same workout. The plateau rule then counted one workout as two, and the last-time column and the prefill of the partner's later rounds started again from last time's first set.
- **Root cause:** the schema allows an exercise twice in a workout, but `latestSlots` and the prefill were written and tested with one slot each. The swap's own tests checked its rows, not the rules that read them.
- **Fix:** PR `m9/08-swap-exercise`: `latestSlots` merges a workout's slots of an exercise; a slot that takes over later rounds reads last time from its own round on.
- **Prevention:** a test for each reader (`plateau.test.ts`, `workout-session.test.ts`); "Tests" in `docs/conventions.md` asks for a case with two slots of one exercise.
- **Status:** guarded for these readers, documented for the next

### L-084 · 2026-12-22 · workout · A weight rule was tested only with round weights and working sets
- **What happened:** the first version of M9-07 passed its tests and was wrong at the edges: a 1 kg dumbbell was cut to 0 kg, a 40 kg lift climbed back to 37.5 kg and stopped, a drop set came out heavier than the sets before it, and two breaks close together raised the weight. Found by `/code-review` before the PR.
- **Root cause:** the fixtures used 100 kg, working sets and one break, where every percentage lands on the weight step and the wrong versions agree with the right one.
- **Fix:** PR `m9/07-back-after-break`.
- **Prevention:** "Tests" in `docs/conventions.md`: a rule that computes a weight is tested below one step, off the grid, with warm-up and drop sets, and over the whole sequence it plans.
- **Status:** documented

### L-083 · 2026-12-22 · data · Weekly sets were written into the plan as sets a workout
- **What happened:** the first version of M9-06 added the card's "2 more sets a week" straight to a plan item's `targetSets`. With a one-day plan trained three times a week that is six more sets a week. It also averaged only the workouts that held the exercise, so sets planned but usually skipped looked done. Found by `/code-review` before the PR.
- **Root cause:** both figures are called "sets", and every test fixture trained each plan day once a week and skipped nothing, where the two readings give the same answer.
- **Fix:** `planSetAdvice` divides by how often the plan's days are trained, and counts a skipped exercise as 0 sets.
- **Prevention:** "TypeScript" in `docs/conventions.md`: a rule that turns a weekly figure into a plan's is tested with a plan trained more than once a week. `plan-sets.test.ts` holds that case.
- **Status:** guarded for this rule, documented for the next

### L-082 · 2026-12-22 · data · A day with one logged meal counted as a full day of eating
- **What happened:** the M9 review found that the learned maintenance energy and the energy target check averaged every day with at least one meal. A day on which only lunch was logged read as 600 kcal eaten, so the maintenance came out too low, and M9-04 had made it the target calculator's default.
- **Root cause:** `foodCheck` (M4) defined a logged day as any day with a meal, which is right for counting days, and later rules reused it to average what was eaten. The test fixtures held only complete days or empty ones, so no test showed the difference.
- **Fix:** PR `m9/05-full-days`: `fullDays` decides from the user's own log which days are complete, and those rules read only them.
- **Prevention:** "TypeScript" in `docs/conventions.md`: a rule that averages intake reads `fullDays`; its tests include partly logged days.
- **Status:** guarded for the maintenance energy and the target check, documented for the rest

### L-080 · 2026-12-22 · infra · The nudge job could use most of the database's free hours
- **What happened:** the M9 review counted what wakes the database. Since M5-03 the nudge job had queried it every 30 minutes, day and night, on dev and prod: about 60 of the Neon project's 100 free CU-hours a month by calculation (the console's figure has not been read). Past 100, Neon suspends the database until the next month, and sync and the AI features stop with it.
- **Root cause:** the schedule was checked against AWS's price (Scheduler and Lambda are free at this volume) and not against Neon's compute hours, although `docs/architecture.md` already kept `GET /api/health` off the database for that reason.
- **Fix:** PR `m5/nudge-schedule-window`: the schedule runs from 18:00 to 22:30 Malaysia time, the only hours the rule can push in for a user there: ten runs a day instead of 48.
- **Prevention:** `nudge-schedule.test.ts` keeps the schedule's hours equal to the rule's; "Cost watch" in `docs/infra.md` states the allowance and asks each new schedule for its cost.
- **Status:** guarded for this schedule, documented for the next

### L-079 · 2026-12-22 · ci · One slow Ubuntu mirror held up a production fix
- **What happened:** #353's run on `main` passed on five devices while the sixth sat in "Install browsers" for 17 minutes, close to its 20 minute timeout. #325's run on `main` the day before was cancelled after 25 minutes in the same step.
- **Root cause:** the step downloads 222 MB of system packages. `azure.archive.ubuntu.com` served those two runners at 148 and 226 kB/s, against 24 MB/s normally. The runner image moves to another mirror when one stalls, not when it is slow. It happened to 2 of the last 121 device jobs, and six jobs a run meet it more often than one did.
- **Fix:** PR `m7/slow-apt-mirror`: the package step gets three minutes, then runs again on Ubuntu's own mirror.
- **Prevention:** the retry itself; the PR's first CI runs used a limit of 15 seconds to exercise it, on both clouds GitHub runs jobs in.
- **Status:** guarded

### L-078 · 2026-12-22 · sync · A sync now and then answered 500 on the first open after a break
- **What happened:** bw's phone recorded three sync pulls and one push answered 500 between 2026-11-30 and 2026-12-22. Two of the four came 5 s after a 426, which does not touch the database, so theirs was the first query after a break. A database that takes 3 s to answer fails the old pool in a test; the production log lines have not been read.
- **Root cause:** the pool gave a new connection 2 s, chosen to fail fast when the database is down. Neon suspends its compute after five idle minutes, and waking it can take a few seconds; Neon's guidance is 10 s or more. Looking into it showed a second fault: Drizzle's message for a failed query ends with the query's parameters, so `errorFields` could log a user's rows, and it did not log the connection error behind the message.
- **Fix:** PR `m2/database-wake`: 10 s for a connection; `errorFields` logs the SQL without its parameters, and the cause's name, message and code.
- **Prevention:** `client.int.test.ts` connects through a proxy that answers after 3 s; `log.test.ts` checks that a failed query's parameters and a Postgres message's values stay out of the log.
- **Status:** guarded

### L-077 · 2026-12-22 · ci · The exercise library outgrew the largest screenshot WebKit can take
- **What happened:** `layout.spec.ts` "exercises (dark)" failed on `main` twice in two days, on iPhone 17 and iPhone 17e, with "Cannot take screenshot larger than 32767 pixels", and skipped the deploy each time.
- **Root cause:** since the holds and cardio entries (M1-14) the loaded library is 11,407 px tall, 34,221 device pixels at 3x. The test passed only when the picture was taken before the list had loaded. Pull requests run iPhone SE, which is 2x, so none of them showed it.
- **Fix:** PR `m7/steady-summary-button` ends every layout screenshot at the limit; the layout checks before it still cover the whole page.
- **Prevention:** the clip holds for any page length. Since M4-17 the checks wait until the page has read its data (`dataLoaded` in `layout.spec.ts`).
- **Status:** guarded

### L-076 · 2026-12-22 · ui · A tap on the summary's "完成" did nothing now and then
- **What happened:** `history.spec.ts` and `superset.spec.ts` failed about once in three runs of `main`, on a different iPhone each time, and each failure skipped the deploy. The tap on "完成" left the summary open, or the second tap on "加一组" added no set.
- **Root cause:** measured on CI's WebKit (#352, 240 runs, 4 lost taps): the button moved between press and release, 3 to 5 ms apart, so the release landed on what took its place. On the summary the milestone line is read last and pushed "完成" down 70 px, because the button stood outside the `SettleGate`; a user's tap could be lost the same way. "加一组" moves down one row by design when a set is added, and the test tapped it again 50 ms later. Joining two exercises likewise turns the sheet to the superset and moves its close button 221 px, and "a set of a later round" tapped it at once.
- **Fix:** PR `m7/steady-summary-button`: the buttons below a workout's summary (also "删除这次训练" in history) sit inside its gate and appear with it; the superset tests wait for each new set, and for the sheet's new content, before the next tap.
- **Prevention:** `e2e/layout-shift.spec.ts` covers the summary and the past workout page; the gate rule in "React" of `docs/conventions.md` now names what stands below the cards.
- **Status:** guarded

### L-075 · 2026-12-22 · ai · A photo of a meal with sixteen foods could not be estimated
- **What happened:** two photo estimates in a row answered 502 `ai_failed` on bw's phone. The meal was a buffet plate, a drink and a plate of six cut fruits: about sixteen foods.
- **Root cause:** the prompt asked for one item per food, while the reply schema refused more than 12 items and never said so in the prompt; the reply was also limited to 2,048 tokens, thinking included. Either limit loses the whole estimate. Found by counting the photo's foods against the limits; the production log line that would say which one was hit has not been read.
- **Fix:** PR `m3/vision-v6-many-foods`: vision prompt v6 groups cut fruit and mixed vegetables and lists at most 10 items; the schema accepts 20 and the reply 4,096 tokens.
- **Prevention:** an integration test takes a sixteen-item reply without a retry; the `by-request-id` saved query now shows an AI call's outcome, stop reason and issue paths, so the next `ai_failed` names its cause. A limit that refuses a reply is stated in the prompt, with room above it ("Food estimates" in `docs/ai.md`).
- **Status:** guarded for the item limit, documented elsewhere

### L-074 · 2026-12-22 · ui · The open panel on "What it knows about you" had square corners
- **What happened:** the panel was drawn with square corners inside a rounded group since M9-01. Noticed in the screenshots for M9-04's rest habit.
- **Root cause:** it used `rounded-card`, a radius the theme does not have. Tailwind drops an unknown class without an error, and neither lint nor a test looks for one.
- **Fix:** PR `m9/04-rest-habit`: `rounded-ctl`.
- **Prevention:** `apps/web/src/styles/radius.test.ts` fails on a radius class that names no theme radius.
- **Status:** guarded

### L-073 · 2026-12-22 · food · Two quick taps on a daily target counted once
- **What happened:** two + taps in the daily targets sheet raised 140 g to 145 g, not 150 g. Measured in Chromium while looking into a one-off iPhone SE failure of `food.spec.ts` in CI; that the two share a cause is not confirmed in WebKit.
- **Root cause:** the stepper added its step to the value last read from Dexie, so a tap that landed before the re-read repeated the one before it.
- **Fix:** PR `m9/04-target-taps`: `changeTargets` works out each step from the profile read inside the save transaction.
- **Prevention:** `e2e/food.spec.ts` taps twice in one task; the rule is in "React" in `docs/conventions.md`.
- **Follow-up (2026-12-22):** the same loss was measured on a logged item's grams, the weight steps, a plan item's sets, reps and rest, and a superset's rounds and rest; all now step from the stored row, each with a two-tap test in `e2e/stepper-taps.spec.ts`.
- **Status:** guarded for every stepper that writes to the database

### L-072 · 2026-12-17 · workout · Reps reset to the bottom of the range after a workout at the top
- **What happened:** bw did dumbbell bench 22.5 kg × 8 on all four sets (plan range 6–8); the next workout prefilled 6 reps on every set. Seen on bw's phone.
- **Root cause:** `createSet` replaced last time's reps with the plan's `repsMin` whenever the progression was not `building` or `moreReps`: with the suggestion turned off, with only some sets at the top, or after a held weight. M4-15's ROADMAP entry said that with the suggestion off "sets start exactly as last time", but its test checked only the weights, so the reps went unchecked.
- **Fix:** PR for M4-16: a set starts from last time's reps; the range's low end is used only for an exercise with no earlier sets and after a weight increase.
- **Prevention:** every prefill test in `workout-session.test.ts` now asserts weight and reps together.
- **Status:** guarded

### L-071 · 2026-12-10 · ai · A 7-Eleven onigiri with a legible nutrition label was logged as plain white rice
- **What happened:** bw photographed a 7-Eleven "Onigiri Ayam Teriyaki" pack. Vision v4 saw "triangular wrapped onigiri with teriyaki chicken filling" but chose the table's "Cooked white rice", so the item was logged as 白饭, 116 g, 3 g protein, 151 kcal. The pack's label read 116 g per serving, 193 kcal, 5.2 g protein.
- **Root cause:** the table has no onigiri, and v4 said to use null "only when no entry is close", so the rice inside counted as close and the filling and sauce were dropped (L-062's cause, in the photo prompt). No prompt said what to do with a nutrition label, and the reply had no place for its figures, so the most accurate source in the photo was ignored.
- **Fix:** PR `m3/vision-v5-pack-label`: vision prompt v5 copies a legible label's column into `label` (serving grams, protein, kcal), and `resolveEstimate` divides it in code; the item takes no entry and the confirm screen tags it "包装标签". A food made as one piece with a filling or sauce (onigiri, sandwich, bun) never takes an ingredient's entry; without an entry for the whole food it gets the model's own figures. The photo is case `m02-onigiri-label` (dev split).
- **Prevention:** `visionReplyIssues` sends a labelled item that also names an entry back for the retry (unit and integration tests); "Food estimates" in `docs/ai.md` states the label and whole-food rules.
- **Status:** guarded

### L-070 · 2026-12-10 · ui · Today's cards pushed each other down as they loaded
- **What happened:** Lighthouse on the local build (M7-06) measured a cumulative layout shift of 0.48 on Today, with the CPU unthrottled; the design system's "no layout shift" rule had no check. The sample offer, the protein card and the rest each appeared when their own Dexie read returned, above cards already shown. L-068's column failure was the same cause seen from a test.
- **Root cause:** every card reads Dexie on its own and renders nothing until its result arrives, so a screen of such cards assembles over several frames.
- **Fix:** M7-06 PR 2: `SettleGate` keeps Today's cards hidden until every read inside it has returned once (`useLiveQuery` reports to it), then shows them in one frame.
- **Prevention:** `e2e/layout-shift.spec.ts` samples every card's position each frame while Today loads, empty and with eight weeks of data, on every CI device (WebKit has no layout-shift entries). A screen whose cards read Dexie above other cards wraps them in `SettleGate` ("React" in `docs/conventions.md`).
- **Status:** guarded

### L-069 · 2026-12-10 · ui · Today re-read the settings table 750 times a second, forever
- **What happened:** a CPU profile of Today (M7-06) showed about 1 s of script on a warm load of an empty device; counting IndexedDB transactions found `settings` read 3,700 times in 5 s after the page had settled, without end. The sign-in page had the same loop from two reads.
- **Root cause:** `useDemo` (M7-01) and `SignIn` passed `useLiveQuery` an inline function. `useLiveQuery` resubscribes when its query changes, and each result renders again, which made a new function: a read loop. The rule "query must be stable" was a comment in `use-live-query.ts` only.
- **Fix:** M7-06 PR 2 moves the three queries to module level.
- **Prevention:** an ESLint `no-restricted-syntax` rule refuses an inline function as `useLiveQuery`'s argument (`eslint.config.js`).
- **Status:** guarded

### L-068 · 2026-12-10 · ci · Two CI failures after the sample data: columns measured in two frames, a sweep test over its timeout
- **What happened:** main's Device layout job failed after PR #301 on iPhone 17 Pro Max: Today's two columns stood 153 px apart in height at 1440 px. PR #302's Check and build then failed when `sample-data.test.ts`'s day-and-hour sweep took more than Vitest's 5 s default on CI (3.5 s alone in the container).
- **Root cause:** `wide-layout.spec.ts` read each column's box with its own `boundingBox` call; Today's sample offer loads asynchronously above the columns and appeared between the two reads. The sweep builds the sample 68 times and had no timeout of its own.
- **Fix:** PR #302 reads both columns in one `evaluateAll` and gives the sweep a 30 s timeout.
- **Prevention:** two rules under "Tests" in `docs/conventions.md` (positions compared in one frame; sweeps set their own timeout).
- **Status:** documented

### L-081 · 2026-12-21 · test · The intro page's day count failed on Mondays
- **What happened:** CI's Device layout job failed on PR #326 (and on every PR that day): `e2e/about.spec.ts` expected the sample's "Since day one" card to read day 56, as the intro page quotes, and it read 57. The PR did not touch either page.
- **Root cause:** the sample (M7-01) trained on Mondays, Wednesdays and Fridays within the last 56 days, and "Since day one" counts from the first workout, so the day count was 55, 56 or 57 by the weekday the sample was loaded. The intro page (M7-07) quoted the count from the day its figures were taken, and its test passed on the weekdays it happened to run.
- **Fix:** PR `m7/sample-day-one`: the sample's training days are counted from day one (every other day, three a week), so its first workout is always 55 days back and day 56 holds every day; a unit test loads the sample on seven consecutive days.
- **Prevention:** "Tests" in `docs/conventions.md`: generated sample data that a page quotes is tested on every weekday, not only on the day CI runs.
- **Status:** guarded

### L-067 · 2026-12-08 · ui · The coach's field floated mid-screen and the page lost its header with the keyboard open
- **What happened:** bw opened the keyboard on the coach page on the iPhone: the question field stood in the middle of the screen with an empty gap above the keyboard, and the page had scrolled up, so the back link and header were gone and an answer was cut off under the status bar.
- **Root cause:** the field sat in a sticky dock at the end of a page sized with `100svh` (`.fill-screen`). iOS lays the keyboard over the page without shrinking the layout viewport and scrolls the whole page to reveal the focused field, so neither the dock nor the header kept its place. L-035 had solved this for sheets, but the rule was written for sheets only, and the coach was the first page whose own field lives in its dock.
- **Fix:** PR `m6/04-coach-keyboard`: the visual viewport code moved from `sheet.tsx` to `src/ui/use-visual-viewport.ts`; the coach page is a `.viewport-screen` fixed to the visual viewport, with its conversation in its own scroll box (`overflow-anchor: none`, since Chromium's scroll anchoring otherwise read the shortening as the person scrolling back; a scroll that comes with a new box height is not counted as the person's, since it runs before the ResizeObserver in the same frame, which failed once on CI).
- **Prevention:** "Coach" in `docs/design-system.md` states when a page uses `.viewport-screen`; `e2e/coach.spec.ts` shortens the visual viewport and checks the back link and header stay, the field ends on the keyboard and the last answer ends above it (fails without the fix, checked).
- **Status:** guarded

### L-066 · 2026-12-09 · ci · The plateau job's test saw a weekly summary it did not write
- **What happened:** CI's integration tests failed once on PR #295: `plateau.int.test.ts` pulled its user's rows and found a `weeklySummaries` row next to the plateau analysis. The PR only added test files that ran alongside.
- **Root cause:** `weekly.int.test.ts` runs the weekly job, which covers every user with a profile in the shared test database, so it wrote a summary for the plateau test's user whenever the two files overlapped. The plateau test asserted the exact list a pull returns and that the analysis held the user's latest version, which only holds while no other job touches the user. New files changed the timing and exposed it.
- **Fix:** the plateau test checks that a pull from the analysis's version contains it (PR #295).
- **Prevention:** "Integration" in `docs/conventions.md`: a test whose user another file's job can reach (the weekly job runs over every user) asserts on its own rows, not on everything the user has.

### L-065 · 2026-12-08 · ci · Two e2e specs failed only in the first hour after midnight
- **What happened:** CI's Device layout job failed on PR #289 at 00:35 UTC in `plateau.spec.ts` and `strength-chart.spec.ts` on every engine; the same specs had passed on that branch hours earlier, and failed on `main` too when run then.
- **Root cause:** the seeds counted back from one hour before now, so during the first hour of the day every seeded workout landed one local day earlier than intended ("今天" read "12月7日", the plateau span changed). The convention "no tests that depend on the current date" was followed for unit tests with a clock, but these e2e seeds read the real time.
- **Fix:** `earlierToday()` in `e2e/seed.ts` (an hour ago, or one minute past midnight) for both seeds.
- **Prevention:** e2e seeds that count days back from now start from `earlierToday()`, never from now minus a fixed offset; added to "Tests" in `docs/conventions.md`.

### L-064 · 2026-12-04 · ui · The screen went to sleep mid-workout on any page but the workout
- **What happened:** bw reported that the iPhone screen no longer stayed on with the app open. The wake lock was held only while the workout page was mounted: opening Today or Food during a workout released it, and iOS auto-locked the phone.
- **Root cause:** ADR-0005 asks for the wake lock "while a workout is active", but the code tied it to the `ActiveWorkout` component's lifetime. Its comment also promised a new request on each tap; only completing a set made one, so a request iOS refused on return to the page (outside a user gesture) stayed refused until the next set.
- **Fix:** `ScreenOnDuringWorkout` in the tabs layout holds the lock from the start of a workout to its end on every tab, and requests it again on each return and each tap (`features/workout/screen-on.ts`, with unit tests).
- **Prevention:** state that belongs to the workout, not to one screen (wake lock, rest alarm), lives in the tabs layout and follows the workout's row in Dexie; `screen-on.test.ts` covers the refused request and the return from hidden.

### L-063 · 2026-12-04 · ai · "肉干面包" was logged as pork jerky and white bread with butter
- **What happened:** bw described a bak kwa bun as "肉干面包". Text-meal v3 returned 50 g of generic pork jerky with its own figures and 60 g of the table's "White bread with butter". The bun holds one thin slice of bak kwa, and bw named no butter.
- **Root cause:** the table has "Bak kwa" with the Chinese name 肉干（Bak kwa）, but the prompt's table lines carried only English names and aliases, so a Chinese description did not find it. The prompt also did not say to read a description as local food first, did not forbid parts the user never named, and did not say how much of each part a local food holds.
- **Fix:** PR `m3/text-meal-v4-local-dishes`: text-meal prompt v4 lists each entry's Chinese name, reads descriptions as Malaysian and Singaporean food first, never adds a spread, filling or side the user did not name (a part takes its plain entry), and weighs a part as the local food holds it.
- **Prevention:** `food.int.test.ts` checks that the text prompt's lines carry the Chinese name; "Food estimates" in `docs/ai.md` states the local-first and nothing-added rules.
- **Status:** documented

### L-062 · 2026-12-03 · ai · "咸蛋炸非洲鱼" was logged as sambal fried tilapia
- **What happened:** bw described a meal as "咸蛋炸非洲鱼" (salted egg fried tilapia). Text prompt v2 returned the table's "参巴炸非洲鲫鱼" (sambal fried tilapia), so the confirm screen showed another dish's name and figures.
- **Root cause:** the prompt said to use null "only when no entry is close", and a fried tilapia with another sauce counted as close. A salted egg yolk coating changes fat and energy, and the swapped name hid that the figures were another dish's. The rule favoured table figures over the dish the user named.
- **Fix:** PR `m3/text-meal-v3-own-dish`: text-meal prompt v3 picks an entry only for the same food cooked the same way; a cooking style, coating or sauce no entry has gets the model's own figures (from the closest entry, adjusted), with the closest entries as alternatives. `seen` keeps the user's words, which name an item without an entry.
- **Prevention:** "Food estimates" in `docs/ai.md`: the table counts only the dish the user named, never a substitute; `food.int.test.ts` checks that an item without an entry carries the user's words and the model's figures.
- **Status:** documented

### L-061 · 2026-12-03 · ai · An economy rice photo was logged with porridge, steamed egg and sambal kangkung
- **What happened:** bw photographed an economy rice plate (rice, a sliced meat roll, fried tofu with minced pork, sweet potato leaves, salt-steamed chicken). Vision v3 returned "Claypot porridge (plain)" at 180 g for the rice, "Steamed egg with minced pork" for the roll, "Sambal kangkong" for the garlic-fried greens and "Braised chicken thigh" for the chicken.
- **Root cause:** not the image size (1,568 px long edge, Claude's own limit) or the model. Since v3 the model names an entry only by its position among 3,117 lines, so a number that drifts to a neighbouring plain rice dish cannot be told from a wrong choice; and the prompt did not say how to match cooking (rice vs porridge, garlic vs sambal, steamed vs braised) or how much rice an economy rice plate holds. Which of the two caused the rice error is not measured: the stored `seen` text or an eval run will tell.
- **Fix:** PR `m3/vision-v4-economy-rice`: vision prompt v4 asks for the entry's English name before its number, and the server sends a reply whose number belongs to another name back for the one retry; v4 adds rules for visible cooking, leafy greens, meat rolls and economy rice portions. The photo is case `m01-chap-fan` (dev split) of the M3-09 set.
- **Prevention:** a reply naming entries by number carries the entry name too and is checked in code (`nameIssues` in `apps/api/src/food/estimate.ts`, tested in `food.int.test.ts`); a photo bw reports as wrong becomes a dev-split eval case before the prompt changes ("Evals" in `docs/ai.md`).
- **Status:** guarded

### L-060 · 2026-12-03 · sync · An automatic profile write restarted the energy target's three-week wait
- **What happened:** M5-01 writes the device's time zone to the profile on launch. CI's `energy-calibration.spec.ts` failed: the energy target card (M4-11) waits 21 days from the profile's `updatedAt`, so the launch write hid the suggestion, and would have hidden it for every user after each trip.
- **Root cause:** a rule read "when the targets were set" from `updatedAt`, which moves with any change to the row. STATUS already listed the risk as a follow-up; adding a write the user never makes turned it into a defect.
- **Fix:** PR `m5/01-time-zone`: a synced `kcalTargetSetAt`, set only when the energy target or the phase changes; the card reads it.
- **Prevention:** rule in "TypeScript" of `docs/conventions.md`: a rule that needs the time of one choice reads a field set with that choice, never `updatedAt`; before adding a write to an existing row, search for readers of its `updatedAt`. Guarded for this case by `profile.test.ts` ("when the energy target was set").
- **Status:** documented

### L-059 · 2026-11-29 · ui · Back links went to a fixed parent page instead of the page the person came from
- **What happened:** during a workout, the exercise detail's "看力量变化" opened the strength page; its back link went to Progress, not to the workout. bw asked for every back button to return to the previous page.
- **Root cause:** `BackLink` was a plain link to a hard-coded parent, so a page reached from two places (Progress and the workout) could return to only one.
- **Fix:** `BackLink` goes back in the browser history when the app has an earlier page, and to the parent only when the app was opened on that page (`src/ui/back-link.tsx`, `src/ui/history-depth.ts`).
- **Prevention:** "Navigation" in `docs/design-system.md` states the rule; `e2e/back-link.spec.ts` covers the workout case, the cold start and the first page. A new page uses `BackLink` and never a plain link to its parent.

### L-058 · 2026-11-28 · e2e · A new card's button broke another page's test
- **What happened:** PR `m4/06-strength-chart` added the strength card's first-days button "去训练" to the Progress page; `muscle-volume.spec.ts` looked up "去训练" on the whole page and failed in CI's strict mode (two matches).
- **Root cause:** the test located a button by its label alone on a page that gathers cards from several features, so any card with the same label breaks it.
- **Fix:** the test looks inside the volume card (PR `m4/06-strength-chart`).
- **Prevention:** "Tests" in `docs/conventions.md`: on a page made of cards (Today, Progress), locate an element inside its card (a `section` filtered by its heading), not on the whole page.

### L-057 · 2026-11-27 · ai · The food prompt was twice the size the docs said
- **What happened:** while cutting the tokens per estimate, Anthropic's token-counting endpoint put the photo prompt at 74,718 input tokens. `docs/ai.md`, the eval's price notes and ADR-0008 said about 35,000, so the cost per photo was about twice the planned USD 0.004.
- **Root cause:** the figure was estimated from the character count (about 3.7 characters per token). Ids such as `sgfoodid-F05040011` and local names split into far more tokens than English prose, and no rule asked for a measured count.
- **Fix:** PR `claude/project-thread-rbn4l0`: the prompt names entries by position (vision v3, text-meal v2), 48,034 tokens; the docs carry the measured counts.
- **Prevention:** "Models and cost" in `docs/ai.md`: token figures for a prompt come from the counting endpoint (`messages.count_tokens`, free), never from a character count, and are re-measured when a prompt version or the food table changes.
- **Status:** documented

### L-056 · 2026-11-28 · ui · The weight chart's frame test hid that every new reading is slow in WebKit
- **What happened:** after L-054 the drag test failed main on iPhone 17 Pro Max (p95 37 ms). A diagnostic run on all six devices (#213) showed that in CI WebKit each move that changes the reading takes 25 to 60 ms, while a drag over an empty part of the page and every Chromium device stay at 16 to 17 ms. The steady frames later in the drag were moves past the last weigh-in, where the reading does not change.
- **Root cause:** found on 2026-12-22 (M4-17, #365), and mostly in how the test ran. Script and layout take 2 to 4 ms a reading; the rest is drawing, which CI's WebKit does in software. CI ran two browsers at once on one runner. With one browser, the same chart held a 95th percentile of 17 to 23 ms; with two, 22 to 42 ms. Within that, two parts of the app cost time: a hairline inside the `svg` made WebKit repaint the chart together with the header, and the tab bar's backdrop blur is drawn again with each repaint.
- **Fix:** PR `m4/17-smooth-chart-reading`: the hairline and its dot are elements on their own layers, moved by `transform`, which takes about 6 ms off the 95th percentile under load on most runners. The timing tests run with one worker, and the limit is back to 34 ms. The blur stays: it is part of the design, and a phone is expected to draw it on its GPU (not measured).
- **Prevention:** `e2e/chart-drag.ts` times both charts with a new reading on every move. "Tests" in `docs/conventions.md`: a test that times frames is tagged `@timing`, and two versions are compared only on the same runner. The first comparison ran them on different runners and pointed the wrong way for iPhone 17.
- **Status:** guarded

### L-055 · 2026-11-28 · auth · Google sign-in on the iPhone stayed on "Signing in…" in dev and prod
- **What happened:** bw (2026-11-28) could not sign in with Google in the installed app or in Safari, in dev or in prod: the page stayed on "Signing in…" until bw left the app, then said to check the network. Diagnostics held only `Transaction aborted` and, later, `Attempt to open a cursor in database without an in-progress transaction`. Email sign-in, which Cognito answered at once from its own session, worked.
- **Root cause:** after the redirect back through Google, WebKit left the page's IndexedDB transactions pending, the reported behaviour of WebKit bugs 324058 (transactions never start after a cross-site round trip with a service worker, fixed in WebKit nightly 2026-09) and 315804 (a readwrite transaction never completes in an installed PWA, fixed in Safari 26). The sign-in page waited on that write with no limit, and the exchange swallowed its own errors, so nothing recorded which step hung.
- **Fix:** PR #214 records the exchange's answer and gives it a 30 s limit. PR `m2/sign-in-idb-hang` keeps the exchanged session in localStorage when the write takes over 5 s, reloads, and stores it from the fresh page, recording how long IndexedDB hung.
- **Prevention:** a step that waits on IndexedDB right after a cross-site redirect has a time limit and a path that does not depend on that page's IndexedDB; every failure the user sees as an error message is also recorded in Diagnostics with its cause (no `catch` that maps an error to a message without recording it).
- **Status:** documented

### L-054 · 2026-11-27 · ci · The weight chart drag test failed main on one 51 ms frame
- **What happened:** after #208 and #209, `e2e/weight-chart.spec.ts` failed Device layout on main for iPhone SE (WebKit): one frame of 41 took 51 ms against a 50 ms limit, while the others took 7 to 23 ms. Every PR rebased on main inherited the red check.
- **Root cause:** the test failed on the single longest frame. On a shared CI runner a stray frame over 50 ms happens without any work from the app, so the check measured the runner as much as the chart.
- **Fix:** PR `m4/04-frame-p95`, agreed by bw: the 95th percentile must stay under 34 ms (two frames at 60 Hz) and no frame may reach 100 ms. A redraw of the page on each move, the defect the test was written for, makes most frames long and still fails.
- **Prevention:** "Tests" in `docs/conventions.md`: a frame-time test judges a percentile plus a hard stall limit, never the single longest frame.
- **Status:** documented

### L-053 · 2026-11-27 · infra · The first prod apply failed on a parameter the owner had already stored, and printed the new user pool ID
- **What happened:** the first `Deploy prod` job (2026-11-27) failed with `ParameterAlreadyExists` on `/gainframe/prod/database-url`: bw had stored the Neon connection string before the first deploy, while the README expected Terraform to create the parameter first. The same apply printed the new Cognito user pool ID in the public job log.
- **Root cause:** a Terraform-owned parameter that the owner fills by hand only works in one order, and the README's order was the only guard. `mask-cognito-ids.sh` masks IDs read from the state, which has none before the apply that creates them.
- **Fix:** PR `m2/07-prod-first-deploy`: an `import` block adopts the existing parameter, `ignore_changes = [value_wo_version]` keeps Terraform from ever writing the placeholder over an owner's value, and `redact-cognito-ids.sed` filters plan and apply output by the ID pattern.
- **Prevention:** a parameter that the owner sets ignores its write-only version after creation (comment in `infra/modules/api/main.tf`); Terraform output in CI goes through the pattern filter, not only the state-based mask.
- **Status:** guarded

### L-052 · 2026-11-27 · docs · A PowerShell step for bw used a parameter Windows PowerShell 5.1 lacks
- **What happened:** the AI check steps in `infra/envs/*/README.md` wrote the payload with `Set-Content -NoNewline`; on bw's computer it failed ("A parameter cannot be found that matches parameter name 'NoNewline'"), so the invoke found no file.
- **Root cause:** the step was written for PowerShell 7; bw runs Windows PowerShell 5.1, and the "Steps written for bw" rule does not name the version.
- **Fix:** PR `m3/04-ai-check-docs` (`[IO.File]::WriteAllText`, which both versions have).
- **Prevention:** "Environment notes" in `CLAUDE.md`: steps for bw must run in Windows PowerShell 5.1. Proposed in this PR for bw's review.
- **Status:** documented

### L-051 · 2026-11-26 · sync · The current plan disappeared after the device downloaded the account again
- **What happened:** bw reported that a plan set as the current plan later had no current plan, and had to set it again.
- **Root cause:** M1-09 kept the active plan as the device setting `activePlanId`, on purpose, so two devices could not both mark a plan active. M2 added backup and download without revisiting it: every path that empties the device and downloads the account again (sign out and in, "Clear all data" while signed in, a second device, a reinstall) brought the plans back without the choice. M2's review listed the synced tables, not the device settings that point into them.
- **Fix:** PR `m2/active-plan-sync`: the plan's synced `activatedAt` replaces the setting; the active plan is the live plan made active most recently (`activePlanOf`). Dexie version 16 moves the setting onto the plan and queues it for backup; sync version 7.
- **Prevention:** `plans.test.ts` clears a signed-in device, applies the account's rows as a pull would and expects the same active plan. Rule: a choice the user makes that the app cannot work out again belongs in a synced row, not a device setting; the per-exercise weight unit had the same defect and moved to the synced `exerciseUnits` table (Dexie version 17, migration 0008, sync version 8) on 2026-11-27; no device setting that points into synced data remains.
- **Status:** guarded
### L-050 · 2026-11-25 · ci · A code comment naming a model ID tripped the secret scan
- **What happened:** the first push of the Anthropic provider failed CI's Secret scan: gitleaks' `generic-api-key` rule matched a comment in `apps/api/src/ai/config.ts` that put the word "API" next to a model ID in backticks. The scan covers every branch's history (`fetch-depth: 0`), so neither a follow-up commit nor a fresh branch cleared it while the old branch existed, and the proxy refuses branch deletion.
- **Root cause:** the scan ran only in CI; nothing ran it locally before the first push.
- **Fix:** PR `m3/04-anthropic-api`: comment reworded, and the finding's fingerprint added to `.gitleaksignore` (the commit stays reachable from the closed PR #199).
- **Prevention:** before the first push of a branch, run gitleaks on the branch (`gitleaks git . --config .gitleaks.toml --log-opts="origin/main..HEAD"`; version and checksum in `.github/workflows/ci.yml`). Added under "Active rules".
- **Status:** documented

### L-049 · 2026-11-24 · ci · Dev stopped deploying because main's device job hit its timeout
- **What happened:** after #189, CI on `main` was cancelled for #190, #191 and #192, so `deploy.yml` skipped each of them and dev stayed on #189's build for over an hour. Nobody noticed until a Terraform plan showed the Lambda's `RELEASE` was still #189's commit.
- **Root cause:** the Device layout job had a 15-minute timeout. On `main` it runs six devices, about 8 minutes for 630 tests, and the `playwright install --with-deps` step took 10.5 minutes on 2026-11-23 instead of about 1. Pull requests run two devices, so they stayed green.
- **Fix:** PR `m3/ci-device-timeout` raises the timeout to 25 minutes. Recurred on 2026-12-21: the suite had grown to 1,404 tests and #337's run on `main` was cancelled at 25 minutes. PR `m7/parallel-device-tests` runs one shard per device in parallel instead of raising the timeout again.
- **Prevention:** after merging, check that the `main` CI run and its deploy finished, not only the pull request's checks. Raise the device job's timeout when the suite grows past half of it.
- **Status:** documented

### L-048 · 2026-11-23 · sync · The version 13 Dexie upgrade broke as soon as a synced table was added
- **What happened:** adding the `foods` table (Dexie version 14) made the version 12 → 13 upgrade test fail with "Table foods not part of transaction". A device still on version 12 would have failed to open the app.
- **Root cause:** `adoptBackedUpRows` (version 13) iterated `syncedTableNameSchema.options`, the current list of synced tables, which grows with each new table. An upgrade step only holds the tables of its own version.
- **Fix:** PR `m3/12-food-library`: the upgrade names its version's tables in a constant.
- **Prevention:** "Tests" in `docs/conventions.md`: an upgrade function names its own tables. The upgrade tests open every earlier version at the current one, which is what caught it.
- **Status:** guarded (upgrade tests)
### L-047 · 2026-11-23 · ai · The Bedrock provider sent JSON Schema limits the output format rejects
- **What happened:** writing M3-05, the photo estimate's schema came out of `z.toJSONSchema` with `minimum`, `maximum`, `maxLength` and `maxItems`. The M3-04 provider passed the schema on with only `$schema` removed, so the first real call with it would have been refused; the deploy's AI check (`z.int()`, which also yields `minimum` and `maximum`) had not reached that point because the model returned 404.
- **Root cause:** the provider was written from the shape of `output_config.format` without the list of JSON Schema features structured outputs supports; the SDK applies its own transform only in its Zod and JSON-schema helpers, which the provider does not use.
- **Fix:** PR `m3/05-vision-estimate`: the provider passes every schema through the SDK's `transformJSONSchema`; Zod still checks the limits.
- **Prevention:** a provider test asserts that `minimum` and `maximum` leave the schema sent to the model; "Rules" in `docs/ai.md` names the transform.
- **Status:** guarded

### L-046 · 2026-11-23 · food · A meal item's gram stepper showed "399" with no unit
- **What happened:** bw opened a meal and asked what the 399 under 椰浆饭 meant. It was the portion in grams, but the stepper showed the bare number.
- **Root cause:** `Stepper` was built for the workout panel, where the label beside it names the unit (kg, reps). The meal item reused it without that label, and nothing in the component asked for a unit.
- **Fix:** PR `m3/02-grams-unit` adds an optional `unit` to `Stepper`, shown small after the number, and the meal item passes "g".
- **Prevention:** design principle 5 ("units on every number") applies to steppers: a stepper with no label naming its unit passes `unit`.
- **Status:** documented

### L-045 · 2026-11-23 · ui · The tab bar and dock floated over the search results while the iPhone keyboard was open
- **What happened:** bw searched the food table on the manual screen on the iPhone. With the keyboard open, the dock and the tab bar stood above it with the tab bar's empty home-indicator inset below them, and the results had about half the space left.
- **Root cause:** the manual screen was the first tab screen with a search field on the page itself (the exercise searches are in sheets, which follow the visual viewport since #121). The tab bar and dock were designed only for the keyboard-closed state, and the cloud's Chromium shows no on-screen keyboard, so no test saw it.
- **Fix:** PR `m3/11-keyboard-dock` hides the tab bar while a text field has focus and moves `.screen-dock` down to the keyboard; `e2e/food.spec.ts` checks the tab bar hides while searching.
- **Prevention:** "Navigation" in `docs/design-system.md` states the keyboard-open state of the tab bar and dock; a new screen with a text field is designed for the keyboard-open state too.
- **Status:** documented

### L-044 · 2026-11-23 · git · Conflict markers in ROADMAP and STATUS were committed and pushed
- **What happened:** merging `main` into `m4/01-target-calculator` after #157 was squash-merged conflicted in three files. Only the code file was resolved; `git add -A` then committed `docs/ROADMAP.md` and `docs/STATUS.md` with their conflict markers, and the branch was pushed before the PR was opened.
- **Root cause:** the merge output was cut to its last lines, so two of the three conflicts went unseen, and `pnpm check` does not read Markdown, so nothing failed.
- **Fix:** the next commit on the same branch resolves both files (only this branch's own edits differed).
- **Prevention:** "Git" in `docs/conventions.md`: run `git diff --check origin/main` after resolving a merge and before staging, and never stage an unfinished merge with `git add -A`.
- **Status:** documented

### L-043 · 2026-11-22 · ui · "新建食物" did nothing when tapped right after the manual screen opened
- **What happened:** on #154 the Device layout job failed on iPhone SE: the test opened `/food/add` and tapped "新建食物" at once, and the sheet never opened.
- **Root cause:** a repeat of L-028. The manual screen's dock was prerendered and tappable before hydration, although `docs/conventions.md` already says a writing button renders only once its data has loaded. The rule was prose and the new screen had no delayed-chunk test. Reproduced in Chromium with the chunks delayed by 400 ms.
- **Fix:** PR `m3/02-frequent-foods` renders the dock only once the foods have loaded, and adds the delayed-chunk test for it.
- **Prevention:** `docs/conventions.md` now requires the delayed-chunk e2e test for every new screen whose first control writes, not only the render rule.
- **Status:** documented

### L-042 · 2026-11-22 · sync · Every push was refused with 401: the client sent the token without "Bearer "
- **What happened:** after M2-05 shipped, backup on bw's iPhone never succeeded: 94 changes stayed pending and Diagnostics showed `POST /api/sync/push answered 401` on every run, including the retry after a token refresh.
- **Root cause:** the API's auth middleware (M2-02) reads `x-gainframe-token` as `Bearer <token>`, and its tests sent that format; the web API client (M2-05) sent the bare token, and its tests asserted the bare token. Each side was tested only against its own idea of the format, and nothing exercised the two together before the iPhone did.
- **Fix:** PR `m2/05-sync-diagnostics`: the header name, its formatter and its parser live in `packages/shared/src/token-header.ts`, and both apps use them. The sync engine also records a failure that has no API status (a response that fails its schema, a storage error) in Diagnostics, which before left no trace.
- **Prevention:** rule in "Active rules": a value one app writes and the other parses (a header format, a query parameter, a body shape) is defined once in `packages/shared`, with the formatter and the parser tested against each other; tests on either side import it instead of writing the literal.
- **Status:** guarded (shared module and its round-trip test)

### L-041 · 2026-11-22 · pwa · Every offline navigation reloaded the whole page
- **What happened:** `e2e/offline.spec.ts` failed on `main` after #145 on iPhone 17e (WebKit), blocking a deploy, and once before on iPhone SE (2026-11-17): after finishing offline, tapping 完成 on the summary left the page at `/workout/summary`. Re-runs passed.
- **Root cause:** a client-side navigation fetches the next page's RSC payload as `summary.txt?_rsc=<hash>`. The service worker precaches `summary.txt` without parameters and Serwist ignores only `utm_*` and `fbclid` when matching, so offline every payload request missed the precache, failed, and Next fell back to loading the whole document. Measured in Chromium by logging requests: after going offline each tap produced a failed `.txt?_rsc=` fetch followed by a `document` request, and the test tapped 完成 7 ms before the reloaded summary's `load` event, before hydration. That tap was lost now and then in WebKit, as in L-028. Users were affected too: at the gym every tab switch was a full page load, which also dropped in-memory state such as the summary's celebration.
- **Fix:** PR `m1/offline-summary-flake`: `src/sw/sw.ts` ignores the `_rsc` parameter when matching the precache, so offline navigations stay client-side. The spec sets a marker on `window` once offline and asserts it survives to the history page; without the fix it fails on every run.
- **Prevention:** the marker assertion in `e2e/offline.spec.ts` (guarded). Rule in "Tests" in `docs/conventions.md`: an e2e flake gets measured (request and navigation log) before it is re-run away.
- **Status:** guarded

### L-040 · 2026-11-22 · test · Two integration test files migrated the database at the same time
- **What happened:** CI's Check and build failed on PR #140 with `duplicate key value violates unique constraint "pg_namespace_nspname_index"` from `CREATE SCHEMA IF NOT EXISTS "drizzle"`; the same tests had passed on #139 and locally.
- **Root cause:** `sync.int.test.ts` (#139) ran the migrations in `beforeAll` while `migrate.int.test.ts` ran them in another worker. `IF NOT EXISTS` does not make two concurrent `CREATE SCHEMA` statements safe; whichever commits second fails. Whether they overlap depends on timing, so it passed twice before failing.
- **Fix:** the integration project's `globalSetup` (`apps/api/src/db/integration-setup.ts`) migrates once before any file runs; test files no longer migrate.
- **Prevention:** rule in "Tests" in `docs/conventions.md`: integration test files share one database and never change its schema; only the global setup and `migrate.int.test.ts` migrate.
- **Status:** documented

### L-039 · 2026-11-22 · infra · A Terraform plan comment showed the Cognito client ID
- **What happened:** the dev plan posted on PR #140 listed the Cognito web client in full, its ID included, in a public comment and in the job log. The comment was edited by hand.
- **Root cause:** `plan.yml` replaced only the account ID. Terraform prints a resource's ID in every in-place update, and the auth module (M2-02) added resources whose IDs CLAUDE.md lists as never to appear in PRs or CI logs. Marking the outputs `sensitive` hides outputs, not resource attributes in a plan.
- **Fix:** `.github/scripts/mask-cognito-ids.sh` reads the pool and client IDs from the state outputs after `terraform init`, masks them for the rest of the job and lists them for the plan comment, which replaces them; `plan.yml` and `deploy.yml` run it before plan and apply.
- **Prevention:** the script runs in both workflows; a new resource whose ID is private gets an output and a line in that script in the same PR (this entry).
- **Status:** guarded

### L-038 · 2026-11-22 · workout · The first rest cue fix missed WebKit's silent audio context
- **What happened:** after L-037's fix bw still heard no cue at times while staying in the app, possibly only after having switched away earlier in the workout.
- **Root cause:** L-037 assumed that iOS returns the audio context to a working state on return and fixed only the delay. Open WebKit bugs ([263627](https://bugs.webkit.org/show_bug.cgi?id=263627), [276016](https://bugs.webkit.org/show_bug.cgi?id=276016)) report that a context can come back reporting `running` while it plays nothing, and it stays that way, so every later cue in the workout is silent. The bug tracker was not searched before the first fix, although the rule to read current platform behaviour first (L-004, L-016) covers it.
- **Fix:** `m1/rest-cue-fresh-context`: the context is suspended and resumed on each return (the workaround in those bugs), any tap in an open workout unlocks the audio, and the first tap after the page was hidden replaces the context with a new one.
- **Prevention:** `rest-cue.test.ts` covers the return, the replacement and the tap; "Read current vendor and platform docs" now names the vendor's bug tracker for platform defects (this entry).
- **Status:** guarded

### L-037 · 2026-11-21 · workout · The rest cue was sometimes silent on the iPhone
- **What happened:** during the field week bw found that the rest timer sometimes ended without a sound.
- **Root cause:** `playRestCue` played only when the audio context was `running` and otherwise returned silently. iOS interrupts the context while the app is hidden and resumes it about 50 ms after the app is shown again (ADR-0005's measurement), but the rest timer asks for the cue in the render that follows `visibilitychange`, before that. A rest that ended while bw was in another app therefore came back silent, and the return cue plays only once. Another app's sound interrupting the context on screen had the same effect. The ADR measured the resume delay; the code did not account for it.
- **Fix:** `m1/rest-cue-resume`: a cue asked for while the context is not running resumes it and plays when it runs again, unless that takes longer than a second.
- **Prevention:** `rest-cue.test.ts` covers the cue with an interrupted context that resumes late, too late and never.
- **Status:** guarded

### L-036 · 2026-11-17 · test · Adding built-in exercises broke two e2e tests
- **What happened:** on the first exercise library PR, CI's Device layout job failed twice: the picker test that creates a missing exercise named it 地雷管推举, which became a built-in exercise, so the library showed two matches; the keyboard test searched 哑铃飞鸟, which now also matched 上斜哑铃飞鸟, so its last result sat below the keyboard on iPhone SE.
- **Root cause:** both tests depended on the catalog's content (which names exist, how many match a query) without saying so. `pnpm check` cannot see e2e specs, and the PR was pushed before running them.
- **Fix:** the missing exercise is 地雷管划船, and the keyboard test searches 前平举, which matches two exercises again, the case its comment describes.
- **Prevention:** rule in "Tests" in `docs/conventions.md`: a spec that needs a missing exercise or a fixed number of search results says so in a comment, and a change to the built-in catalog runs the specs that search it (`grep -l searchbox e2e`) before pushing.
- **Status:** documented

### L-035 · 2026-11-17 · ui · The exercise picker's results were under the iPhone keyboard
- **What happened:** bw, on the iPhone: in the plan editor's "添加到「…」" sheet, a search that left two results shrank the sheet to the bottom of the screen, under the keyboard, so a result could be tapped only after closing the keyboard. The workout's picker shares the sheet and had the same defect.
- **Root cause:** the sheet was sized to the layout viewport (`position: fixed; inset: 0`). iOS Safari shows the keyboard over the page and shrinks only the visual viewport, so a panel anchored to the bottom sits under the keyboard. The sheet rules covered focus and scrolling on opening (L-019, L-020) but not the keyboard; Chromium in the container and Playwright's WebKit show no on-screen keyboard, so no test saw it.
- **Fix:** PR `m1/fix-sheet-keyboard`: `Sheet` sets `--sheet-top`, `--sheet-height` and `--sheet-below` from `window.visualViewport` while open, and the picker sheets keep their full height (`fullHeight`).
- **Prevention:** "Sheets" in `docs/design-system.md` states the rule; `e2e/sheet.spec.ts` shortens the visual viewport and checks the panel and the last result end above it, and that the panel height does not change while the search narrows (fails without the fix, checked).
- **Status:** guarded

### L-034 · 2026-11-16 · test · The sheet's per-frame test failed on a slow runner
- **What happened:** CI's Device layout job failed on iPhone SE (WebKit) on a PR that touches no sheet code: the first sampled frame of the exercise sheet was at 324 px, above the half-viewport bound of 333.5 px. The same test had failed once before on iPhone 17 Pro Max (#98) and was left as a follow-up.
- **Root cause:** the sampler waited for its first `requestAnimationFrame` after the tap. On a busy runner that frame comes late, after the spring has already moved the panel, so "the first sample" was not the start of the animation. The assertion was right; the measurement started at an arbitrary moment.
- **Fix:** PR `m1/fix-sheet-test-race`: a `MutationObserver` takes the first sample the moment the panel is in an open dialog, before any animation frame; later samples still come one per frame. The test still fails when `overflow: clip` is removed from `.sheet-dialog` (checked).
- **Prevention:** "Tests" in `docs/conventions.md`: a per-frame sample starts from the DOM change that begins the animation, not from the first frame after the action. A failure seen once on a diff that cannot cause it is investigated then, not parked until it recurs.
- **Status:** documented

### L-033 · 2026-11-16 · test · The offline test failed on the iPhone with "WebKit encountered an internal error"
- **What happened:** on #103 the new `e2e/offline.spec.ts` passed on Chromium and failed on iPhone SE in CI at the first navigation after `context.setOffline(true)`.
- **Root cause:** Playwright's WebKit applies its offline emulation, and request routing too, before the service worker sees a navigation: a second attempt with `context.route(...).abort()` failed with "Blocked by Web Inspector". Chromium lets the worker answer both ways. WebKit runs only in CI, so neither showed locally.
- **Fix:** #103 starts its own copy of the e2e server (`e2e/site-server.ts`) and shuts it down to go offline, so no browser-level emulation is involved.
- **Prevention:** rule added under "Active rules"; with workers blocked the same spec fails at the first navigation (`ERR_CONNECTION_REFUSED`), which proves the network is gone.
- **Status:** documented

### L-032 · 2026-11-16 · pwa · The update watcher threw on every page load in e2e
- **What happened:** on #102 the Device layout job failed on both devices: Diagnostics listed "Cannot read properties of undefined (reading 'waiting')" instead of no errors.
- **Root cause:** `<ServiceWorker>` passed the value `navigator.serviceWorker.register()` resolved with straight to the update watcher. With service workers blocked (the e2e configuration), Playwright resolves `register()` without a registration. The manual check ran with workers enabled, so it did not show.
- **Fix:** #102 watches the registration from `navigator.serviceWorker.ready`, which resolves only once a worker is active and never where workers are blocked.
- **Prevention:** `e2e/diagnostics.spec.ts` expects no recorded error after opening the app, so any error thrown on load fails it on every device.
- **Status:** guarded

### L-031 · 2026-11-16 · process · A pull request was pushed with a lint error
- **What happened:** the first push of #100 failed "Check and build": `e2e/diagnostics.spec.ts` read the recorded clipboard text as `any` (`@typescript-eslint/no-unsafe-*`). A second commit fixed it before review.
- **Root cause:** `pnpm check` ran before the e2e spec was written; the spec was then run with Playwright only, which does not lint, and the branch was committed without checking again.
- **Fix:** #100's second commit types the value read from the page (`Array.isArray` then `map(String)`).
- **Prevention:** rule added under "Active rules".
- **Status:** documented

### L-030 · 2026-11-15 · ci · GitHub Actions stopped running when the month's included minutes ran out
- **What happened:** on 2026-11-15 every workflow (CI on #98, Terraform plan, the dev deploy) failed after three seconds with no log. bw found in Billing that the USD 12 of included Actions compute for November was used up; it resets on 2026-12-01.
- **Root cause:** the repository is private, so Actions minutes are billed, and nobody tracked them. The Device layout job grew with every e2e spec and ran every spec on all six devices on each PR push and again on `main`: about 10 billed minutes a run, plus 4 for the other jobs, so each merged PR cost about 30 minutes before any fix-up push.
- **Fix:** PR `m1/ci-minutes`: pull requests run the device tests on iPhone SE and Galaxy S24 only, `main` keeps the full matrix, and docs-only pull requests skip the tests while the required check still reports.
- **Prevention:** "GitHub Actions minutes" in `docs/infra.md` records the per-job cost and the retro usage check; rule added under "Active rules".
- **Status:** documented

### L-029 · 2026-11-15 · test · The swipe test passed in Chromium and failed on every iPhone
- **What happened:** the Device layout job failed on #96 on all four WebKit iPhones: after the test dragged a history set row left with `page.mouse`, the set's edit sheet was open and covered the revealed "Delete" button. Pixel 7 and Galaxy S24 (Chromium) passed, as did the local Chromium run.
- **Root cause:** Playwright's mouse in emulated mobile WebKit did not produce the drag a finger produces; the gesture ended as a tap on the row, which opens the sheet. The test simulated the wrong input, and WebKit only runs in CI (L-027).
- **Fix:** PR `m1/10-edit-past-sets`: the test swipes with touch `PointerEvent`s dispatched on the row and the window (`swipeLeft`), the input Motion's drag reads on a phone.
- **Prevention:** rule added under "Active rules".
- **Status:** documented

### L-028 · 2026-11-13 · ui · "New plan" sometimes did nothing
- **What happened:** the Device layout job failed now and then on WebKit (iPhone SE on `main`, iPhone 17 Pro Max on #79): after tapping "新建计划" the plan editor never appeared. STATUS suspected the hash being read before `router.push` updated the URL.
- **Root cause:** the static export prerenders the button, so it is visible and tappable before React hydrates the page and attaches its handler. The test tapped it right after `goto`; on a slower WebKit run the tap landed before hydration and was lost. A user opening the page on a slow phone could lose the tap the same way. Reproduced in Chromium by delaying the JavaScript chunks by 400 ms.
- **Fix:** PR `m1/plan-create-flake` renders the button only once the plan list has loaded, which happens after hydration. A new e2e test delays the chunks and taps at once.
- **Prevention:** rule added under "Active rules".
- **Status:** documented

### L-027 · 2026-11-09 · test · A plan test passed in Chromium and failed on every iPhone
- **What happened:** on #72 the Device layout job failed on the four WebKit projects: the plan row's text was not found after editing the item in its sheet. It passed on Pixel 7 and Galaxy S24, the only projects the cloud container can run.
- **Root cause:** the test asserted only the final row text, so a wrong intermediate value went unnoticed, and it ran only in Chromium before pushing. Two WebKit differences were possible: the inert page behind a modal `<dialog>` is hidden from role queries, and the select-on-focus of a tapped field may not survive the tap.
- **Fix:** PR `m1/09-plan-items` closes the sheet and waits for it to hide before checking the row. That alone did not pass: the typed rep counts were most likely appended to the old value in WebKit (see the stepper follow-up in STATUS), so the test now fills the fields and asserts each stored value before moving on.
- **Prevention:** rule added under "Active rules".
- **Status:** documented

### L-026 · 2026-11-09 · ui · The plan editor did not show new days
- **What happened:** writing the plan editor's e2e test, renaming a day and adding a day were stored in IndexedDB but the screen kept the old rows; renaming the plan did update it.
- **Root cause:** the editor's loader first awaited our own async helpers (`repos.plans.get`, an `activePlan` helper), then read the days. `liveQuery` records which tables a query reads through Dexie's async context, and that context did not survive awaiting the helpers' native promises, so the later reads of `planDays` and `planItems` were not observed. Only the `plans` read, made first, was.
- **Fix:** PR `m1/09-plan-editor`: the plan loaders in `src/db/plans.ts` read every table with direct Dexie calls.
- **Prevention:** rule added under "Active rules" and in "Data on the device" in `docs/conventions.md`; `e2e/plans.spec.ts` renames and adds a day and fails without the fix.
- **Status:** guarded

### L-025 · 2026-11-09 · ui · The workout in progress had no way back
- **What happened:** after starting a workout and adding an exercise, the Workout tab showed only the workout, whose one exit was "Finish workout". bw could not get back to the tab's home or the library without ending the workout. Found by bw on the iPhone.
- **Root cause:** M1-05 replaced the tab's content with the active workout instead of giving it its own page, and nothing checked that every screen can be left.
- **Fix:** PR `m1/05-workout-back` moves the workout to `/workout/session` with a back link; the tab shows "Continue workout"; the finish sheet can also discard the workout.
- **Prevention:** rule added under "Active rules"; `BackLink` component; `e2e/layout.spec.ts` checks the back link of every page listed with a parent.
- **Status:** guarded

### L-024 · 2026-11-09 · test · The workout e2e test failed once in CI
- **What happened:** on #67 the Device layout job failed on Pixel 7 only: the note saved in the sheet was missing after the reload. The first fix then failed locally on repeat, because the locator also matched the note's text field in the closing sheet.
- **Root cause:** the test clicked "Save" and navigated at once, while the Dexie write was still in flight; leaving the page abandoned it. The test had been run once per device before pushing, which hid the timing.
- **Fix:** #67 waits for the note's paragraph on the card and for the picked kind chip's `aria-pressed` before leaving the page.
- **Prevention:** rule added under "Active rules": wait for the stored value to show before navigating, and run new e2e tests with `--repeat-each` before pushing.
- **Status:** documented

### L-023 · 2026-11-09 · ui · The sheet kept flashing because its dialog scrolled
- **What happened:** after L-020 the sheet still flashed on the iPhone. A first follow-up (PR `m1/04-sheet-entry-after-open`, starting the animation after `showModal()`) changed nothing. bw's 60 fps screen recording showed the panel appear at its final place, slide up off the top, then snap back.
- **Root cause:** a modal `<dialog>` is a scroll container (UA `overflow: auto`). The panel starts translated below the dialog, so the dialog became scrollable and the browser scrolled it to show the panel; as the panel rose, the scroll range shrank until it snapped to 0. Chromium did the same (the first measurement showed the panel's top fixed at 40 px during the "animation"), but the move was smooth there, and the reading was misinterpreted. Both earlier fixes were guesses that were not checked against a measurement of the failure.
- **Fix:** PR `m1/04-sheet-dialog-clip`: `.sheet-dialog { overflow: clip }`, which cannot scroll; the `useAnimationControls` change is reverted. `focus({ preventScroll: true })` (L-020) stays as good practice.
- **Prevention:** `e2e/sheet.spec.ts` samples every frame of the opening on all six devices (WebKit in CI) and fails if the dialog scrolls or the panel does not start in the lower half. It fails without the fix. New Active rule: measure the failure before fixing it, and keep the measurement as a test.
- **Status:** guarded

### L-022 · 2026-11-09 · ci · An older commit's deploy overwrote a newer one on dev
- **What happened:** bw reinstalled the app and still had no muscle picker. #56 merged before #55, but its CI finished later, so its deploy ran after #55's and put the older commit back on dev. Both deploys reported success.
- **Root cause:** `deploy.yml` deploys whichever commit's CI just passed. The concurrency group only orders the deploys by when they start, not by commit order, and nothing checked that the commit was still current.
- **Fix:** PR `m1/deploy-latest-only`: a first job compares the commit with the tip of `main` and skips the deploy when it is older; the rerun of #55's deploy restored dev.
- **Prevention:** the check is part of the workflow, so every deploy goes through it.
- **Status:** guarded

### L-021 · 2026-11-09 · ui · A focus ring stayed on a row after closing its sheet
- **What happened:** bw closed an exercise sheet on the iPhone and the row that opened it kept a blue focus ring.
- **Root cause:** a closing modal `<dialog>` returns focus to the element that had it, and WebKit treats that programmatic focus as `:focus-visible` even after a tap. Chromium does not, so the desktop check missed it.
- **Fix:** PR `m1/04-sheet-open-flash`: `src/instrumentation-client.ts` marks `<html data-input="keyboard">` on key presses and clears it on pointer input; the focus ring in `globals.css` applies only then.
- **Prevention:** the ring rule itself depends on the input mode, so every element gets the same behaviour.
- **Status:** guarded

### L-020 · 2026-11-09 · ui · The sheet flashed open, vanished and then slid in
- **What happened:** after L-019, bw saw every sheet on the iPhone appear for a moment, disappear, and then rise correctly.
- **Root cause:** the L-019 fix focuses the panel right after `showModal()`, while the panel is still translated below the screen for its entry animation. WebKit scrolls a focused element into view, so the panel showed for a frame before the animation moved it back down. Desktop Chromium does not scroll there, so the check in Chromium did not show it.
- **Fix:** PR `m1/04-sheet-open-flash`: `focus({ preventScroll: true })`.
- **Prevention:** an ESLint rule in `eslint.config.js` rejects any `focus()` call in the web app without `preventScroll`.
- **Status:** guarded

### L-019 · 2026-11-09 · ui · The first bottom sheet raised the keyboard and let the page scroll behind it
- **What happened:** bw opened the exercise sheet on the iPhone: the keyboard came up at once and pushed the sheet off screen, swiping scrolled the library behind the sheet, and there was no visible way to close it.
- **Root cause:** `showModal()` focuses the first focusable element, which was a text field, and iOS opens the keyboard for any focused field. A modal `<dialog>` makes the page inert but does not stop it scrolling on iOS. The sheet was checked in desktop Chromium only, where neither shows, and the scrim was the only close control besides Escape, which a phone does not have.
- **Fix:** PR `m1/04-sheet-fixes`: the sheet focuses its own panel after opening, `html:has(.sheet-dialog[open])` stops page scroll, and it closes with a close button or a downward drag of its header.
- **Prevention:** "Sheets" in `docs/design-system.md` now lists these three requirements, and they live in the one `Sheet` primitive every sheet uses. New Active rule.
- **Status:** documented

### L-018 · 2026-11-09 · motion · Reduce Motion tab switches overlapped the text of two screens
- **What happened:** bw turned on Reduce Motion on the iPhone after M1-03; switching tabs, the text changed slowly and felt uncomfortable.
- **Root cause:** the reduced-motion rule turned the tab transition into a 200 ms fade out of the old screen and fade in of the new one at the same time, so both screens' text was visible on top of each other. "Every motion becomes a fade" was applied to a whole-screen change without asking whether a fade suits it; the check in Chromium measured the animation names and durations, not how it reads.
- **Fix:** PR `m1/03-reduced-motion-tabs`: under Reduce Motion the view transition pseudo-elements do not animate, so the screen swaps at once (as the Next.js view transitions guide recommends).
- **Prevention:** new Active rule; the exception is written into "Motion" in `docs/design-system.md`.
- **Status:** documented

### L-017 · 2026-11-07 · pwa · Test steps told bw to type a URL into the installed app
- **What happened:** The M0-13 handover asked bw to open `/dev/rest-timer.html` by typing the address inside the home-screen app. bw asked whether to delete and re-add the app; an installed web app has no address bar and always opens at the manifest `start_url`, so the page was unreachable.
- **Root cause:** The steps were written for a browser tab, not for the standalone app the test required. No rule said how bw reaches a page on the iPhone.
- **Fix:** PR `m0/13-dev-page-links` (dev builds link the dev pages from the home page); corrected in chat.
- **Prevention:** new Active rule; every new dev page gets a link from the dev home page (`src/app/page.tsx`).
- **Status:** documented

### L-016 · 2026-11-06 · pwa · The status bar blur still covered the title after L-015
- **What happened:** after the L-015 fix bw re-installed the app; the title was below the status bar but still partly blurred.
- **Root cause:** L-015 treated the blur as a strip of fixed height and added a gutter. iOS 26+ instead paints a progressive "scroll pocket" blur over the top of an installed web app, well below the status bar, and removes it only when an opaque `position: fixed` element touches the top edge across at least 80% of the width. Nobody looked up how the current iOS draws installed web apps before fixing; the first fix was a guess.
- **Fix:** PR `m0/launch-polish`: a fixed `.status-bar-fill` strip in the root layout, the status bar's height, in `--bg`.
- **Prevention:** before fixing platform rendering behaviour (iOS/Android/browser chrome), search for the current platform's documented behaviour and cite it in the PR; the cross-device QA work (`m0/device-qa`) adds automated device checks.
- **Status:** documented

### L-015 · 2026-11-06 · pwa · The page title sat under the iOS status bar blur
- **What happened:** after M0-12 bw installed the app on the iPhone; the "Gainframe" heading started at the very left edge and directly under the status bar, where iOS blurs the content, so it was hard to read.
- **Root cause:** `body` was padded by exactly the safe-area insets, with no gutter, although the prototype pads screens by the inset plus 20 px. The Chromium check could not catch it: desktop Chromium reports zero safe-area insets.
- **Fix:** PR `m0/12-safe-area-spacing`: `body` padding is the inset plus `--space-20` at the top and bottom and `max(--space-20, inset)` at the sides.
- **Prevention:** "Screen edges" in `docs/design-system.md` states the padding rule; anything that depends on safe areas is verified on the iPhone, not in a desktop browser.
- **Status:** documented

### L-014 · 2026-11-06 · ci · The smoke test passed while the API could not reach its database
- **What happened:** bw opened `/api/health` on dev and got `{"status":"error","database":"unreachable"}`. The deploy logs of 2026-11-04 and 2026-11-05 both show `curl: (22) ... 503`, yet the smoke test passed. CloudWatch showed `password authentication failed for user 'neondb_owner'`: the Neon `dev` branch behind the SSM connection string no longer existed. The Neon console creates a branch with "Auto-delete: after 1 day" by default.
- **Root cause:** the health request ran as `$(curl -f ... | tr | awk)`. Bash takes a pipeline's exit status from its last command, so curl's failure was discarded and the step only checked that a request ID came back. The smoke test asserted that the API answered, not that it was healthy. Separately, the dev setup steps never mentioned the Neon branch, so its auto-delete default went unnoticed.
- **Fix:** PR `m0/smoke-test-health`: the smoke test requires status 200 and `database: connected`, with curl outside any pipeline. bw recreated the `dev` branch with auto-delete off and wrote its connection string to SSM; `infra/envs/dev/README.md` now names the branch and the setting.
- **Prevention:** in workflow scripts, never put a command whose failure matters inside a pipeline or `$(...)` with other commands; capture its output to a file first. A smoke test asserts the healthy result, not just a response.
- **Status:** guarded (the smoke test fails on an unhealthy API)

### L-013 · 2026-11-04 · ci · The first deploy's smoke test failed on CLI output
- **What happened:** the first run of `deploy.yml` deployed correctly and found the access line, then failed in `jq`: `aws logs filter-log-events --output text` printed the message and a second line `None`. Found in CI.
- **Root cause:** the AWS CLI paginates this call by default, and text output prints the queried value once per page. The step was linted but never run, because `workflow_run` workflows only run from `main`.
- **Fix:** follow-up PR to M0-10 queries with `--output json` and picks the first event with `jq`.
- **Prevention:** rule added under "Active rules": parse AWS CLI results as JSON (`--output json` + `jq`), never text output.
- **Status:** documented

### L-012 · 2026-11-04 · infra · The CI roles' trust policies never matched GitHub's OIDC subject
- **What happened:** the first workflow to assume `gainframe-ci-plan` (M0-10) failed with "Not authorized to perform sts:AssumeRoleWithWebIdentity". Decoding the token in the job showed the subject `repo:brianwong0819@59221587/gainframe@1439499232:pull_request`; the trust policies from M0-07 expected `repo:brianwong0819/gainframe:pull_request`. Found in CI.
- **Root cause:** the trust conditions were written from the documented legacy subject format, and M0-07's Verify checked only that the roles existed, not that a workflow could assume them. GitHub sends the immutable form (owner and repository IDs) for this repository.
- **Fix:** PR for M0-10 pins both trust policies to the immutable subject.
- **Prevention:** the plan workflow assumes the plan role on every infrastructure pull request, and the deploy assumes the apply role on every merge, so a trust mismatch now fails a check. Rule added under "Active rules": verify an identity or permission change by exercising it from the real caller, not by reading the resource.
- **Status:** guarded

### L-011 · 2026-11-03 · infra · The dev first-apply steps failed on bw's machine
- **What happened:** following `infra/envs/dev/README.md`, `pnpm build` failed with "Command build not found" and `cd infra/envs/dev` failed, because the terminal was in `C:\Users\brian`. Then `terraform init` and `curl.exe` to CloudFront failed with connection resets over IPv6. Found by bw during the M0-08 apply.
- **Root cause:** the steps said "from the repository root" without a `cd` command, and were checked only in the cloud container (bash, a different network). Nothing covered a provider download failing.
- **Fix:** the README now starts with `cd C:\dev\gainframe` and `git pull`, uses `curl.exe -4`, and documents installing providers with `terraform init "-plugin-dir=..."`; the bootstrap README names its folder.
- **Prevention:** rule added under "Active rules": every command block for bw starts with `cd` to an absolute path and gives the fallback for each download.
- **Status:** documented

### L-010 · 2026-11-03 · infra · A Terraform flag broke in PowerShell
- **What happened:** the M0-07 first-apply steps used `terraform plan -out=bootstrap.tfplan`; in PowerShell it failed with "Too many command line arguments". Found by bw during the apply.
- **Root cause:** PowerShell splits an unquoted argument that starts with `-` at the `.`, so Terraform received two arguments. The steps were checked with bash in the cloud container, not PowerShell.
- **Fix:** PR for M0-07 quotes the argument in `infra/bootstrap/README.md`.
- **Prevention:** rule added under "Active rules": quote `-flag=value.ext` arguments in every PowerShell command given to bw.
- **Status:** documented

### L-009 · 2026-11-02 · process · Plan and code problems surfaced in a batch
- **What happened:** the maintainability review before M0-06 found a dozen issues at once (no logging design, an alarm that could never fire, an ADR number collision, a `.env` deny gap). bw asked for regular, proactive reviews so problems do not pile up until late.
- **Root cause:** reviews were scheduled only at milestone retros; no step in a task checked whether the change affected later ROADMAP tasks.
- **Fix:** PR for M0-06.
- **Prevention:** "Look ahead" step added to the work loop in `CLAUDE.md` and to `/finish-task` (check affected later tasks; whole-repository review at each milestone's midpoint); `/retro` now walks the next milestone's tasks against the current code.
- **Status:** documented

### L-008 · 2026-11-02 · process · A PR shipped from an auto-generated branch name
- **What happened:** the M0-05 PR (#4) used the cloud session's branch `claude/project-thread-8yxg8c`; bw asked why the name was so odd.
- **Root cause:** the session's suggested branch was used instead of the convention in `docs/conventions.md`.
- **Fix:** later work uses `m0/...` branches.
- **Prevention:** rule added under "Active rules"; `/start-task` already creates the branch by convention.
- **Status:** documented

### L-007 · 2026-11-02 · process · Two documents claimed ADR-0001
- **What happened:** ROADMAP M0-13 and `architecture.md` reserved ADR-0001 for sync rules, but M0-03 used ADR-0001 for the AWS account model. Found in the maintainability review.
- **Root cause:** ADR numbers were assigned in the plan before the ADRs existed; writing ADR-0001 did not trigger a search for other references.
- **Fix:** planned ADRs renumbered (sync 0002, PWA 0003, iOS timer 0004) in PR `m0/review-maintainability`.
- **Prevention:** rule added under "Active rules": cite planned ADRs by topic, numbers only once written.
- **Status:** documented

### L-006 · 2026-11-02 · tooling · Claude Code could read `apps/api/.env`
- **What happened:** `.claude/settings.json` denied `Read(./.env)` at the repository root only. M0-05 added `apps/api/.env` (the database URL), which the patterns did not cover. Found in the maintainability review; no secret was read.
- **Root cause:** the deny list was written before the monorepo had per-app env files, and M0-05 did not re-check it.
- **Fix:** patterns changed to `./**/.env` and friends in PR `m0/review-maintainability`.
- **Prevention:** rule added under "Active rules". gitleaks in CI (M0-06) is the automated backstop for anything committed.
- **Status:** documented

### L-005 · 2026-11-02 · process · A password appeared in a shared screenshot
- **What happened:** following CLI instructions that included a password argument, bw shared a terminal screenshot that showed the typed password. The command failed, so the password was never set.
- **Root cause:** the instructions put a secret on the command line and did not say what to hide before sharing output.
- **Fix:** bw was told not to reuse that password anywhere.
- **Prevention:** instructions never put secrets on a command line when a prompt or console form exists, and every request for a screenshot or output names what to mask (rule added under "Active rules").
- **Status:** documented

### L-004 · 2026-11-02 · infra · M0-03 was planned against the old AWS account model
- **What happened:** ROADMAP M0-03 told bw to create an IAM Identity Center admin user and work in `ap-southeast-1`. On the 2026 account plan, Identity Center and IAM-user console passwords are blocked by AWS-managed SCPs, and the account was region-locked to `ap-southeast-2`. Several attempts (an IAM user, CloudShell `create-login-profile`) failed before the cause was found.
- **Root cause:** the account steps were written from memory of the pre-2026 account model; AWS's current sign-up and account-plan docs were not read while planning.
- **Fix:** advanced features activated and the Region SCP edited ([ADR-0001](adr/0001-aws-account-model.md)); `docs/infra.md` and `docs/setup-windows.md` updated.
- **Prevention:** `docs/infra.md` now records the account structure and guardrails; rule added under "Active rules" to read the vendor's current docs before planning console or account steps.
- **Status:** documented

### L-003 · 2026-10-30 · tooling · User-level installs from a remote session did not reach bw's terminal
- **What happened:** fnm's Node 24 and pnpm were installed through a remote session and reported working, but in bw's own PowerShell `fnm list` showed only `system`.
- **Root cause:** the remote session's user environment (fnm directory / PATH) differed from bw's interactive shell; the check ran in the session's shell, not bw's.
- **Fix:** bw re-ran `fnm install 24; fnm default 24; corepack enable` in their own terminal.
- **Prevention:** after any remote install, the final check is run by bw in a freshly opened terminal; per-user tools (fnm, Node, pnpm, shell profile) are installed in bw's own terminal.
- **Status:** documented

### L-002 · 2026-10-30 · process · Reported a repo move as correct when `.git` was missing
- **What happened:** after bw moved the repo to `C:\dev\gainframe`, Claude listed the folder, saw the expected files and said it was correct. The `.git` folder was gone, so it was not a git repository.
- **Root cause:** checked by eye against a file list instead of running the check the doc itself gives (`git status`); "the files look right" was taken as proof.
- **Fix:** re-clone from GitHub; setup doc already says to verify with `git status`.
- **Prevention:** verify with the real command's output, never by inspecting a listing (rule added under "Active rules").
- **Status:** documented

### L-001 · 2026-10-30 · tooling · Setup guide assumed `winget` exists
- **What happened:** bw ran `winget install --id Git.Git` from `docs/setup-windows.md` and got "winget is not recognized".
- **Root cause:** the guide was written for a fresh, fully updated Windows and never checked its own prerequisites; it also skipped "open a new terminal after installing" and the PowerShell profile/execution-policy steps.
- **Fix:** PR `m0/02-winget-fallback`.
- **Prevention:** setup docs start each section with a one-line check of their prerequisite and give the fallback when it fails (rule added under "Active rules").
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

### Retro M0 and M1 · 2026-11-16
M0 had no retro of its own, so this one covers both milestones.
- **Lessons:** L-001 to L-014 (M0), L-015 to L-033 (M1). Nine of the M1 lessons share one root cause: the cloud container runs Chromium only, so failures in WebKit or on the iPhone surfaced in CI or in bw's hands. The rest group into e2e timing, steps written for bw, workflow scripts and process.
- **Promoted to rules:** WebKit-green before a UI change is done, `pnpm check` last before a commit, measure a glitch before fixing it, read current vendor docs (`CLAUDE.md`); e2e and hydration rules (`docs/conventions.md`); workflow script rules and public logs (`docs/infra.md`); steps for bw (`CLAUDE.md` environment notes). "Active rules" went from 28 entries to one, plus a table of where the others live.
- **Removed or rewritten:** the Actions minutes rule (the USD 12 cap applied only while the repository was private); the ADR numbering rule (L-007, one-off, no ADR has been mis-numbered since); `docs/conventions.md` no longer says e2e goes offline with `context.setOffline` (contradicted L-033); `docs/STATUS.md` was a 50 KB changelog read at the start of every session and now holds only the current state, with a line budget in its header and in `/finish-task`.
- **Guards added:** none new in this retro; L-020 (lint), L-022, L-025, L-026, L-032 (tests) were already guarded. Candidate: a WebKit run in the cloud container would turn most of the WebKit lessons into local failures, but the container's Playwright ships Chromium only and must not be reinstalled.
- **Dependencies (`pnpm outdated -r`):** only patch and minor updates (Next 16.4.6, Motion 14.14, Playwright 1.65, Vitest 5.1, Prettier 3.10, rolldown 1.3, next-intl 4.15). TypeScript 7 waits for `typescript-eslint` support; `@types/node` stays on 24 to match the Node 24 runtime. Proposed: one bump PR at the start of M2.
- **Cost:** AWS month-to-date is checked by bw in the Billing console (the cloud container has no AWS credentials). Actions: November's included minutes ran out on 2026-11-15 (L-030); free since the repository went public.
- **What slowed us down most:** WebKit-only e2e failures (each one cost a CI round trip and often a second fix) and a STATUS file that grew with every PR. Next milestone: read WebKit results before handing over, keep STATUS short.

### Retro M4 (with M2 and M3 lessons) · 2026-12-03
M2 and M3 had no retro of their own (both still wait on bw's device checks), so this one covers L-034 to L-059.
- **Lessons:** 26 since the M1 retro, 4 during M4 (L-056 to L-059), none from M4-09 to M4-05. The largest groups: WebKit and CI timing (L-034, L-049, L-054, L-056), sync contracts between the two apps (L-042, L-048, L-051), AI cost and provider details (L-047, L-057), and steps and logs that reach the public or bw (L-039, L-050, L-052, L-053).
- **Promoted to rules:** the four remaining "Active rules" moved into `CLAUDE.md` and `docs/conventions.md` (table above); gitleaks before the first push is now a `/finish-task` step.
- **Removed or rewritten:** the Conventional Commits PR title rule was never applied (3 of the last 45 titles on `main`), so `docs/conventions.md` and `/finish-task` now describe the form in use. `CLAUDE.md` no longer calls the repository private, and `docs/infra.md` and `docs/architecture.md` no longer list `storage` and `scheduler` modules that do not exist.
- **Guards:** none new. Candidate: a lint rule against a `catch` that sets an error message without recording it in Diagnostics (L-055); worth it if a second case appears.
- **Plan check:** walked M5 against the code. Server jobs have no user time zone (`profiles` has none), no JWT for the `ai` group, and no scheduler module; the rest timer push must not wait for the outbox. M5's ROADMAP section now names who adds each. No task split or dropped.
- **Dependencies (`pnpm outdated -r`):** patch and minor only (`@anthropic-ai/sdk` 1.12 to 1.16, Serwist 9.6, next-intl 4.16, the AWS SDK clients, ESLint 10.16, typescript-eslint 8.74, Hono, Vitest, Playwright patches). TypeScript 7 still waits: typescript-eslint 8.74 accepts `<6.1`. `@types/node` stays on 24 to match the Node 24 runtime. One bump PR at the start of M5.
- **Cost:** AWS month-to-date is in bw's Billing console (the cloud container has no AWS credentials); the Anthropic balance is the USD 5 bw added on 2026-11-25, without auto-reload.
- **How the work went:** M4 shipped 11 PRs in four days, one thread per task, with no review comments and no CI rework after merge. Two costs: several PRs passed 400 changed lines (M4-13: 824), though tests and the generated Drizzle snapshot made up most of each; and with merges automatic, the only review is `/code-review`, so the iPhone checks of M4's smart rules (progression prefill, energy calibration, log again, plateau verdict) join the field checklist. Fail-then-pass WebKit tests and the food dock tap are still parked as "suspected, not measured" follow-ups; measure them before M5 adds more sheets.

### Retro M5 · 2026-12-06
- **Lessons:** five since the M4 retro (L-060 to L-064). Two are M5's: an automatic profile write that reset a rule's wait (L-060) and a wake lock tied to one page (L-064); both had the same root cause, state attached to the wrong owner (a row's `updatedAt`, a component's lifetime). The other three are food estimate errors bw found in daily use (L-061 to L-063), fixed in prompts with a code check and eval cases.
- **Promoted to rules:** L-064 moved into "React" in `docs/conventions.md`; L-060 and L-061 to L-063 were already written into `docs/conventions.md` and `docs/ai.md` by their PRs (table above). "Active rules" stays empty.
- **Removed or rewritten:** `docs/design-system.md` still said the energy target card waits from the profile's `updatedAt` and that a protein change restarts the wait; both stopped being true with L-060's fix and the text now names `kcalTargetSetAt`.
- **Guards:** none new; L-064 is covered by `screen-on.test.ts`. The PR size rule (`CLAUDE.md` step 3) was broken by six of the 25 M5 PRs, each a server part that added a table, a job, its Terraform and its tests at once (#253, #258, #263, #264, #271, #274: 430 to 740 lines of code besides 220 to 440 lines of tests and the generated migration). The split into core, job and card parts (M5-05, M5-06) kept the device and prompt parts small; the job parts did not shrink. `/finish-task` step 3 now counts code and test lines apart and asks for a split or a reason past 400 lines of code.
- **Plan check:** walked M6 against the code; the gaps (buffered API handler for streaming, where a conversation is kept, the coach's place in the app and its states, the tools' data loading) are now listed at the top of M6 in `docs/ROADMAP.md`. No task split or dropped.
- **Dependencies (`pnpm outdated -r`):** patch and minor (Next 16.5, `@anthropic-ai/sdk` 1.17, rolldown 1.4, the AWS SDK clients, next-intl, Prettier). Majors: Motion 15 (released 2026-12-04; read its upgrade notes before bumping, every spring and `Pressable` uses it), TypeScript 7 (still blocked: typescript-eslint 8.74 accepts `<6.1`), `@types/node` 26 (stays on 24 to match the Node 24 runtime). One bump PR at the start of M6; Motion 15 in its own PR after the notes are read.
- **Cost:** AWS month-to-date is in bw's Billing console (the cloud container has no AWS credentials). Anthropic: the USD 5 balance of 2026-11-25 now also pays for the plateau analysis (Haiku 5.5, at most 5 a day) and one weekly report per `ai` member; the first real eval run costs about USD 0.03.
- **How the work went:** M5 shipped 25 PRs in three days with automatic merges and no review comments. CI on `main` cancelled eleven runs superseded by the next merge, so only each burst's last commit deployed, which is intended. Open costs: the M5-07 eval and every M5 push wait on bw's iPhone and computer (STATUS "Blocked on bw"), so nothing in M5 has been seen working end to end; the WebKit fail-then-pass superset test recurred on `main` (#263) and is still unmeasured.

### Retro M6 · 2026-12-10
- **Lessons:** three since the M5 retro (L-065 to L-067). Two share one root cause: a test that depends on something outside itself, the real clock in an e2e seed (L-065) or another file's job in the shared test database (L-066); both failed CI on a PR that did not touch them. The third is the iPhone keyboard on the first page with its own text field in its dock (L-067), which the sheet rule (L-035) did not cover.
- **Promoted to rules:** none new; each lesson's PR had already written its rule into `docs/conventions.md` or `docs/design-system.md` (table above), so "Active rules" is empty again.
- **Removed or rewritten:** `docs/ROADMAP.md` M7-04 asked to "complete the set to 5–8" ADRs, but twelve exist; it now asks for an audit of their status against the code. M6's open points list is closed (every point was settled by its task).
- **Guards:** none new. The remaining e2e seeds that subtract a fixed offset from `Date.now()` subtract whole days and are safe; one (`food.spec.ts`, a photo taken a minute ago) runs inside the page, where `earlierToday()` cannot be imported, and can fail only in the first minute after midnight. Candidate: a lint rule against `Date.now() -` in `e2e/` if a third case appears.
- **Plan check:** walked M7 against the code. M7-01's demo account conflicts with the AI allow list (only the Cognito group `ai` may call a model, 2026-11-24) and would need public credentials and a nightly reset job; M7-02's landing page cannot be `/`, which is Today and where the installed app opens; M7-03's "AI eval results" wait on the first real runs of `eval:vision`, `eval:summary` and `eval:coach`; M7-05's sign-in runs only through Cognito's hosted pages, so e2e can cover sync but not the real sign-in; M7-06's Strix scan cannot reach dev from the cloud container. These are open points at the top of M7 in `docs/ROADMAP.md`, for bw to choose before each task. No task dropped.
- **Dependencies (`pnpm outdated -r`):** patch and minor (Next 16.5.1, `@anthropic-ai/sdk` 1.18, next-intl 4.17, the AWS SDK clients, typescript-eslint 8.75, eslint-config-prettier). Majors: Motion 15 (still to do in its own PR), Hono 5 (released 2026-12-08; every API route uses it, so its own PR after reading the migration guide), TypeScript 7 (still blocked: typescript-eslint 8.75 accepts `<6.1`), `@types/node` 26 (stays on 24 to match the Node 24 runtime). One bump PR before M7-01, then Motion 15 and Hono 5 in a PR each.
- **Cost:** AWS month-to-date is in bw's Billing console (the cloud container has no AWS credentials). Anthropic: the coach adds Haiku 5.5 calls for `ai` members only, at most 30 answers a day each; one `pnpm eval:coach` run is about USD 0.2.
- **How the work went:** M6 shipped 13 PRs in four days (2026-12-06 to 12-09), plus M1-15 and M4-15 that bw added on the way. Three passed 400 lines of code besides tests (#283, #286, #289: 464 to 504), each one tool set, endpoint or screen with its wiring; the split by layer (provider, endpoint, function; store, screen, starters) kept the rest under it. Costs: the coach keyboard needed a second PR after bw's phone (L-067); M6-05's stacked PRs needed a merge of `main` and a base change after each squash; every merge needed a decision card because the auto-mode check blocks squash merges. The largest open cost is unchanged from M5: nothing built in M5 or M6 has been seen working end to end. The coach on the phone and the three eval runs (STATUS "Blocked on bw") decide whether M6's "Done when" holds, and M7's README quotes their results.

### Retro M9 (with M7 so far and the M1 to M3 additions) · 2026-12-22
- **Lessons:** fourteen since the M6 retro (L-068 to L-081; two entries shared the number L-068, so the later one is now L-081). Three groups: things that move under a tap or while loading (L-070, L-073, L-076), tests that depend on when or where they run (L-068, L-077, L-079, L-081), and food photos (L-071, L-075). The first group explains most of the WebKit failures parked since M4 as "suspected, not measured": measuring 240 runs (#352) found the button moving between press and release, a fault a user could also meet.
- **Promoted to rules:** none new; each lesson's PR had written its rule or its test (table above).
- **Removed or rewritten:** `docs/architecture.md` still described a `src/services` folder that does not exist and a manual approval for prod that ADR-0009 replaced; `docs/STATUS.md` had grown to 115 lines with a "Now" section dated 2026-12-10 and is 95 again.
- **Review, cost:** the nudge job woke the database around the clock, about 60 of Neon's 100 free CU-hours a month (L-080, #361). Neon's usage joins the figures bw checks at a retro.
- **Review, correctness:** the learned maintenance energy and the energy target check average days that were only partly logged, so they come out too low, and M9-04 made the first the calculator's default. It needs a design, so it is a task (M9-05), first among the changes to the app.
- **Review, code and security:** no suppressed lint or type error and no `any` in the source; ownership, token and logging rules hold in the code M9 added; `pnpm audit --prod` reports one moderate advisory in Next.js's build tools (M7-14). The largest component, `active-workout.tsx` (666 lines), is worth splitting when a task next changes it, not before.
- **Plan check:** every open task waited on bw, so the retro adds six that do not ("Next batch" in `docs/ROADMAP.md`). M7-03 is split: the README's first version no longer waits for eval results. M8-01 still needs bw to download the data file. The follow-up to merge alarms with metric math was wrong (it is billed per metric) and M7-13 replaces it.
- **Dependencies (`pnpm outdated -r`):** patch and minor (Next 16.5.3, `@anthropic-ai/sdk` 1.23, Playwright 1.66, rolldown 1.5, typescript-eslint 8.76). Majors: Hono 5 and Motion 15, open since M5 and M6, now M7-14; TypeScript 7 still blocked by typescript-eslint; `@types/node` stays on 24.
- **How the work went:** M9 took 12 PRs in two days; one passed 600 lines of code besides tests (#339, the page) and two were just over 400. Four runs on `main` failed (#340, #342, #343, #351) and each skipped a deploy: two tests lost a tap now and then (L-076) and the library's screenshot was too tall for a 3x iPhone, which a PR never runs (L-077). Both causes are fixed. The largest open cost is still the same: what M5, M6 and M9 built has not been seen on bw's phone, and "Blocked on bw" holds twenty items. The two eval runs and the Strix scan, one sitting at the computer, would close four ROADMAP tasks (M5-07, M6-01, M6-05, M7-06).

### Retro M8 (with M9-05 to M9-11 and the second half of M7) · 2026-12-22
- **Lessons:** ten since the M9 retro (L-082 to L-091), one from this review (L-092; L-081 was the last one the M9 retro covered). Seven share one root cause: a rule tested only on a tidy log (L-082 to L-088). Five of those were found by `/code-review` before the PR, one while planning (L-086) and one by the M9 review (L-082), so none came from bw, but each time the rule was written for one more shape and the next task met another.
- **Promoted to rules:** the scattered test rules of L-083 to L-088 are one list in "Tests" in `docs/conventions.md`. Prose was not enough for this group, so M9-12 builds one shared awkward log and runs every rule over it.
- **Removed or rewritten:** `docs/ROADMAP.md`'s "Next batch" held the finished batch and now holds the next one.
- **Review, speed:** the app gets slower as the log grows (L-092). It is the finding bw would meet in daily use as the log grows (only eight weeks and two years were measured, not the point between where it becomes noticeable), so M7-16 is second in the batch, after the task that prepares bw's own check.
- **Review, correctness:** the protein card and page still average partly logged days, the fault M9-05 fixed for energy; their data is on the device, so they need not wait for the eval runs as the server's readers do (M9-13).
- **Review, code and dependencies:** no suppressed lint or type error, no `any`, no stray `console` call; `pnpm audit --prod` finds nothing. `active-workout.tsx` is still 664 lines and `workout-session.ts` has reached 949; split them when a task next changes them.
- **Plan check:** every task open before this retro waits on bw. The batch has seven that do not ("Next batch" in `docs/ROADMAP.md`). None calls a model or costs anything, except that the command of M7-15 is for bw to run.
- **Dependencies (`pnpm outdated -r`):** patch and minor only (`@anthropic-ai/sdk` 1.24, the AWS SDK clients, typescript-eslint 8.77), not worth a PR now. TypeScript 7 is still blocked: typescript-eslint 8.77 accepts `<6.1.0`. `@types/node` stays on 24.
- **Cost:** AWS month-to-date, Neon's compute hours and the Anthropic balance are in bw's consoles (the cloud container has no credentials). M8 and M9-07 to M9-11 added no model call, schedule or AWS resource.
- **How the work went:** ten PRs (#376 to #385) in one evening, one thread a task. Three passed 400 lines of code besides tests and generated files (#377 561, #378 536, #379 482). CI lost most time to slow package downloads (L-091), now limited. The largest open cost has not changed: "Blocked on bw" and the field checklist hold about fifty checks in the order they were built, which nobody can work through in one go. bw has said they will check everything at once, so M7-15 comes first.

### Review after M1-18 (the batch M7-15 to M1-18, with M4-18's follow-up) · 2026-12-23
- **Lessons:** nine since the M8 retro (L-093 to L-101). bw found one of them, and it was the most basic: a finished feature that could not be reached (L-099). Every check until then asked whether a screen works, and none asked whether a person gets there.
- **Findability:** every link was followed from Today on an empty device, after one workout and with the sample. PR #396 fixes what was wrong with a link or a name, and `e2e/reachable.spec.ts` keeps every page reachable. Three finds need a small design of their own and lead the features of the batch: the strength standing (M8-04), past weekly reports (M5-08) and starting a lighter week (M9-15).
- **Reliability:** `main` failed on two of its last six runs, both on the same Food test (L-100), and each failure held back a deploy. Seven more pages have such buttons, so M7-17 comes first.
- **Plan check:** seven follow-ups in STATUS had become certain enough to do; they are tasks now and are gone from the list. The follow-ups on the weekly report, the coach's tools and the AI prompts still wait for the first real eval runs, and the ones on plates and swap suggestions for bw's use.
- **Code and dependencies:** no suppressed lint or type error, no stray `console` call; `pnpm audit --prod` finds nothing. `pnpm outdated -r` lists patch and minor releases only, besides TypeScript 7 (typescript-eslint 8.77 accepts `<6.1.0`) and `@types/node`, which stays on 24. `workout-session.ts` has 955 lines; M1-19 changes its prefill and is the time to split it.
- **Rules removed:** none. "Tests" in `docs/conventions.md` has grown to about 40 lines; merge its e2e rules at the next retro.
- **Cost:** the batch added no model call, schedule or AWS resource. The month's figures are in bw's consoles.
