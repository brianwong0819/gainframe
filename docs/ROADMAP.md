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

## Next batch (2026-12-24, after M1-28)

The batch planned after M7-23 (M1-24 to M1-29, M3-16, M4-19, M7-25; PRs #427 to #437) is done. Every other open task waits on bw ([checks.md](checks.md)). This batch comes from the in-depth review of design and layout that bw asked for: every page and the sheets of the daily flows, in both schemes and languages, from 360 to 1280 px, empty, signed in, with a failing server and with two years of log. The theme is that the app already knows the right thing and now shows it at the right moment, and that every page follows the same few layout rules. It adds no page. The tasks run in this order, one task a thread; bw may reorder or drop any. None calls a model or adds a cost.

1. **M1-30 Rest inside the set panel** (done 2026-12-24): the countdown pill covered the figures of the sets below it, in every rest.
2. **M4-20 A stalled lift is seen** (done 2026-12-24): the app's main promise is hidden behind "全部练过的动作（12）".
3. **M1-31 Today knows the workout is done** (done 2026-12-24): minutes after a workout, Today offers the next one in the accent colour.
4. **M4-21 Close to the protein target counts** (done 2026-12-24): 112 g of 115 g reads as a missed day.
5. **M7-26 One kind of button** (done 2026-12-24): the same action is a pill, a rounded bar, blue or black, depending on the page.
6. **M7-27 One page layout** (done 2026-12-24): headings, gaps and tap sizes differ from page to page.
7. **M2-12 True words about the backup** (done 2026-12-24): the data page says the records are backed up when they are not.
8. **M4-22 The target range on a long chart** (done 2026-12-24): the range from the first day flattens the weight line as the log grows.
9. **M7-28 Small faults from the in-depth review**

## M0 Foundation (weeks 1–2)

Built: 14 tasks, M0-01 to M0-14. Entries: [archive/roadmap.md](archive/roadmap.md).

## M1 Workout logging + rest timer (weeks 3–5, local data only)

Finished tasks (28): [archive/roadmap.md](archive/roadmap.md).

Done when: a full week of training is logged only in Gainframe, at ≤ 5 seconds per set.

- [ ] **M1-13 👤 Field week**: the owner logs every session in Gainframe for a week; problems become issues (with the copied Diagnostics entry), severe ones fixed that week.
  Verify: the week's sessions are in history; the issue list is the bug list.
- [x] **M1-30 Rest inside the set panel** (review, 2026-12-24): when the rest sheet is closed, its pill floats above the set panel and covers what lies there: at 390×844 the weight and reps of the third set, on a scrolled page the name of the next exercise. A slice of the row behind also shows between the panel and the tab bar. The countdown moves into the panel's first line, between "杠铃深蹲 · 组 2/3" and the set-type button, with the same states: the ring and the time, the accent when the rest is over, a tap to reopen the sheet or to stop the cue. Where the line is too narrow in English at 360 px, the set-type button gives way first. The panel stands on the page's ground, as the add-food dock does (`.screen-dock-band`), so no row shows below it. "Rest timer" in [design/workout.md](design/workout.md) changes with it.
  Verify: an e2e test finds nothing drawn over the set table during a rest and no row between the panel and the tab bar, on every device; `rest-timer.spec.ts` passes; screenshots of a rest running and over at 390×844 and 375×667, light and dark, in both languages.
  Built 2026-12-24 in PR `m1/30-rest-in-panel`: `RestCountdown` (`rest-timer.tsx`) in the set panel and in the finish prompt, both on `.screen-dock-band`; `.dock-panel` lost its shadow, since nothing shows behind it now. Changed: the set-type button turns into ⋯ in every rest, not only where the line is narrow, so the line does not change with the length of a name.
- [x] **M1-31 Today knows the workout is done** (review, 2026-12-24): right after "全身 A" is finished, Today and the Workout tab offer "全身 B" with the accent button, as if nothing had been done; only the protein card's heading names the workout. On a day with a finished workout Today's row says so ("全身 A 练完了 · 15 组", opening that workout) and names the next day in its second line; the Workout tab's card keeps the next day with a quiet button. A workout cut short (M1-25) keeps today's offer to repeat the day. The summary repeats "估算 1RM 到 106.9 kg，就超过 5% 的力量举选手" under each big lift after every workout, which tells a beginner the same discouraging thing three times a week: show the standing there only when the workout raised it to a new step. The "训练联动" tag beside the protein heading goes, since the heading already says it.
  Verify: e2e: after a full workout Today names it and nothing on Today or the Workout tab offers a workout in the accent colour; after one cut short the same day is offered; an extra workout still starts in two taps; the next morning the usual row is back; the summary of a workout without a new step has no standing line.
  Built 2026-12-24 in PR `m1/31-today-done`: `doneOn` picks the day's workout and `raisedStanding` compares the standing with and without the workout. A step is a percentile of the norms table (5, 10, 20 and so on). Added: the date is read again when the app returns to the foreground, or the row would still say "done" the next morning in an app left open.

## M2 Accounts and sync (weeks 6–7)

Finished tasks (11): [archive/roadmap.md](archive/roadmap.md).

- [x] **M2-12 True words about the backup** (review, 2026-12-24): signed in, "数据和备份" always says "记录已备份在账号里" (`export-data.tsx` checks only that there is a session), also while a backup is failing and changes wait. With the sample loaded, "只清空这台手机" says the records are backed up and will be downloaded again, while Today says the sample is not backed up. Clearing is already safe for real records, because it counts the changes that wait (`clear-data.tsx`); only the words are wrong. Both texts read the backup's state: backed up, N changes waiting (with the way to back up now), never backed up, or sample data.
  Verify: unit or e2e cases for the four states, in both languages; the sample never reads as backed up.
  Built 2026-12-24 in PR `m2/12-backup-words`: `backupStanding` (`sync/view.ts`) reads the sample mark, the session, the changes waiting and the last finished backup, and both cards word themselves from it. "Never backed up" means no backup has finished on this phone since sign-in. With an expired session or an outdated app, the button under waiting changes signs in or updates instead of "先备份".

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

## M4 Goals, body weight and trends (weeks 11–12)

Finished tasks (19): [archive/roadmap.md](archive/roadmap.md).

- [x] **M4-20 A stalled lift is seen** (review, 2026-12-24): on the sample the bench press has been flat for four weeks, and the advice for it, with its one-tap change to the plan, is ready on the exercise's page. Nothing leads there: the strength card on Progress lists the three most trained lifts, all of them rising, the bench is seventh behind "全部练过的动作（12）", and Today does not mention it. The last weekly report does, and points to "the plateau card" without a link. In the strength card a stalled lift comes first, with its "4 周没涨". On Today it joins the line of suggestions, one at a time and after low volume: the lift, the weeks and the advice in one sentence, a button that opens the exercise's page, and a way to put it away until the next plateau of that lift. The rule stays `plateauVerdict`; when the low-volume card already asks for sets for the same muscle, it speaks for both (Usability rule 9).
  Verify: unit tests of the order and of the choice between the suggestions; e2e on the sample: the stalled bench is on Progress without a tap, and Today reaches its advice in one; a log without a plateau shows no change; the awkward log passes.
- [x] **M4-21 Close to the protein target counts** (review, 2026-12-24): a finished day of 112 g against a 115 g target is grey and "missed", though the target is itself an estimate, a logged meal is less exact than 3 g, and the energy verdict on the same page already allows a margin. On the sample all five missed days of the last fourteen are at 97% or more. A finished day counts from 95% of the target (`domainConfig`; at the usual 1.8 g/kg that is 1.7 g/kg, inside the 1.6 to 2.2 g/kg range the target comes from). Today's figure still counts down to the full target. One rule, read by every reader: the protein card and page, the consistency grid, the facts, the weekly report's days, the plateau analysis and the coach's nutrition tool. bw can change the share, or set it back to 100%.
  Verify: unit tests at, below and above the share; a test that the device and the server count the same days on the same log; the PR states the days on target of the sample before and after.
  Built 2026-12-24 in PR `m4/21-near-protein-target`: `proteinReached` behind `proteinMet`, `proteinPace` and the average's verdict, so an average within the share reads "平均达标" too. Added: the photo confirm screen uses it for a past day, today's cell in the consistency grid keeps the full target as Today does, and the protein page's note names the share.
- [x] **M4-22 The target range on a long chart** (review, 2026-12-24): the range on the weight chart starts at the first weigh-in shown and widens to today, so over a long span it decides the scale: with two years of log around 64 kg it reaches 96 kg and the weight is a flat line at the bottom. It is also drawn for today's phase over the whole span, so changing from bulk to cut redraws the past as if it had been a cut. On "从第一天起" today's dot is judged against that range, and can read as short while the weight page says "在目标范围" (Usability rule 9). The range covers the recent weeks that the verdict judges, the scale follows the weights, and both pages use the weight page's verdict for the dot.
  Verify: unit tests of the range for 8, 26 and 104 weeks and after a change of phase; screenshots of "全部" and "从第一天起" with the sample and with two years of log; the two pages never disagree on the awkward log.
  Built 2026-12-24 in PR `m4/22-target-range`: `targetRange` takes the visible 7-day averages and covers the four weeks before the latest weigh-in, on all three charts. Changed: four weeks, not the two that the verdict compares, because on the 12-week chart a range of that length is thinner than the latest point and hidden by it.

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

Finished tasks (21): [archive/roadmap.md](archive/roadmap.md).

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
- [x] **M7-26 One kind of button** (review, 2026-12-24; no change in behaviour): the class names of the main button are written out at about 40 places, and have drifted: a rounded bar in the workout, plan and settings areas, a pill in the food, weight and progress areas; accent for "开始" and "记下", black for "结束", "完成", "保存" and signing in. The Workout tab and the Food tab show both shapes one tap apart. One `Button` in `src/ui` with four kinds (main, second, quiet, delete) and two sizes, both at least 44 px high, takes their place; the shape and when each kind is used are written under "Selection controls" in [design-system.md](design-system.md), and `/dev/kitchen-sink` shows them. Recommended: the pill, which the tab bar, the chips and the steppers already have; accent for the one main action of a screen or sheet, and black for none. bw may prefer the bar. Split the pull request by area if it passes 400 lines.
  Verify: a lint rule or test fails on `bg-accent` with `text-accent-ink` on a `Pressable` outside `src/ui`; screenshots of one page of each area before and after, light and dark; no e2e test changes.
  Built 2026-12-24 in PR `m7/26-one-button`: `src/ui/button.tsx`, used at about 145 places, and "Buttons" in [design-system.md](design-system.md). Beyond the main button's shape and colour, five became `second`, because their screen has another main action: the intro on the sample's offer, the app update, the energy target suggestion, "先备份" on the data page and the answers to a text estimate's questions. The small buttons are 44 px high, 42 before.
- [x] **M7-27 One page layout** (review, 2026-12-24): measured on 23 pages at 390 px. The heading of a group of cards is 13 px in weight 500 on some pages and 600 on others, and 4 px further in on "从第一天起" and "它对你的了解". A page's explaining line is a label or body text, right under the title or 28 px below it. Cards of one list stand 8, 12 or 20 px apart. The rule of 44 px for tap targets is broken by the back link (34 px high), the chips (36), "修改每日目标" (34) and the food rows' amount button (39). Two rows in sheets ("帮我算", "加体脂率、骨骼肌量") are white on white, so their text only looks misplaced by 16 px. Write the few rules in [design-system.md](design-system.md) (title, line under it, group heading, gaps), put the heading and the line in shared components, and give small controls a 44 px target without making them look larger.
  Verify: an e2e test over `e2e/pages.ts` fails on a control under 44×44 px (chart bars and text links in a sentence aside) and on a group heading with another size or indent; screenshots of six pages before and after.
  Built 2026-12-24 in PR `m7/27-one-page-layout`: `PageHeader` and `Group` in `src/ui`, the `tap-area` utility, "Page layout" in [design-system.md](design-system.md) and `e2e/page-layout.spec.ts`. The explaining line is a label right under the title, cards of one list stand 8 px apart and everything else 20. The number fields of the steppers, the plan's name fields, the "⋯" and "ⓘ" buttons were under 44 px too. In the sheets, the target calculator's and the plan template's cards had the same white on white and lost their side padding.
- [x] **M7-28 Small faults from the in-depth review** (review, 2026-12-24): each seen on a screenshot.
  - "当前" beside a long plan name is squeezed into a two-line circle, and the start button's text touches its edges with a long day name.
  - A long food name fills the whole "常吃" strip as one chip.
  - The plan day's "⋯" stands 5 px higher than the pencil beside it; at 360 px the plan's title is cut in English ("Beginner full body A/").
  - After a failed text estimate two main buttons, "重新估算" and "重试", do the same thing.
  - Energy reads "kcal" on the pages and "千卡" in the sheets; a record is "PR" and "Record" in English.
  - "个人资料和目标" in Settings opens a sheet called "每日目标", where the personal details are one more tap away.
  - The add-food buttons float in the middle of the screen while the list is short, instead of staying above the tab bar; "记今天体重" is the last thing on the 1,900 px long weight page.
  - An empty log shows a full page of zeros on "训练量", and "训练历史" has no button to start a workout (Usability rule 4).
  - The comparison with powerlifters sets its unit in the figure's own size.
  - The phone at the top of `/about` still shows the Workout tab of an earlier version ("157 个内置动作").
  - On a wide screen the left column of Progress ends half-way down the right one; "饮食" fits under "身体".
  Verify: a screenshot of each before and after; `english.spec.ts` covers the plan's title.
  Built 2026-12-24 in PR `m7/28-small-faults`: nine faults fixed. Two needed no change: the weigh-in button is docked above the tab bar already (the review's tall screenshots showed it at the page's end, L-126), and M7-27 had recorded the phone clip of `/about` again. Words: energy is "kcal" everywhere, a record is "PR" in English, and the Settings row is named "每日目标 / Daily targets" like the sheet it opens.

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
