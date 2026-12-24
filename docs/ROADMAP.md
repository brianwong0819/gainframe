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

## Next batch (2026-12-24, after M7-23)

The batch planned after M3-15 (M7-19 to M7-23, PRs #412 to #424) is done. Every other open task waits on bw ([checks.md](checks.md)). The theme of this batch is that what the app says is true and useful at the moment it is read, and that the largest tap target does the most common job. It adds no card and no page. The tasks run in this order, one task a thread; bw may reorder or drop any. None calls a model or adds a cost.

1. **M1-24 A new record means something**: the tag is on every workout, so it no longer says anything.
2. **M3-16 Tap a food to say how much**: today a different amount can only be set after the meal is saved.
3. **M4-19 Energy still to eat**: the surplus reads "−510" before dinner on a normal day.
4. **M1-25 A workout cut short**: one set of fifteen moves the plan on and is compared with a full workout.
5. **M1-26 Add an exercise: yours first**: the list always starts with chest presses.
6. **M1-27 History in fewer lines**: after the record tag has settled (M1-24).
7. **M7-25 Small faults from the reviews**
8. **M1-28 Split the workout code**: last, so that it moves the code the tasks above leave behind.

## M0 Foundation (weeks 1–2)

Built: 14 tasks, M0-01 to M0-14. Entries: [archive/roadmap.md](archive/roadmap.md).

## M1 Workout logging + rest timer (weeks 3–5, local data only)

Finished tasks (22): [archive/roadmap.md](archive/roadmap.md).

Done when: a full week of training is logged only in Gainframe, at ≤ 5 seconds per set.

- [ ] **M1-13 👤 Field week**: the owner logs every session in Gainframe for a week; problems become issues (with the copied Diagnostics entry), severe ones fixed that week.
  Verify: the week's sessions are in history; the issue list is the bug list.
- [x] **M1-24 A new record means something** (review, 2026-12-24): on the sample every workout read in History carries "5 个新纪录" or "6 个新纪录", one for nearly every exercise. A rep record is more reps than ever at the same or a higher weight, so the first set at a new weight always is one: walked through the app's own double progression, 11 of 11 sessions after the first set a record, 4 of them with an estimated 1RM below the best. The exercise page marks only estimated 1RM records, so the two disagree about the same day (Usability rule 9). One rule decides what is called "新纪录" everywhere: a higher estimated 1RM than ever, or for a bodyweight exercise and a hold the most reps or seconds. More reps at a known weight stays visible as a quiet line against last time, without the tag, the plates or the longer pause before the rest sheet. Every reader changes together: the celebration, the summary, History, the exercise page, the fun facts, the weekly snapshot and the coach's workout tool.
  Verify: unit tests on the double progression, a bodyweight exercise, sets above the 1RM rep limit and the awkward log; a test that the exercise page and the past workout name the same records; the PR states records per workout on the sample before and after.
  Built 2026-12-24 in PR `m1/24-meaningful-records`: an exercise has at most one record a workout, its best set's. The exercise page marks the same workouts under every measure. More reps than last time at the same weight is a plain line on the summary.
- [x] **M1-25 A workout cut short** (review, 2026-12-24): ending after 1 of 15 sets counts as the whole plan day. The summary says "-90.8% 比上次「全身 A」", Today offers day B, and the exercises left out wait for the next round. When less than half of the planned sets were done (threshold in config), the summary states the sets done of those planned instead of the change in volume, and the same day is offered again with one line saying why; the day after it stays one tap away in "换一天". `nextPlanDay` already skips a day given up after its warm-up; its other readers (`onlyWarmedUp`, L-105) are searched first. A lighter week plans half the sets, so it is measured against its own plan.
  Verify: unit tests at, below and above the threshold, for a lighter week, a superset and a workout with added exercises; an e2e test ends a workout after one set and finds the same day on Today; the awkward log passes.
  Built 2026-12-24 in PR `m1/25-cut-short`: one rule, `cutShort`, read by the next day, the card's last time, the summary and the comparison with last time, in place of `onlyWarmedUp`. Only the plan's latest workout decides, so a day picked out of turn and cut short is the one offered again. Exercises added by hand count on neither side. The coach's `get_plans` names the same next day.
- [x] **M1-26 Add an exercise: yours first** (review, 2026-12-24): the picker in a workout and in the plan editor lists 172 exercises from the first chest press, with a search as the only way through; the library page already has "练过" and muscle filters. Without a search the picker shows the exercises the user has done, most recent first and without those already in the workout, then the rest of the library, with the library's muscle chips above. The chips and the filter are shared with the library page, not copied.
  Verify: e2e: an exercise done before is added to a workout in two taps, one of another muscle in three; a user with no log sees the library as today; the plan editor uses the same list.
  Built 2026-12-24 in PR `m1/26-yours-first`: also in the picker of a swap. An exercise already in the workout stays in the second list, so a heavy and a light slot (M1-19) can still be added by hand. The picker has the muscle chips without the library's "练过" chip, since those exercises already lead.
- [x] **M1-27 History in fewer lines** (review, 2026-12-24): a card is four lines, two of which repeat on every card: the plan's name, and an exercise list that is always cut off after about two names. A year of three workouts a week is about 150 cards. A card becomes the day's name and date, the muscle groups, and time, sets and volume; the plan's name shows only when the list holds more than one plan. On a past workout each set is a row of its own (16 sets, about 1,800 px); an exercise's sets go side by side as buttons of at least 44 px and wrap, with the same tap to correct; a delete button in the set's sheet replaces the swipe.
  Verify: screenshots at 390×844, light and dark, with the heights before and after; `history-place.spec.ts` and `history.spec.ts` stay green; a set is corrected and deleted by taps on the narrowest device.
  Built 2026-12-24 in PR `m1/27-shorter-history`: a card is three lines, 105 px instead of 122, and the sample's latest past workout 1,292 px instead of 1,790. The record tag moved to the line of figures, the start time to the workout's page. Weight sets read "80×5" under a top set that states the unit. The set's sheet already had its delete button.
- [x] **M1-28 Split the workout code** (review, 2026-12-24; no change in behaviour): three reviews said that `active-workout.tsx` and `workout-session.ts` should be split "when a task next changes them", and the first has grown from 664 to 768 lines since, about 550 of them one component. Split the component by what it owns (set selection, the rest and its celebration, the sheets) and the session by its writes (start, sets, slots, finish), then add ESLint's `max-lines` for source files, tests and data tables aside, at a limit the code then meets, so that the next growth fails a check instead of waiting for a review.
  Verify: no e2e or unit test changes apart from import paths; the lint rule fails on a file over the limit; `active-workout.tsx` under 400 lines.
  Built 2026-12-24 in PR `m1/28-split-workout-code`: the page is 294 lines beside three hooks (selection, completing a set, swapping) and the sheet; the session is 100 lines beside its shared reads, the prefill and four files of writes. The limit is 500 lines of code, without blank lines and comments.
- [x] **M1-29 No press left after swiping back** (bw, 2026-12-24, with a screen recording; taken before the rest of the batch because it shows on every page): after a swipe back, the row that was tapped still looks pressed for half a second (L-118).
  Verify: an e2e test finds no pressed control on the screen at the moment a page opens, for a row, a tab and a button, with and without Reduce Motion; the swipe itself is step 6a of [checks.md](checks.md).
  Built 2026-12-24 in PR `m1/29-tap-effect-after-back`. A control that opens a page no longer springs back; it is at rest at once.

## M2 Accounts and sync (weeks 6–7)

Built: 11 tasks, M2-01 to M2-11. Entries: [archive/roadmap.md](archive/roadmap.md).

## M3 Food logging + AI vision (weeks 8–10)

Finished tasks (8): [archive/roadmap.md](archive/roadmap.md).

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
- [x] **M3-16 Tap a food to say how much** (review, 2026-12-24): on "添加食物" the plus adds whole portions only, and a tap on the food, the largest target of the row, opens "编辑食物", which changes the food's own figures for the future. So 300 g of a 480 g plate is logged by saving the meal and then correcting it. A tap on a row opens an amount sheet: grams on a stepper, prefilled with the usual portion, the named servings as chips, and the protein and energy they come to; "加进这餐" chooses it with that amount. Editing the food moves to a quiet row at the bottom of that sheet. The plus stays the one-tap way. M9-04's usual breakfast and "再记一次" do not change.
  Verify: e2e: 300 g of a frequent food is logged in three taps and typing, with the right figures; the food's own figures are unchanged; editing a food is reached from the sheet; the plus and minus work as before on a food with an amount chosen.

## M4 Goals, body weight and trends (weeks 11–12)

Built: 18 tasks, M4-01 to M4-18. Entries: [archive/roadmap.md](archive/roadmap.md).

- [x] **M4-19 Energy still to eat** (review, 2026-12-24): under the protein figure the day card shows the balance against maintenance, "盈余 −510" before dinner on a day that is going to plan. A negative surplus is a term, not an answer (Usability rule 5), and it reads as a failure. Until the target is reached the line says what is left to it, "还差 810 kcal"; the surplus is named once the day is above maintenance, and a finished day below it reads "比维持少 N kcal". The track with its split at maintenance stays. In a cut and at maintenance the words follow the phase. The rule is a pure function beside `energyBalance`.
  Verify: unit tests for each phase below, at and above maintenance and the target, for today and a past day; screenshots of Today and the Food tab at 390×844, light and dark, in both languages.
  Built 2026-12-24 in PR `m4/19-energy-left`: the line keeps to one answer, so between maintenance and the target of a bulk today still says what is left, and the accent part of the track shows the surplus begun; an earlier day there says the surplus. In a cut what is left reads "还可以吃 N kcal", since the target is a limit. English says "Deficit N kcal", because "N kcal below maintenance" takes two lines at 390 px.

## M5 Insights: nudges, plateau detection and weekly report (weeks 13–14)

Finished tasks (7): [archive/roadmap.md](archive/roadmap.md).

Done when: seeded plateau data triggers an analysis, and a Monday report arrives based on real data.

Checked against the code at the M4 retro (2026-12-03). Three gaps apply to every server job below:
- **Time zone.** Every day is a client-computed `local_date`. Since M5-01 the profile holds a synced `timeZone` (IANA name), written by the device on launch and on return to the foreground when it differs (`recordTimeZone`), so a job can work out a user's evening or Monday. A user without a profile has none.
- **AI allow-list.** Scheduled jobs run without a JWT, so `cognito:groups` is not available (`apps/api/src/auth.ts`). A job that calls a model reads the members of the Cognito group `ai` (`ListUsersInGroup`) and calls it for them only; everyone else gets the rule-based result without AI text (M3-13, bw's rule of 2026-11-24).
- **Scheduler.** `infra/modules/scheduler` does not exist yet; the first job at a time of day (M5-03's nudge push) adds it, with the scheduler role that invokes the jobs function, and M5-06 adds the weekly schedule to it. The rest alarm (M5-02) does not use it: one-time schedules fire within a minute of their time ([ADR-0011](adr/0011-rest-alarm-job.md)).

- [ ] **M5-07 Report eval** (built 2026-12-05 in PR `m5/07-report-eval` and tested with the fake provider; ticked after the first real run on bw's computer, which needs the Anthropic key from SSM): fixed snapshots; every reference in generated text resolves to a snapshot field and no number appears outside one.
  Verify: `pnpm eval:summary` passes.

## M6 AI coach (weeks 15–16, MVP complete)

Finished tasks (1): [archive/roadmap.md](archive/roadmap.md).

Done when: "Why has my bench stalled?" is answered with the user's own data, and off-topic questions are declined.

Checked against the code at the M5 retro (2026-12-06); every open point was settled by its task: streaming from a function of its own ([ADR-0012](adr/0012-coach-streaming-function.md)), the conversation kept on the device only, the tools reading through `apps/api/src/jobs/user-data.ts`, the coach page designed in "Coach" in [design-system.md](design-system.md), and `pnpm eval:coach` with a fixed user's data. The plateau prompt's eval stays a STATUS follow-up.

- [ ] **M6-01 Topic scope** (changed 2026-11-22: part of the coach prompt, not a separate classifier call): the coach's system prompt limits it to training, nutrition and recovery, and an off-topic question returns a structured decline; ≥ 50 in- and out-of-scope test questions in `pnpm eval:coach`.
  Verify: `pnpm eval:coach` reports ≥ 95% off-topic accuracy and its false-refusal rate.
  Built (2026-12-06, PR `m6/01-topic-scope`, tested with the fake provider; ticked after the first real run on bw's computer, as M5-07): `coachReplySchema` (`answer` with text, or `decline` with none, shown with a catalog line by M6-04), prompt `apps/api/prompts/coach/v1.ts` (health questions answered with a referral, never declined), the `coach` feature in `aiConfig` (Claude Haiku 5.5, 30 a day, until the eval chooses), and `pnpm eval:coach` with 58 questions; it also fails a false-refusal rate above 5 %.
- [ ] **M6-03 Coach endpoint**: tool-use loop (max N iterations), prompt caching on the system prompt and tools, streaming (Lambda response streaming through CloudFront, checked against current AWS docs first), last few turns only, daily cap, refers injury and medication questions to professionals.
  The `AiProvider` interface has no tools yet: the plan adds tool definitions and `tool_use` / `tool_result` blocks to `AiRequest` and `AiResponse` (and to the fake), maps `coachToolDefinitions()` to the provider, and returns a `runCoachTool` error as an `is_error` tool result.
  Verify: "Why has my bench stalled?" cites real numbers.
  Built (2026-12-07, PRs `m6/03-provider-tools`, `m6/03-coach-answer`, `m6/03-coach-function`): tools, tool results and streaming in `AiProvider`; `POST /api/coach` (`apps/api/src/coach/answer.ts`, coach prompt v2) with up to four tool rounds, one cap count per answer and `coachEventSchema` events; the streaming coach function and its CloudFront route (ADR-0012). Tested with the fake provider and real Postgres; ticked when the first real question on the phone (M6-04) cites the user's numbers.
- [ ] **M6-04 Coach UI**: follows the design system (no chat bubbles; answers render like data cards with an AI source tag); "not medical advice" notice. Calls `POST /api/coach` with `fetch` and reads the event stream from the response body (`EventSource` cannot send a POST or the token header), with `x-amz-content-sha256`; shows `tool` events as what the coach is reading, replaces the text with `done`'s reply, and keeps the conversation in a local Dexie table that is not synced.
  Built (2026-12-07, PRs `m6/04-coach-store`, `m6/04-coach-screen`, `m6/04-coach-starters`; "Coach" in `docs/design/coach.md`): the device-only `coachTurns` table, the event stream reader, `/coach` below Today, starter questions worked out from the user's data (the most trained stalled lift, today's protein still to eat) and "问教练" on the plateau card, which fills in the question about that lift.
  Verify: 👤 three questions on the phone feel smooth.
- [ ] **M6-05 Coach eval**: fixed user data and questions; checks tool choice and refusals.
  Verify: `pnpm eval:coach` passes.
  Built (2026-12-09, PRs `m6/05-coach-eval-user` and `m6/05-coach-eval`, tested with the fake provider and real Postgres; ticked with M6-01 after the first real run on bw's computer): a fixed user seeded into the local Postgres (`apps/api/evals/coach/user.ts`, figures pinned by `user.int.test.ts`), 14 data questions with their tools and figures (`cases.ts`, `checks.ts`), and every question asked through `createCoach`'s tool loop.

## M7 Polish and showcase (weeks 17–18)

Finished tasks (20): [archive/roadmap.md](archive/roadmap.md).

Done when: a stranger understands the project and tries it within 5 minutes.

Checked against the code at the M6 retro (2026-12-10). Open points for bw to settle before the task they name:
- **Eval results (M7-03).** The README quotes AI eval results; `eval:vision` (M3-08), `eval:summary` (M5-07) and `eval:coach` (M6-01, M6-05) have not had a real run yet (STATUS "Blocked on bw"). Those runs come before M7-03.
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
- [x] **M7-25 Small faults from the reviews** (review, 2026-12-24): six faults, each small and each seen on the sample. Loading the sample moves Today's rows three times within half a second, so a quick tap can be lost (L-114): show the page once its cards are ready, as a normal launch does. "Since day one" says "1 day(s)" in English: plural forms for its units. Its consistency grid prints the first two month names over each other ("10月11月") when the first month has one week. "What it knows about you" says "19:00" in English, where the rest of the app says "7:00 PM": one format. `scripts/about-shots.ts` stops when the day's sample workout has no "做满" hint: let it pick a plan day that has one. A digit that leaves a rolling number is drawn outside the number while it fades (seen in M4-19 on switching the day on the Food tab): `RollingNumber` hides its overflow, but the leaving digit is positioned against an element further out, so nothing clips it.
  Verify: `layout-shift.spec.ts` covers the load of the sample; a unit test for the plurals; an e2e check that no two month labels overlap on any start day of the week; the script finishes on seven consecutive days; an e2e check that a leaving digit is positioned inside its number.
  Built 2026-12-24 in PR `m7/25-small-faults`: Today is opened anew once the sample is stored. The first month's name is left out when the month has one week. The hint was on every plan day, inside a closed exercise (M1-22), so the picture script opens each in turn (L-122); the workout card's pictures are cut again. The other counts of the fun facts that can be 1 have plural forms too.
Verify (all of M7): someone new to the project understands it and tries it successfully within 5 minutes.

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
