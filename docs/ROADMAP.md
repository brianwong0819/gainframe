# Gainframe roadmap

The single task list. Product scope lives in the [plan document](https://claude.ai/artifact/RgNpVnYBw26jVjvPhPCMaD); this file covers what to build, in which order, and how to verify each step.

Rules:
- One task = one branch = one PR. The task ID goes in the branch name and PR title, e.g. `m1/05-set-logger`, `feat(workout): set logger [M1-05]`.
- Work in order. To skip ahead or insert a task, add a line here first and say why.
- Every task has a **Verify** step that the owner can check by hand — not just "tests pass".
- When a task is done, tick it and update [STATUS.md](STATUS.md).
- 👤 marks tasks the owner must do personally (accounts, billing, on-device testing); Claude provides the steps.

Estimates assume 10–15 hours a week. Daily gym use from week 5, MVP in week 16, portfolio complete in week 18.

---

## Next batch (2026-12-27, after M7-40)

The batch planned after M7-36 (M4-23 to M7-37; PRs #472 to #478) is done, with M7-38 to M7-40 after it. Four tasks, picked from what bw saw on the phone, from follow-ups that the first eval runs unblocked, and from a walk as a new user; nothing was added to fill the list. They run in this order, one task a thread; bw may reorder or drop any. None waits on bw, makes a paid model call or adds a cost.

1. **M7-41 No empty screen on the way back to a tab** (Opus 5.6): the flash bw reported on tab switches is still there when going back from a page below a tab, and lasts longer.
2. **M5-09 The report judges the week as the app does** (Opus 5.6, two PRs): two half-logged days turn a week on target into "436 kcal short" in the Monday report, while the app's own card says +50.
3. **M7-42 A new user's first day** (Opus 5.6): the address is now easy to share, but Today offers a newcomer only an empty workout, and the add-food page is blank until they search.
4. **M7-43 Production and eval results in the README** (Sonnet 5.6): the figures and pictures exist since 2026-12-27; a reviewer cannot see them.

Left out: an eval of the plateau prompt. The faults the weekly report had (cut-off replies, tight limits, units said twice) were fixed for both in PRs #480 and #486, and a new prompt version needs a paid run to prove it.

## M0 Foundation (weeks 1–2)

Built: 14 tasks, M0-01 to M0-14. Entries: [archive/roadmap.md](archive/roadmap.md).

## M1 Workout logging + rest timer (weeks 3–5, local data only)

Finished tasks (33): [archive/roadmap.md](archive/roadmap.md).

Done when: a full week of training is logged only in Gainframe, at ≤ 5 seconds per set.

- [ ] **M1-13 👤 Field week**: the owner logs every session in Gainframe for a week; problems become issues (with the copied Diagnostics entry), severe ones fixed that week.
  Verify: the week's sessions are in history; the issue list is the bug list.
- [x] **M1-35 Put sets under the right exercise** (review, 2026-12-25): a custom exercise can be created and edited but never deleted (no call removes a row of `exercises` outside the dev page), so a mistake stays in the library and the picker. Before M1-33 one common name in six found nothing, which led people to create a second copy of a built-in exercise; its sets then have a history, records and a plateau verdict of their own. In the same way a set of a past workout logged under the wrong exercise can only be deleted and typed again. Two parts, a PR each.
  (a) On a past workout an exercise can be changed for another one: its sets keep their values and their times. (b) The page of a custom exercise offers "合并到另一个动作 / Merge into another exercise", which moves all its sets and plan items, and "删除 / Delete": without sets it goes after a second tap; with sets, the button says that the past workouts keep their name, and it leaves the library and the picker.
  Take care: a set's `exerciseId` never changes by contract (`workoutSetSchema`), so either write new rows and delete the old ones, as a swap does, or amend the contract with its reason; only exercises of the same log type are offered; bodyweight exercises store the added load, so a change between a bodyweight and a loaded exercise is refused or says what the weights will mean; the plan items, unit, bar weight and dismissals of the old exercise; a workout that holds both exercises; a workout in progress; the server refuses a set whose exercise it does not know (`unknown_exercise`), so check the order of the push; all of it is one transaction, and a merge says how many workouts it moves before the second tap, since it cannot be undone.
  Verify: unit tests for each point, on the awkward log; the best set, "last time", records and the plateau verdict after a merge equal those of a log written under one exercise from the start; an integration test pushes a merge and pulls it on a second device; e2e for each part; screenshots at 390×844, light and dark, and in English at 360 px.
  Built 2026-12-25 in PRs `m1/35-change-exercise` and `m1/35-merge-exercise` ("Sets under the wrong exercise" and the paragraph after it in [design/workout.md](design/workout.md)). The rows change exercise and keep their IDs; the contract in `workoutSetSchema` says why. Deleting also takes the exercise out of the plans.

## M2 Accounts and sync (weeks 6–7)

Finished tasks (14): [archive/roadmap.md](archive/roadmap.md).

## M3 Food logging + AI vision (weeks 8–10)

Finished tasks (11): [archive/roadmap.md](archive/roadmap.md).

Done when: a meal is logged in under 30 seconds and the eval script reports mean protein error.

- [ ] **M3-03 Offline photos** (built 2026-11-24 in PR `m3/03-offline-photos`; ticked after the 👤 check, which waits on Bedrock model access. bw, 2026-11-24: no S3 upload; since M3-05 the estimate takes the photo in its request, so a stored copy had no reader, and no meal photo is kept on the server): client-side resize (done in M3-06). A photo taken offline is kept on the device (the device-only Dexie table `pendingPhotos`, never synced) and listed on the Food tab as waiting, counted as zero; after the next successful backup its estimate runs in the background, and the row then asks for confirmation, which logs the meal at the time the photo was taken. A photo the model cannot count stops with its reason and can be deleted. No CSP change: the previews are `data:` URLs.
  Verify: unit tests cover the queue (order, stop reasons, retry after a transient failure, the meal replacing the photo); an e2e test confirms a kept photo from the Food tab; 👤 a photo taken in airplane mode is estimated after the network returns (waits on Bedrock model access).
- [ ] **M3-05 Vision estimate endpoint** (endpoint built 2026-11-23 in PR `m3/05-vision-estimate` against the fake provider; ticked when the three real photos pass on dev, which waits on Bedrock model access, as M3-04 does): `POST /api/food/estimate` takes the re-encoded photo in the body; `prompts/vision/v1.ts`; the prompt carries the bundled food table's ids and names; returns items with a table entry id (or a name when none fits), grams, confidence and alternative entries; protein and kcal are computed in code from the table, and only items without an entry carry model-estimated values, tagged as such ("Food estimates" in [ai.md](ai.md)); relevant past corrections for this user sent as reference.
  Verify: three test photos return JSON that passes schema validation; a fixture test computes nutrients from table entries and grams.
- [ ] **M3-06 Confirm screen** (built 2026-11-23 in three PRs; ticked after the 👤 check, which waits on Bedrock model access): the estimating and confirm screens and their four states from "Food logging" in [design/food.md](design/food.md): scan line, tap-to-correct names (alternatives first), gram steppers, the oil and sauce row, meal type, "remember this correction", a small / regular / large choice for low-confidence items, the effect on today's protein before saving; saves both the AI's raw output and the final values.
  Verify: 👤 a real meal is logged in under 30 seconds; the Today screen updates.
- [ ] **M3-08 Eval script** (built 2026-11-24 in PR `m3/08-eval-vision` and tested with the fake provider; ticked after the first real run, which waits on Bedrock model access and the labelled set of M3-09): `pnpm eval:vision` reads the labelled set and reports, per prompt version and model, mean absolute error and signed bias for protein and kcal, the share within ±20 %, the spread over three runs and the cost per call, on a fixed test split, beside a no-AI baseline (table lookup at the default serving), as Markdown. Photos stay on the owner's computer, never in the repo.
  Verify: one run compares Haiku 5.5 and Sonnet 5.5 and produces the v1 figures for the README draft; the model in config is the cheapest one that holds accuracy.
- [ ] **M3-09 👤 Eval dataset**: the owner photographs packaged or weighed meals and records true protein and kcal; target 30–50.
  Verify: ≥ 30 labelled entries.
- [ ] **M3-10 Text estimate** (bw, 2026-11-23: the AI may ask a few questions the user can answer or skip; every AI-estimated item carries an AI mark): "describe it in a sentence" on the manual screen (moved forward from the post-MVP list, 2026-11-16: it reuses the M3-05 endpoint, schema and confirm screen, costs less per call than a photo, and, like the photo estimate, takes nutrients from the bundled food table). `POST /api/food/estimate-text` and `prompts/text-meal/v1.ts`; one call returns the best estimate, an assumptions line and at most two questions with tap-to-answer options (portion, cooking method); skipping uses that estimate, answering sends the sentence again once with the answers; the same daily cap as photos; `pnpm eval:vision` gains a text set of the same meals described in words.
  Verify: three sentences in Chinese and three in English return items that pass schema validation; the eval reports protein and kcal error for the text set.
- [x] **M3-19 Move a meal to its day** (review, 2026-12-25): a meal's sheet changes its type, grams and figures but not its day. Supper at 00:30 counts for the new day, and a meal logged while Food still showed another day counts for that one; the only way out is to delete it and log it again, which for a photo or a sentence means a second paid estimate. The sheet gains one row with the meal's day that moves it to the day before or to any earlier day, never to a day to come.
  Take care: `eatenAt` and `localDate` change together, in the user's time zone; the hour of a moved meal follows the rule for meals logged later (`domainConfig.pastMealHours`), except for supper after midnight, which belongs at the end of the day before: decide first what hour that meal shows and where it stands in the day's list, which goes by `eatenAt`; the meal leaves the day being viewed, so say where it went, with Undo; both days' totals, full days and the yesterday's-meal offer follow.
  Verify: unit tests around midnight and in a time zone with daylight saving; e2e: a meal of today is moved to yesterday and back, and both days' figures change; its items and AI estimate are untouched; screenshots at 390×844, light and dark.
  Built 2026-12-25 in PR `m3/19-move-meal` (item 6 of "Food tab" in [design/food.md](design/food.md)). A supper after midnight moved to the day before keeps its real time (00:30): only its day changes, so it stands at the end of that day without an invented hour.

## M4 Goals, body weight and trends (weeks 11–12)

Finished tasks (22): [archive/roadmap.md](archive/roadmap.md).

- [x] **M4-23 Correct an earlier weigh-in** (review, 2026-12-25): a weigh-in can be corrected on its own day only (`saveWeighIn`), never deleted, and one written down elsewhere cannot be added for an earlier day; tape measurements can be deleted (M4-18). Reproduced on the sample by typing 54 instead of 64 kg three days ago: the average falls from 64.1 to 62.5 kg, "on target" becomes "too slow, −1.38 kg a week", the energy card advises raising the target from 2,500 to 2,650 kcal for three weeks, and "is the gain muscle" loses its verdict. Protein per kg follows the latest weigh-in too. Nothing on any page lets the user put it right.
  Two parts in one PR. The weight page lists the weigh-ins, newest first, folded behind one row so that the page stays short; a tap opens the weigh-in sheet for that day, to change or delete it, and the sheet can pick an earlier day without one. And the sheet asks once when a new weight is far from the recent average ("比近 7 天平均少 10 kg，是 54.0 吗？"), before it is saved; the limit is in `domainConfig` and grows with the days since the last weigh-in.
  Take care: a day keeps one weight, and two devices may each have written a row for it (delete them all, as `deleteMeasurement` does); a row with body fat keeps its scan figures when only the weight changes; `measuredAt` of an added day must sort within that day; the first weigh-in comes from the target calculator; a deleted last weigh-in leaves Today, protein per kg and the calculator with the one before, or none.
  Verify: unit tests for each point; e2e on the sample: a wrong weight of three days ago is corrected, and the average, the verdict and the energy advice return to what they were; the question appears for 54 and not for 63.2; `e2e/page-layout.spec.ts` covers the sheet; screenshots at 390×844, light and dark, and in English at 360 px.
  Built 2026-12-25 in PR `m4/23-correct-weigh-in` ("An earlier weigh-in" and the paragraph after it in [design/progress.md](design/progress.md)). The limit is 4% of the 7-day average on the nearest other day, plus 1% for each week between.
- [x] **M4-24 The exercise page for holds and cardio** (found in M6-06, 2026-12-25): with six workouts of a plank and of the treadmill in the log, `/progress/exercise` says "还没练过这个动作" for both, although the exercise's detail links there because it was done; neither is in the list of all exercises done on Progress. The page reads `strengthHistory`, which counts sets with reps. Draw it from `timedHistory`, the rule that the coach already uses (M6-06): a hold by its longest time, with the added load named; cardio by its time in each workout, with a choice of distance when at least two workouts have one, in the unit the app shows. The bests and the recent workouts follow the same measure. No estimated 1RM, plateau or standing for either, and no verdict that more is better for cardio: the line gives the change only.
  Take care: "看力量变化 / strength" is the wrong word for a run; the strength card's order and Today's stalled lift must not change; `timedHistory` gives no set and no record mark, which the chart's reading uses.
  Verify: unit tests for the list of exercises done with each log type and a custom exercise of each; e2e: a plank and a treadmill walk logged twice show their chart, bests and recent workouts, and once only the "one more time" line; the strength card on the sample is unchanged; screenshots at 390×844, light and dark.
  Built 2026-12-25 in PR `m4/24-timed-progress` ("Holds and cardio" in [design/progress.md](design/progress.md)).

## M5 Insights: nudges, plateau detection and weekly report (weeks 13–14)

Finished tasks (7): [archive/roadmap.md](archive/roadmap.md).

Done when: seeded plateau data triggers an analysis, and a Monday report arrives based on real data.

Checked against the code at the M4 retro (2026-12-03). Three gaps apply to every server job below:
- **Time zone.** Every day is a client-computed `local_date`. Since M5-01 the profile holds a synced `timeZone` (IANA name), written by the device on launch and on return to the foreground when it differs (`recordTimeZone`), so a job can work out a user's evening or Monday. A user without a profile has none.
- **AI allow-list.** Scheduled jobs run without a JWT, so `cognito:groups` is not available (`apps/api/src/auth.ts`). A job that calls a model reads the members of the Cognito group `ai` (`ListUsersInGroup`) and calls it for them only; everyone else gets the rule-based result without AI text (M3-13, bw's rule of 2026-11-24).
- **Scheduler.** `infra/modules/scheduler` does not exist yet; the first job at a time of day (M5-03's nudge push) adds it, with the scheduler role that invokes the jobs function, and M5-06 adds the weekly schedule to it. The rest alarm (M5-02) does not use it: one-time schedules fire within a minute of their time ([ADR-0011](adr/0011-rest-alarm-job.md)).

- [x] **M5-07 Report eval** (built 2026-12-05 in PR `m5/07-report-eval`; three real runs on 2026-12-27 passed 0 of 27, L-139, then 4 of 27, L-142, then 26 of 27 with weekly prompt v2): fixed snapshots; every reference in generated text resolves to a snapshot field and no number appears outside one.
  Verify: `pnpm eval:summary` passes. Accepted at 26 of 27: every reply was valid on the first try, and the one failure is an English text that calls the back volume low without giving its number of sets.
- [x] **M5-09 The report judges the week as the app does** (review, 2026-12-27): the device judges eating over full days only (M9-05, M9-13) and keeps a lighter week out of its volume rules (M9-10). The server does neither, so the report and the app contradict each other about the same week.
  (a) Half-logged days. `weeklySnapshot` and `plateauSnapshot` pass every logged day to `foodCheck`. Measured with the shared functions: five full days of 2,850 kcal and 125 g and two days with only one meal, against targets of 2,800 kcal and 120 g, read as 436 kcal under target and 105 g; `intakeCheck`, which the protein card uses, gives +50 kcal and 125 g. Make `readFoodDays` return the main meals of each day, and take the averages and protein days from the device's rule.
  (b) Lighter week. A week with half the sets on the app's own advice is reported as fewer sets than before and low muscle groups, and the focus may be to add sets. Do not call the model for such a week: store the figures and show a fixed line from the catalogs that the lighter week went as planned.
  Take care: the names of the facts and the prompts stay as they are, since a prompt change needs a paid eval run; the prompt calls the log thin from `logged_days`, so decide what it counts when few days are full; stored reports are not rewritten; a week only partly inside a lighter week needs a rule. The coach's nutrition tool keeps its averages until the next change that runs `pnpm eval:coach`, because its description, which the model reads, would change too.
  Verify: unit tests give the report, the plateau analysis and the protein card the same figures for a log with half-logged days; an integration test finds no model call and the fixed line for a lighter week; the snapshots of `pnpm eval:summary` are unchanged.
  Built (2026-12-27, PRs `m5/09-full-days-report` and `m5/09-lighter-week-report`): both snapshots read `intakeCheck`, with the 28 days up to the week's Sunday showing which days are full; `logged_days` counts the days that can be judged, or every logged day when none can. A week counts as lighter when at least half of its finished workouts fell in a lighter week (`lighterReportWeek`); the server then calls no model, and the device works out the same rule and shows the line to every user, so no stored shape changed.

## M6 AI coach (weeks 15–16, MVP complete)

Finished tasks (2): [archive/roadmap.md](archive/roadmap.md).

Done when: "Why has my bench stalled?" is answered with the user's own data, and off-topic questions are declined.

Checked against the code at the M5 retro (2026-12-06); every open point was settled by its task: streaming from a function of its own ([ADR-0012](adr/0012-coach-streaming-function.md)), the conversation kept on the device only, the tools reading through `apps/api/src/jobs/user-data.ts`, the coach page designed in "Coach" in [design-system.md](design-system.md), and `pnpm eval:coach` with a fixed user's data. The plateau prompt's eval stays a STATUS follow-up.

- [x] **M6-01 Topic scope** (changed 2026-11-22: part of the coach prompt, not a separate classifier call): the coach's system prompt limits it to training, nutrition and recovery, and an off-topic question returns a structured decline; ≥ 50 in- and out-of-scope test questions in `pnpm eval:coach`.
  Verify: `pnpm eval:coach` reports ≥ 95% off-topic accuracy and its false-refusal rate.
  Built (2026-12-06, PR `m6/01-topic-scope`, tested with the fake provider; ticked after the first real run on bw's computer, as M5-07): `coachReplySchema` (`answer` with text, or `decline` with none, shown with a catalog line by M6-04), prompt `apps/api/prompts/coach/v1.ts` (health questions answered with a referral, never declined), the `coach` feature in `aiConfig` (Claude Haiku 5.5, 30 a day, until the eval chooses), and `pnpm eval:coach` with 58 questions; it also fails a false-refusal rate above 5 %.
  Passed 2026-12-27, the first real run (`pnpm eval:both` on bw's computer; Claude Haiku 5.5, coach prompt v2, 3 runs each): 100 % of off-topic runs declined, 0 % false refusals.
- [ ] **M6-03 Coach endpoint**: tool-use loop (max N iterations), prompt caching on the system prompt and tools, streaming (Lambda response streaming through CloudFront, checked against current AWS docs first), last few turns only, daily cap, refers injury and medication questions to professionals.
  The `AiProvider` interface has no tools yet: the plan adds tool definitions and `tool_use` / `tool_result` blocks to `AiRequest` and `AiResponse` (and to the fake), maps `coachToolDefinitions()` to the provider, and returns a `runCoachTool` error as an `is_error` tool result.
  Verify: "Why has my bench stalled?" cites real numbers.
  Built (2026-12-07, PRs `m6/03-provider-tools`, `m6/03-coach-answer`, `m6/03-coach-function`): tools, tool results and streaming in `AiProvider`; `POST /api/coach` (`apps/api/src/coach/answer.ts`, coach prompt v2) with up to four tool rounds, one cap count per answer and `coachEventSchema` events; the streaming coach function and its CloudFront route (ADR-0012). Tested with the fake provider and real Postgres; ticked when the first real question on the phone (M6-04) cites the user's numbers.
- [ ] **M6-04 Coach UI**: follows the design system (no chat bubbles; answers render like data cards with an AI source tag); "not medical advice" notice. Calls `POST /api/coach` with `fetch` and reads the event stream from the response body (`EventSource` cannot send a POST or the token header), with `x-amz-content-sha256`; shows `tool` events as what the coach is reading, replaces the text with `done`'s reply, and keeps the conversation in a local Dexie table that is not synced.
  Built (2026-12-07, PRs `m6/04-coach-store`, `m6/04-coach-screen`, `m6/04-coach-starters`; "Coach" in `docs/design/coach.md`): the device-only `coachTurns` table, the event stream reader, `/coach` below Today, starter questions worked out from the user's data (the most trained stalled lift, today's protein still to eat) and "问教练" on the plateau card, which fills in the question about that lift.
  Verify: 👤 three questions on the phone feel smooth.
- [x] **M6-05 Coach eval**: fixed user data and questions; checks tool choice and refusals.
  Verify: `pnpm eval:coach` passes.
  Built (2026-12-09, PRs `m6/05-coach-eval-user` and `m6/05-coach-eval`, tested with the fake provider and real Postgres; ticked with M6-01 after the first real run on bw's computer): a fixed user seeded into the local Postgres (`apps/api/evals/coach/user.ts`, figures pinned by `user.int.test.ts`), 14 data questions with their tools and figures (`cases.ts`, `checks.ts`), and every question asked through `createCoach`'s tool loop.
  Passed 2026-12-27, the first real run (`pnpm eval:both` on bw's computer; Claude Haiku 5.5, coach prompt v2, 3 runs each): pass; a valid reply on every answer, 98 % of data runs passing their checks, USD 0.00028 an answer. The one kind of miss was a Chinese bench answer without the figure "3 weeks".

## M7 Polish and showcase (weeks 17–18)

Finished tasks (32): [archive/roadmap.md](archive/roadmap.md).

Done when: a stranger understands the project and tries it within 5 minutes.

Checked against the code at the M6 retro (2026-12-10). Open points for bw to settle before the task they name:
- **Eval results (M7-03).** The README quotes AI eval results; `eval:vision` (M3-08) has not passed a real run yet (STATUS "Blocked on bw"), and so its figures stay out of the README until then. The coach and report evals passed on 2026-12-27 and go in with M7-43.
- **Sign-in in e2e (M7-05).** Sign-in goes through Cognito's hosted pages, which CI cannot reach; e2e sets tokens with `signInAs` (`e2e/seed.ts`). M7-05 covers sync with the API running against CI's Postgres (two browser contexts, one user), and the real sign-in stays an iPhone check.
- **Security scan (M7-06).** The cloud container cannot reach dev (the egress proxy blocks it), and a GitHub Actions run would publish the findings in the public log, so Strix runs on bw's computer (WSL2, a model key at about USD 0.5 to 2 a quick scan; `docs/security.md`).

- [ ] **M7-03 Bilingual README**: pitch, demo link, GIFs, architecture diagram, real usage data, AI eval results, cost.
  Split at the M9 retro (2026-12-22). First version, needs nothing from bw: `README.md` (English) and `README.zh.md`: the pitch, the live demo link to `/about`, the GIFs in `docs/media`, an architecture diagram, the engineering decisions worth reading (offline sync, evals, the rules-before-AI split, Terraform and OIDC deploys, cost near zero) each linked to its ADR or file, and local development. Second version, after the eval runs and real use: eval results and usage figures. The first version says nothing about results that do not exist yet. First version done 2026-12-22; the box is ticked with the second.
  Verify: every link resolves; both languages read the same; the page renders on GitHub in light and dark; someone new finds the demo within ten seconds.
- [ ] **M7-06 Security and performance**: Strix scan of dev before release; Lighthouse performance and accessibility reports; findings resolved. Lighthouse 12 removed the PWA category (13.8 refuses `--only-categories=pwa`); installability and offline use are covered by the manifest build and `e2e/offline.spec.ts`.
  Done so far (2026-12-10): PR #305 (review, audit step); PR `m7/06-today-layout-shift`: Today's and Progress's cards wait for their reads in `SettleGate` (CLS 0.48 and 0.16 to 0, `e2e/layout-shift.spec.ts`), Today's endless settings re-read from an inline `useLiveQuery` function (L-069, lint-guarded), a page description (SEO 90 to 100). Lighthouse 13.8, local build served compressed, mobile preset: performance 56 to 85, accessibility 96 (only `--ink-3` contrast left), best practices 100, SEO 100. PR `m7/06-text-contrast` (bw chose AA): `--ink-3` `#656B72` light, `#7E848C` dark, guarded by `src/styles/contrast.test.ts`; accessibility 100 on Today, Workout, Food, Progress, Settings and `/about`.
  Started 2026-12-10, expected as two PRs and bw's scan: the code review, dependency audit and CI audit step (`docs/security.md`); then the Lighthouse findings measured on the local build at 390 px (Today shifts its cards by 0.48 CLS as each one loads, `--ink-3` text is under 4.5:1, no page has a description), each with a test that keeps it fixed.
  Verify: `docs/security.md` lists every finding with its fix or accepted risk; Lighthouse reports no layout shift above 0.1, no contrast failure and no missing description on Today, Workout, Food, Progress, Settings and `/about`.
- [ ] **M7-07 Demo media** (rerun `scripts/about-shots.ts` first: `--ink-3` changed in M7-06): GIFs of the app (for the README and `/about`, beside the screenshots `scripts/about-shots.ts` takes) and screenshots of the Terraform plan comment, deploys and alarms.
  Done so far (2026-12-20): PR `m7/07-about-shots` retook the `/about` screenshots with the AA `--ink-3` and the "Since day one" card, at a fixed 12:30 in Kuala Lumpur so the logged foods show a lunchtime whenever the script runs. PR `m7/07-demo-clips` (bw chose MP4 on the page and GIF in the README, encoded with `ffmpeg-static`, 2026-12-20; bw asked that the page impress and show what the app does best, and a design review set its structure): `scripts/demo-clips.ts` records four clips of the sample with Chromium's screencast (the hero's set and rest timer; the protein card, the body map and the fun fact card, each cut to its card) into `public/about/` (MP4 and poster per language and scheme) and `docs/media/` (light GIF per language); `scripts/about-shots.ts` now cuts stills to their cards (the exercise card, the bench press chart and the rule's advice, the coach's question and answer, an exercise card with its weight-increase line); the sample gains one answered coach question about last week (device-only, like any coach turn). `/about` is a hero with the workout clip, the sample's three figures rolling in (checked against "Since day one" in `e2e/about.spec.ts`), six numbered stories (training and food, workout logging, muscle volume, plateau, AI coach, since day one) and the sample button again at the end. Left: screenshots of the Terraform plan comment, a deploy and an alarm.
- [ ] **M7-08 Blog post**: e.g. "How accurate is AI at estimating protein?"
Verify (all of M7): someone new to the project understands it and tries it successfully within 5 minutes.
- [x] **M7-41 No empty screen on the way back to a tab** (review, 2026-12-27; left by M7-38, same fault as L-141): `TabScreens` holds only a tab's screen, so going back from a page below a tab shows the tab's title alone until its reads return. Measured on the sample in Chromium at 390×844, slowed four times: 193 ms from Progress and 263 ms from Settings to Today, 132 ms from adding food to Food, 53 ms from the library to Workout. Keep the page being left in front until the tab has read its data, without a page transition (bw, 2026-11-09).
  Take care: the iPhone's own swipe back already shows the old page, so nothing may be held over it; the scroll position of the tab and of History (M1-20) stays; a second tap while waiting must not reach the held page.
  The same PR measures and fixes the flaky test of issue #485 (`reachable.spec.ts` read Today before its links were shown).
  Verify: `e2e/steps-in-place.spec.ts` goes back to each tab by the back link and finds a title with its content in every frame, and fails on the build before; the Device layout job is green on the WebKit devices.
  Built 2026-12-27 in PR `m7/41-back-to-tab`: the page being left is put back in front, inert, until the tab is ready (`PageBelow`). #485: `dataLoaded` also waits for the settle gates (L-143).
- [x] **M7-42 A new user's first day** (review, 2026-12-27; the short address and the home screen guide, M7-40, now bring people who start from nothing): two screens give them no next step.
  (a) Today offers "空白训练 / Empty workout" to someone without a plan, who then has to know which exercises to pick. The ready-made plans, with one meant for beginners, are named only on the Workout tab. Offer choosing a plan first there, with the empty workout still one tap away.
  (b) The add-food page is blank until the user searches. Before anything was logged, list a few everyday foods from the food table that suit the chosen meal, each one tap to pick. Their own foods take the place of the list as soon as they exist.
  Take care: Today was simplified on purpose (M7-18), so this replaces a row and adds no card; the list is fixed in config, uses entries the table already has, and does not call them the user's usual foods.
  Verify: an e2e test on an empty device goes from Today to the first set of a beginner plan, and logs a first food without typing, with the number of taps before and after in the PR; screenshots at 390×844, light and dark, zh and en.
  Built 2026-12-27 in PR `m7/42-first-day`. From Today to the first set of the beginner plan: 5 taps instead of 7. "Use this plan" now opens the Workout tab, which offers the plan's first day, instead of the plan editor. A first food from the Food tab: 3 taps without typing, instead of 4 and a typed search. Someone who has finished a workout without a plan keeps the empty workout first on Today.
- [x] **M7-43 Production and eval results in the README** (review, 2026-12-27): the second version of the README (M7-03) waited for results, and part of them now exist. Add to `README.md` and `README.zh.md`: the coach and weekly report evals of 2026-12-27 (100 % of off-topic questions declined, no false refusal, 98 % of data answers correct, USD 0.00028 an answer; the report 26 of 27 after two failed runs, and what those runs found, L-139 and L-142), and what runs in production, with bw's AWS pictures (the API's week: 404 calls, no errors; the alarms), a deploy run and a Terraform plan comment. Photo accuracy and usage figures stay out until M3-09 and real use give them.
  Take care: the pictures are in the project files (`aws-shots/`), not in the repository. The one of the Lambda functions shows the account at the top right: crop it, or leave it out. Look at every picture at full size for account IDs, ARNs and email addresses before the first commit, because the repository is public. State the made-up data and the number of runs beside the eval figures.
  Verify: every link and picture resolves, both languages say the same, and the page reads well on GitHub in light and dark. Ticks M7-07 if all of its pictures are in; M7-03 stays open for the usage figures and photo accuracy.
  Built 2026-12-27 in PR `m7/43-readme-results`: "Measured results" in both READMEs. The deploy run and the plan comment are links rather than pictures, so M7-07 stays open. The pictures of the CloudFront distributions and the Lambda functions are left out.
- [x] **M7-44 The flaky tests around tabs and sheets** (issue #494, 2026-12-27; L-144): find out whether the test or the app is at fault, and fix that.
  Built 2026-12-27 in PR `m7/44-steady-sheets`. Two faults of the app: three sheets (targets, a forgotten workout, a lighter week) grew after they had opened, by up to 184 px on the targets sheet, and a tab whose reads take over a second could show its title alone. One of the tests: `eachFrame` stopped before a slow machine had opened the tab. The one failure of `past-additions.spec.ts:39` left no error text and did not come back.
  Verify: the two new tests in `e2e/steps-in-place.spec.ts` fail on the build before and pass on this one.
- [x] **M7-38 No flash on a tab switch** (bw's walk of checks.md, 2026-12-27; L-141): on each switch the new tab shows its title alone for 17 to 83 ms before its cards. Keep the direct switch, without a page transition (bw, 2026-11-09).
  Verify: `e2e/steps-in-place.spec.ts` finds a title with its cards in every frame of a switch, on the first visit and later ones, and fails on the build before; bw sees no flash on the iPhone.
  Built 2026-12-27 in PR `m7/38-tab-switch-no-blank`. The screen being left stays in front until the new one has read its data ("Navigation" in [design-system.md](design-system.md)).
- [x] **M7-37 Small faults from the walk** (seen in M7-35, 2026-12-25; that task left them):
  - Starting an empty workout shows the "continue" card for a moment before the workout opens.
  - The page of a past workout shows the title "History" until it has read its name.
  - The muscle volume chart compares a week from before the first workout with the average, as if training had been missed.
  - Switching a set between kg and lb makes the set panel 22 px taller, so everything under it moves.

  Verify: `e2e/steps-in-place.spec.ts` covers the first, second and fourth and fails on the build before; a unit test covers the third.
  Built 2026-12-25 in PR `m7/37-walk-faults`. The Today and Workout tabs keep their start card until the workout page has opened (a plan day too, not only an empty workout); the title of a past workout stays blank until it is read; a week before the first workout says that there is no record yet; and the weight in kg under a weight in pounds moved inside the stepper.
- [x] **M7-40 How to add the app to the home screen** (bw, 2026-12-27): a first-time visitor learns how to put the app on an iPhone or Android home screen, that it is made for phones, and why it is not in a store, without making any page long or ugly.
  Verify: `e2e/install.spec.ts` gets the right steps for each browser from its user agent, installs with one tap from Android's own offer, and finds no way in from the installed app; a picture of each at 390×844, light and dark.
  Built 2026-12-27 in PR `m7/40-add-to-home-screen`. One sheet, opened from the welcome card, `/about` and Settings ("Adding the app to the home screen" in [design/device.md](design/device.md)).
- [x] **M7-39 Faults from bw's check walk** (2026-12-27): switching airplane mode on and off left "Load failed" in Diagnostics, and two lines of `docs/checks.md` were out of date.
  Verify: unit tests show that a request lost while the device reports being online counts as offline and records nothing.
  Built 2026-12-27: the API client, the token refresh and the coach's stream raise `ConnectionError` for a `fetch` or body read that the network lost; backup, the coach and the estimates show it as offline, and `reportError` leaves it out. The same PR removes the passed Neon check, renames GitHub's security settings page in `docs/checks.md` and ticks M6-01 and M6-05.

## M9 What the app knows about you (after the MVP)

Built: 15 tasks, M9-01 to M9-15. Entries: [archive/roadmap.md](archive/roadmap.md).

## M8 Strength standing (after the MVP)

Finished tasks (4): [archive/roadmap.md](archive/roadmap.md).

Done when: the exercise detail and the workout summary show, for the back squat, bench press and deadlift, where the user's estimated 1RM sits among drug-tested raw powerlifters of the same sex, body weight and age, with the source and its bias stated.

Decided in [ADR-0006](adr/0006-strength-standing.md) (accepted 2026-12-22). Only these three lifts: they are the only ones with an open, large dataset. Not shown for any other exercise, nor when sex, birth year or a body weight from the last 14 days is missing (the screen says which is missing instead).

- [ ] **M8-03 Standing UI** (built 2026-12-22, ticked after bw's check): a quiet row in the exercise detail and the workout summary: the percentile as a number with a thin 0–100 scale (tokens only, no medals, ranks or colours for "good"), the comparison group in words ("raw tested lifters, 66–74 kg, 18–35"), the e1RM it is based on, a source tag, OpenPowerlifting beside the other data sources in Settings, and "for reference only; competition lifts follow stricter rules than gym sets". History of the percentile over time in the exercise's trend chart.
  Verify: 👤 bw reads the row on the iPhone and finds the comparison group and the caveat clear; screenshots at 390×844, light and dark.
  Built 2026-12-22 in two parts: (a) PR `m8/03-standing-ui`: the card on the exercise page, the section in the exercise detail, the line in the summary and the source in Settings ("Strength standing" in `docs/design/progress.md`); (b) PR `m8/03-standing-history`: `standingHistory` and a third option of the exercise chart's control.

---

If time runs short, compress M4 and M7 first; M5 and M6 are the differentiators and stay. After the MVP: M8 strength standing, M9 what the app knows about you, training programmes, CSV import/export, a second AI provider and bring-your-own key (removed from M3 on 2026-11-22). Version 2: body composition import from an InBody result sheet photo (through the M3 vision pipeline, every field confirmed by the user before saving) and Apple Health weight through an iOS Shortcut ([ADR-0004](adr/0004-pwa-over-native.md)), both writing `body_metrics` rows with their own `source`.
