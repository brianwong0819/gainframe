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

## Next batch (2026-12-25, after M7-32)

The batch planned after M7-28 (M1-32 to M7-30; PRs #451 to #456) is done, with M2-14, M7-31 and M7-32 after it. This one comes from the review after it, which read what the last one had left out (the coach's single tools and the Terraform code) and tried the two searches and the history the way a person uses them. Five tasks, each with a fault that was reproduced. They run in this order, one task a thread; bw may reorder or drop any. None calls a model, adds a cost or waits on bw.

1. **M3-18 Foods by the names people use** (Opus 5.6, built): "豆浆", "greek yogurt" and "nasi putih" found nothing, though the foods are in the table; it was met at almost every meal logged by hand.
2. **M1-33 Exercises by the names people use** (Sonnet 5.6): the same for "哑铃肩推", "dips" and "bicep curl".
3. **M1-34 Log a forgotten workout** (Opus 5.6): a forgotten meal can be added afterwards, a forgotten workout, exercise or set cannot.
4. **M6-06 The coach reads holds and cardio** (Sonnet 5.6): it is told that a 20-minute run was 0 kg for 0 reps.
5. **M7-33 Small faults from the review after M7-32** (Sonnet 5.6): a tap lost on the estimate's confirm screen, and a sign-up crash that raises no alarm.

After these, the most useful step is bw's: the walk on the iPhone and the eval runs of [checks.md](checks.md). The eval runs call a paid model (well under US$1 for `pnpm eval:both`), and most follow-ups on the reports, the coach and the prompts wait for their results.

## M0 Foundation (weeks 1–2)

Built: 14 tasks, M0-01 to M0-14. Entries: [archive/roadmap.md](archive/roadmap.md).

## M1 Workout logging + rest timer (weeks 3–5, local data only)

Finished tasks (31): [archive/roadmap.md](archive/roadmap.md).

Done when: a full week of training is logged only in Gainframe, at ≤ 5 seconds per set.

- [ ] **M1-13 👤 Field week**: the owner logs every session in Gainframe for a week; problems become issues (with the copied Diagnostics entry), severe ones fixed that week.
  Verify: the week's sessions are in history; the issue list is the bug list.
- [x] **M1-33 Exercises by the names people use** (review, 2026-12-25): of 179 common names tried in the library search, 31 find nothing, though nearly all of the exercises are there: "dips", "squats", "pull-ups" and "lunges" (plurals), "bicep curl", "哑铃肩推", "杠铃肩推", "军推", "胸推", "弓步", "小腿提踵", "后束", "坐姿腿举". Someone outside the group `ai` has no lookup to fall back on and creates a second copy of an exercise, which then has no cues, muscles or strength standing. Plurals and traditional characters are matched by the search itself since M3-18; the rest are aliases in `built-in-exercises.ts`. A name that fits several exercises (后束) lists them all. The aliases are part of the exercise lookup's prompt (M1-16), which has no eval: state its new length in the PR.
  Verify: a unit test holds the list of names, each with an exercise it must find among the first three; the names that the library truly lacks are listed in the PR; the search of the plan editor, the picker and the library give the same result.
  Built 2026-12-25: all 179 names are in `search-names.test.ts`. Three find nothing because the library lacks them: a hip adduction machine (内收) and the assisted pull-up (assisted pull up, 辅助引体). No two exercises share an alias: each gets its own qualified name (哈克深蹲机, 史密斯深蹲机), so the shorter word (深蹲机) lists them all. The plan editor and the workout use one picker, which with the library reads `libraryEntries`; the picker still lists the user's own exercises first (M1-26). The lookup prompt grows from 12,660 to 13,114 characters.
- [x] **M1-34 Log a forgotten workout** (review, 2026-12-25; M3-14 did this for meals after bw asked for it): a workout starts only now (`workout-session-start.ts`), and a past one can only have its sets corrected or deleted (`past-workout.tsx`). Whoever trains without the phone, or forgets one exercise, has a hole in the log for good: the plan offers the same day again, the week counts one workout too few, and the plateau rule sees fewer sets. Two parts, a PR each. (a) A past workout can gain a set and an exercise. (b) "补记一次训练" on History, also when it is empty: pick the day (yesterday first, no day to come) and the plan day or none, and correct what the log prefills. Decide first, and write in the PR: whether (b) uses the page of (a) or the workout page without its rest timer; that prefilled sets count only once the user confirms them; and what start time and length a workout without a clock shows, since neither may enter the learned facts on start time and rest. Built as "Adding what was forgotten" and "Logging a whole workout afterwards" in `docs/design/workout.md`: (b) lists its sets to confirm in a sheet, then opens the page of (a).
  Take care: "last time", the prefill and records compare with the workouts before that day, not with later ones; `loadActive` reads the earlier log around today's workout (M1-32); a backfilled day must not start a rest alarm, the plateau job's push or "today's workout is done" for the wrong day; the lighter week goes by the workout's own day; a workout in progress stays untouched.
  Verify: unit tests for each point above, on the awkward log; e2e: a plan day is logged for yesterday, History and Progress show it on that day, and the Workout tab offers the next plan day; a set and an exercise are added to a past workout; screenshots at 390×844, light and dark, and in English at 360 px.

## M2 Accounts and sync (weeks 6–7)

Finished tasks (14): [archive/roadmap.md](archive/roadmap.md).

## M3 Food logging + AI vision (weeks 8–10)

Finished tasks (10): [archive/roadmap.md](archive/roadmap.md).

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
- [x] **M3-18 Foods by the names people use** (review, 2026-12-25): of 419 names of common foods and drinks tried in the search in Chinese, English and Malay, 65 find nothing, and many of those foods are in the table under another word: 豆浆 (豆奶), 地瓜 (番薯), 西红柿 (番茄), 高丽菜, 蛋清, 三文治, 吞拿鱼; "greek yogurt" (yoghurt), "soybean milk", "economy rice"; "nasi putih", "telur rebus", "bihun", "tosai". Even an ordinary plural fails ("egg whites"). The order is off too: rows come as the sources list them, so "egg" gives egg banjo, dry noodles and egg white powder before a whole egg, "rice" gives broken rice before cooked, "鸡肉" gives corn snacks and "coffee" gives instant powder. Only someone in the group `ai` can describe the food instead; everyone else types the figures by hand.
  Three parts: the search treats plurals, yogurt / yoghurt and traditional characters alike without a new dependency (a short list, not a library); the curation files gain aliases (zh, en, ms); and among equal matches a plain food as eaten comes before dishes, snacks, powders and raw grain, by a mark in the curation, not by guessing from the name. Foods that are truly missing (protein bar, 番茄炒蛋, nasi kandar, cendol) are added only where a source already in use has them, else listed in the PR. Aliases must not reach the photo and text prompts, which would change them without an eval; the estimate's name check (`apps/api/src/food/estimate.ts`) reads aliases, so its tests cover the new ones.
  Verify: a unit test holds the names tried, each with the entry it must find among the first three; a test that both prompts are unchanged; the search of the add page, the add-food sheet and the name correction give the same order; the size of the food table chunk before and after.
  Built 2026-12-25 in PR #463: 14 of the 419 names still find nothing, because no source in use has the food (natto, creatine, protein bar, 蛋白奶, mass gainer, 番茄炒蛋, 牛腩, nasi kandar, nasi kerabu, keropok lekor) or because it names no food (健身餐, Subway). The names and the mark are in one file, `food-table/everyday-names.ts`, not in the three curation files, so that they stay out of the prompts and can be read in one place. The estimate's name check turned out to read only English names, not aliases, so it is unaffected. The three searches share `searchFoods`.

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
- [x] **M6-06 The coach reads holds and cardio** (review, 2026-12-25): the tools were built (M6-02) before timed sets (M1-14) and read weight and reps only. Reproduced with a plank and a stair climber: `get_workouts` returns `topSet: { weight: 0, reps: 0 }` for both, and `get_exercise_progress` answers "found" with no workout at all. The coach is told to quote the figures it gets, so it can say that a 20-minute run was 0 kg for 0 reps, or that a plank done weekly was never trained. Each exercise states its log type; a hold gives its time and added load, a cardio set its time, distance (in the unit the app shows), level and energy; the progress of a hold is its longest time, as on its page, and that of a cardio exercise its time and distance per workout. Also say when a weight is load added to body weight. The tools' results change, not the prompt; a tool description changes only where it would now be untrue, and then `pnpm eval:coach` in bw's checks measures it for the first time, like the rest.
  Verify: unit tests of both tools for each log type and a custom exercise of each; `user.int.test.ts` still pins the figures of the eval's user; no result holds a weight or reps of 0 for a timed set.
  Built 2026-12-25: as in "Log types in the tools" in `docs/ai.md`; `get_plans` also states the log type and leaves reps out of a hold and reps and rest out of cardio. The exercise page itself shows no chart for a hold or cardio (a follow-up in STATUS), so "as on its page" is the record's measure, the longest time.

## M7 Polish and showcase (weeks 17–18)

Finished tasks (28): [archive/roadmap.md](archive/roadmap.md).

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
- [x] **M7-33 Small faults from the review after M7-32** (review, 2026-12-25):
  - On the confirm screen of an estimate the line about today's protein appears after the rest and pushes everything under it down: in Chromium "加一样食物" moved from 656 to 682 px, 140 ms after the page was drawn. The flaky test of issue #457 lost exactly this tap in WebKit, so a user can lose it too. Measure that it is the cause, draw the screen once its reads are done (or keep the line's place), and close the issue.
  - The pre sign-up function counts only the lines it logs itself. A crash or a timeout (Cognito waits 5 seconds) stops every new sign-up and raises no alarm. Add its log group to `runtime_failure_log_groups` in both environments, as M7-13 did for the coach: the same metric and alarm, so no cost. Update the alarm table in `docs/debugging.md`.

  Verify: `e2e/layout-shift.spec.ts` or `first-tap.spec.ts` covers the confirm screen and fails without the fix; the Terraform plan in the PR adds two metric filters (one an environment) and changes no alarm.
  Built 2026-12-25 in PR `m7/33-small-faults`: the confirm screen shows once its reads are done. The issue had collected four more tests by then: the data page is fixed by M7-35, and three tests that acted on the page they were leaving now wait for the next one (L-135). The trigger's crashes and timeouts count through a filter of their own (`refusing_log_groups`), since it refuses a sign-up by throwing and the shared pattern would ring on each refusal.
- [x] **M7-34 Calm finish of a set and a workout** (bw, 2026-12-25): the motion after "finish" looks cheap and starts in odd places. Recorded frame by frame: chalk dust in a wide circle around the finish button, and rings and fragments from the record count of the summary.
  Verify: the same two recordings show motion only on what changed; e2e: a record is named in its row and nothing is drawn over the page; screenshots, light and dark.
  Built 2026-12-25 in PR `m7/34-calm-finish`: the particles, rings and floating tag are removed ("What a finished set or workout shows" in [design/workout.md](design/workout.md)). The check fills as before, a record is named in its row and in the folded exercise, and the summary's volume rolls up once.
- [x] **M7-35 Every step in its place** (bw, 2026-12-25): walk every flow and look for what is illogical or stands in the wrong place, like the effects removed in M7-34. About 180 steps were filmed frame by frame in Chromium, light and dark, 390×844 and 375×667.
  Verify: `e2e/steps-in-place.spec.ts` passes and each of its tests fails on the build before; the changed steps are filmed again.
  Built 2026-12-25 in PR `m7/35-walk`. Fixed: the digits of a rolling number, the strip under an opening sheet, "bar not set" between two sets, the record of a finished exercise, the exercise's name when the rest ends, the settings button on Today, the "continue" card, both sheets for a past workout, the muscle chips, the day change on Food, the data page, the weight on "Since day one", the coach's header and the back link's label.
- [x] **M7-36 The AI screens while an answer arrives** (bw, 2026-12-25): the part of "every flow" that M7-35 left out. The coach's streamed answer, its decline and failure, the photo estimate and the text estimate with its question, filmed frame by frame with made-up replies; no model is called.
  Verify: `e2e/ai-steps.spec.ts` passes and fails on the build before.
  Built 2026-12-25 in PR `m7/36-ai-steps`. Fixed: the coach's text keeps its place when the answer ends, the photo and the meal types keep theirs when the estimate arrives, the food table loads during the wait, and a saved meal is not counted twice in the line about today.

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
