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

## Next batch (2026-12-24, after M7-28)

The batch planned after M1-28 (nine tasks, M1-30 to M7-28; PRs #439 to #449) is done. This one comes from the review after it, which read what the in-depth review had left out: the time from a tap to its result, the photo confirm screen, accessibility, a phone held sideways and the server code. It is short on purpose: five tasks are worth doing without bw, and only the first would be felt in every workout. They run in this order, one task a thread; bw may reorder or drop any. None calls a model or adds a cost. Every other open task waits on bw ([checks.md](checks.md)).

1. **M1-32 Taps in a workout stay fast** (Opus 5.6): every tap on the weight reads the exercises' whole history again, so the figure follows later as the log grows.
2. **M7-29 A new day in an open app** (Sonnet 5.6, built): in the morning the Food tab still showed last night's food as today's.
3. **M3-17 Add a food to an estimate** (Opus 5.6, built): the screen asked for what the photo missed and offered no way to add it.
4. **M2-13 No change left behind by the backup** (Opus 5.6): a row the server refuses is never sent again and counts as backed up.
5. **M7-30 Small faults from the review after M7-28** (Sonnet 5.6).

Added on 2026-12-25 from a follow-up of M2-13: **M2-14** (built), the import takes the readable records of a file with a bad one.

Added after it: **M7-31 One update card** (bw, 2026-12-25, Sonnet 5.6).

After these, the most useful step is bw's: the walk on the iPhone and the eval runs of [checks.md](checks.md). The eval runs call a paid model (well under US$1 for `pnpm eval:both`), and most follow-ups on the reports, the coach and the prompts wait for their results.

## M0 Foundation (weeks 1–2)

Built: 14 tasks, M0-01 to M0-14. Entries: [archive/roadmap.md](archive/roadmap.md).

## M1 Workout logging + rest timer (weeks 3–5, local data only)

Finished tasks (30): [archive/roadmap.md](archive/roadmap.md).

Done when: a full week of training is logged only in Gainframe, at ≤ 5 seconds per set.

- [ ] **M1-13 👤 Field week**: the owner logs every session in Gainframe for a week; problems become issues (with the copied Diagnostics entry), severe ones fixed that week.
  Verify: the week's sessions are in history; the issue list is the bug list.
- [x] **M1-32 Taps in a workout stay fast** (review, 2026-12-24): the active workout is one live query (`loadActive`), and every write to a set runs it again in full. For each exercise slot it reads all sets and slots of that exercise ever logged and fetches their workouts one by one (`exerciseHistory`), and it does so twice for one completed set (1,886 reads of a workout with two years of log). Measured in Chromium in the cloud container on the sample's six exercises, from the tap on "加重量" to the new figure: about 105 ms with eight weeks of log and 430 ms with two years; with the CPU slowed four times about 275 ms and 840 ms. Completing a set to the open rest sheet: 160 and 550 ms, slowed 520 and 1,070 ms. The earlier workouts do not change during a workout, so their history is read once and kept, and a tap reads only the workout's own rows. Take care: today's sets are in the same index range as the earlier ones, so a separate live query on it would still run at each tap; and the kept history must be read again when an exercise is added or swapped, when the turn of a slot changes (M1-19), and when a pull or an edit in History changes an earlier workout or a setting it depends on.
  Verify: a test counts the reads of one weight tap, which must not grow with the log; the four figures above before and after, with the tap no slower with two years of log than with eight weeks; unit tests for each case that must read the history again; every workout e2e spec passes unchanged.
  Built 2026-12-24 in PR `m1/32-fast-taps`: the screen follows two live queries joined in `src/db/workout-session-active.ts`, today's rows and the earlier log. The earlier log is read by a new index, `[exerciseId+workoutId]` (Dexie version 33), around today's workout, so a tap neither reads nor observes it; the records of the earlier log are worked out once instead of at each render. A weight tap reads 24 rows (before: 853 with eight weeks, 9,493 with two years), a completed set 48. Medians in Chromium with eight weeks and two years of log, before and after: weight tap 80 and 447 ms, now 30 and 19; slowed four times 273 and 977 ms, now 97 and 80; completing a set to the open rest sheet 104 and 535 ms, now 45 and 46; slowed 340 and 1,199 ms, now 212 and 247. Guard: `e2e/workout-reads.spec.ts`.

## M2 Accounts and sync (weeks 6–7)

Finished tasks (12): [archive/roadmap.md](archive/roadmap.md).
- [x] **M2-13 No change left behind by the backup** (review, 2026-12-24): a row the server refuses for good (`invalid`, `unknown_exercise`, `not_owned`) leaves the outbox (`settlePush`). It is then only on the phone, is sent again only if the user edits it, and the data page says "backed up"; clearing the phone loses it. No refusal is known to have happened: a row is checked by the same schemas on both sides. But a fault in one release would leave holes that the next release does not fill. Refused rows stay on record on the device, count as waiting on the data page and in "clear this phone", and are sent again after the app was updated and at most once a day. They must not hold up the rows behind them: a batch is the first 200 rows of the outbox, and the engine stops when a push removes none.
  Verify: unit tests: a refused row counts as waiting, does not block 200 later rows, is sent again by a new release and then counts as backed up; e2e: the data page and the clear sheet name it.
  Built 2026-12-24 in PR `m2/13-resend-refused`: the device table `refusedRows` (Dexie version 34) records each refused row with the release that sent it and the time; `requeueRefused` puts the due ones behind the changes already waiting at the start of a run. The backup status gains a state for them, because "正在备份" would be untrue, and the clear card and the sign-out sheet name the export instead of "先备份". Rows refused before this release have no record and are not looked for. Verified by `db/sync.test.ts`, `sync/engine.test.ts`, `e2e/data-backup.spec.ts` and `e2e/sync.spec.ts`.

- [x] **M2-14 Import a file with an unreadable record** (follow-up of M2-13, 2026-12-25): one row that fails its schema made the import refuse the whole export file. M2-11 chose that so that nobody ends up with half a history without knowing. But the advice it gave, to export again, writes the same row again, so the file stayed useless when it was the only copy. The import now takes the rows it can read and names the rest before and after it writes. A file that is not an export, comes from a newer app or is damaged is still refused.
  Verify: unit tests: a bad row is left out with its table and field, what belongs to it goes with it unless the device holds it, a damaged file is refused; e2e: the sheet names what is left out, imports the rest, and says so again on a second import; screenshots at 390×844, light and dark.
  Built 2026-12-25 in PR `m2/14-import-bad-row`: `checkImport` parses each table row by row. A row whose parent was left out (the sets of an unreadable workout or custom exercise) is left out and counted too, because no page could explain it and the account refuses a row with an unknown exercise. The error log gets the table and field names, never values. Verified by `db/import.test.ts` and `e2e/data-backup.spec.ts`.

## M3 Food logging + AI vision (weeks 8–10)

Finished tasks (9): [archive/roadmap.md](archive/roadmap.md).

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
- [x] **M3-17 Add a food to an estimate** (review, 2026-12-24; left out of M3-06): when a photo cuts off part of the meal, the confirm screen says "缺的请手动补上", but a food can be added only by saving, going back and logging a second meal. A quiet "加一样食物" row under the last item opens the search the name correction already has (`CorrectionSheet`: the user's foods and the food table) and adds the chosen food at its usual serving, with the same stepper and "去掉". It stands on the same screen, so the estimate need not be kept across pages. An added food is the user's own entry: no AI tag, no confidence, no part in the oil and sauce choice, and not sent as a correction. The text estimate's confirm screen gets the same row. No model call.
  Verify: unit tests of the totals and the stored items with an added food; e2e: a kept photo gains a food and the meal logs both, the added one without the AI tag; screenshots with one and six items at 390×844 and in English at 360 px, light and dark.
  Built 2026-12-24 in PR `m3/17-add-to-estimate`: the row opens its own sheet (`AddFoodSheet`), which offers the foods logged most before anything is typed and "新建食物" when nothing matches. The rows and what is stored of them are pure functions in `features/food/estimate-rows.ts`. An added food stays when a text estimate's question is answered. The search fields of the app share `src/ui/search-field.tsx`. Verified by `estimate-rows.test.ts`, `e2e/food.spec.ts` and `e2e/sync.spec.ts`.

## M4 Goals, body weight and trends (weeks 11–12)

Finished tasks (22): [archive/roadmap.md](archive/roadmap.md).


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

Finished tasks (24): [archive/roadmap.md](archive/roadmap.md).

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
Verify (all of M7): someone new to the project understands it and tries it successfully within 5 minutes.
- [x] **M7-29 A new day in an open app** (review, 2026-12-24): Today and the Workout tab read the date again when the app returns to the foreground (`useToday`, M1-31); the rest does not. Reproduced on the Food tab: opened at 21:00 and brought back at 08:00, it still says "今天" over yesterday's food, and its arrow to the next day is off. A meal added from there is stored on the right day, since the add screen reads the date itself. The Food tab, Today's protein card, the photo confirm screen, Progress and its pages, the lighter-week sheet and the strength standing move to `useToday`. The Food tab moves on only when it showed the day that was today; an earlier day the user chose stays. A meal being confirmed keeps the day it was started for.
  Verify: e2e: the Food tab and Progress left open overnight show the new day; a chosen earlier day stays; a lint rule or test fails on a component that keeps the date in `useState`.
  Built 2026-12-24 in PR `m7/29-new-day`: every screen reads the date with `useToday`, and the two cards that judge the time of day read it with `useHour`; both read again on return to the foreground. The Food tab keeps only an earlier day the user chose. A meal confirmed after midnight is logged for the day the photo was taken and opens that day. The lint rule rejects `toLocalDate(new Date()...)` inside `useState`. Verified by `e2e/new-day.spec.ts`.
- [x] **M7-30 Small faults from the review after M7-28** (review, 2026-12-24): each measured or seen on the sample.
  - Contrast below the 4.5:1 that M7-06 set: `--ink-3` on `--sunk` (4.24 light, 4.33 dark; "下一组" in the rest sheet) and `--short` on its wash (4.44 light; the "低" confidence tag). `contrast.test.ts` checks text only on the page and on a card; add these pairs.
  - A phone held sideways: the ring of the rest sheet takes the full width, so the time left is half out of sight and the buttons are below the screen. Cap it by the height. Nothing else breaks at 844×390.
  - A label for screen readers replaces the text it stands on: the button with today's protein (93 / 115 g) is read as "修改每日目标" without the figures, and the first card of Progress as "打开从第一天起". Where a label hides a figure, it carries the figure too.
  - With every set done, "结束训练" in the dock still asks "结束这次训练？". Nothing can be lost there, so it finishes at once; the header's button, which also offers to discard, keeps asking.
  - A plateau analysis whose model call failed because the provider was down keeps its row without text and is never tried again ("AI" rule in [ai.md](ai.md), meant for calls that were paid for). Treat `provider_error` like the daily cap: a later workout tries again.
  - The sample shows 14 of 14 days on the protein target since M4-21, so it no longer shows a missed day: give two days clearly less, and retake the pictures that show the count.
  - The fun facts' 24-hour strip labels its axis 0:00 to 24:00 in English, under a text that says "7:00 PM".

  Verify: a unit or e2e check for each; screenshots of the rest sheet at 844×390 and of the changed cards, light and dark; VoiceOver is not available in the cloud, so the accessible names are read from the browser's tree.
  Built 2026-12-24 in PR `m7/30-small-faults`. `--ink-3` and `--short` are a step darker (light) and lighter (dark). On a screen at most 31rem high the rest sheet's ring follows the height and the time takes the title size. Labels that replaced figures now carry them: the protein figure's button, the first card of Progress, the strength and since-day-one rows, a frequent food, a food in the add list and the rest pill. The finish button of the dock still asks for a workout without a plan day, because that sheet is the one place to save it as one. The sample's two short days hold half the protein of lunch and dinner at the same energy; only the coach's picture on `/about` changed.
- [x] **M7-31 One update card** (bw, 2026-12-25): when the server no longer accepts the installed version and the new release is already downloaded, Today showed both the backup card and "A new version is ready", each with its own update button. The backup card is the one that stays.
  Verify: e2e: with a waiting release, Today shows one update button, also when the server answers `update_required`.
  Built 2026-12-25 in PR `m7/31-one-update-card`: `UpdatePrompt` gives way while the backup state is `update`. Verified by `e2e/update-card.spec.ts`.
- [x] **M7-32 One motion for every control** (bw, 2026-12-25: the effects should share one code and feel smooth; no page transitions, but feedback after a tap where it fits): the presets exist, but switches, segments, chips and several lists that open in place change with no motion, and what is dragged and let go does not follow them.
  Verify: e2e: a meal row moved a little and let go returns to its place; the ground of the picked segment slides under the next one at the same width; lint and a unit test reject motion numbers outside the presets; screenshots, light and dark.
  Built 2026-12-25 in PR `m7/31-one-motion`: `slide`, `fade-colors`, `animate-reveal` and `animate-appear` in `globals.css` ("Motion" in [design-system.md](design-system.md)), used by the shared controls and by every list that opens in place; the portion count on the add-food page rolls like other numbers. The switch's knob, which was nearly invisible on the dark theme, takes `--accent-ink` when on and `--ink-3` when off. Page changes stay instant.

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
