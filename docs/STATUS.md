# Status

The handover note between sessions: where the project is now, what waits on bw, and what was noticed but not done. It is not a changelog. What each task built is in its PR and its ROADMAP entry; where code lives is in `docs/architecture.md`. Keep this file under 100 lines: replace the "Now" section at the end of each task instead of appending to it.

- **Milestone:** M4 Goals, body weight and trends is done (retro 2026-12-03, `docs/LESSONS.md`); M5 Insights is next. M2 and M3 are built and wait only on bw's device checks below.
- **Current task:** M5 retro. M5-07 Report eval is built: `pnpm eval:summary` writes the weekly report of nine fixed weeks (`apps/api/evals/summary/cases.ts`) through the API's pipeline and fails a run whose text has an unknown reference, a number outside a reference (also as a word), a unit repeated after a reference or misses the week's main point; its first real run waits on bw (below). M5-06 Weekly report is done: on Monday at 08:00 Malaysia time the jobs function stores each user's last week (`weekly_summaries`, sync version 14), has the model write it up for members of `ai`, pushes "上周总结", and Today's first card shows it until its × hides it for the week.
- **Last updated:** 2026-12-05

## Now

State on 2026-12-03, after the M4 retro. What each task built is in its PR and ROADMAP entry.

- **M0, M1 (except M1-13 and M1-14), M2 and M4** are merged. The app works offline, with optional sign-in (email or Google, ADR-0007) and backup through `/api/sync/push` and `/api/sync/pull` (ADR-0003). Prod deploys automatically after dev (ADR-0009).
- **M1-13** ended on 2026-11-22 by bw's choice: problems found in daily use are fixed as they come up; the field week checklist below stays as the open iPhone checks. **M1-14** (timed and cardio logging) is still to do.
- **M3**: M3-01, M3-02, M3-04, M3-11, M3-12 and M3-13 are done. M3-03, M3-05, M3-06 and M3-10 are built and ticked after bw logs real meals. M3-08 `pnpm eval:vision` is built; its first real run waits on the M3-09 photos. AI calls go to Anthropic's API (ADR-0008), only for the Cognito group `ai`.
- **M4** added the Progress pages and charts, goals and weigh-ins, and the smart rules bw chose on 2026-12-01 (weight steps, progression prefill, energy calibration, log again, plateau verdict, protein after a hard session; Usability rule 8 in `docs/design-system.md`), then the Today energy gauge and the wide layout.
- **M5-01** added Web Push (ADR-0010): the Settings card, the service worker's push handler, and `notifyUser` on the server for the later M5 tasks; the profile now carries the device's time zone (sync version 11).
- **M5-02** added the lock-screen rest alert (ADR-0011): the workout sends each rest's end to `PUT /api/notifications/rest`, and a job in the new jobs function pushes "休息结束" with the next set on that second. EventBridge Scheduler moved to M5-03.
- **M5-04** finished the plateau rules on the device: the suggestion averages the primary muscle's sets over the plateau's span, and a bodyweight exercise without added load is judged by its most reps, with "add load or a harder variant" instead of a lighter weight. The weight half reuses `energyCalibration` (M4-11); M5-05 builds the snapshot with each group's weekly sets and zone.
- **M5-05** added the plateau analysis: the model only words a snapshot code computed, and every number in its text is a `{fact}` reference that code fills in ("Prompts" in `docs/ai.md`).
- **M5-07** added `pnpm eval:summary` ("Evals" in `docs/ai.md`); the eval pipeline helper (`evals/eval-ai.ts`) and the price table (`evals/prices.ts`) are shared by both evals, and M6-05's `eval:coach` can reuse them.
- **M5-06** added the weekly report: `weeklySnapshot` computes the facts on the server with the device's functions (`loadRules` moved to `packages/shared`), the model words them with `{fact}` references (prompt weekly v1, not yet run against a real model), and a user outside `ai` gets the figures alone.
- **M5-03** added the nudge rules: the evening protein push from a scheduled job every 30 minutes, and on Today a card for a muscle group trained directly in the last four weeks that stayed under 5 sets two weeks running; its × hides it until Monday through a synced `dismissals` row.
- **M5** was checked against the code at the retro: its ROADMAP section now names the user time zone, the AI allow-list for scheduled jobs and the scheduler module that the server jobs need.
- **Thread rules**: one project thread per small task, with a short handoff once the context grows ("Project threads" in `docs/working-with-claude.md`).

## Field week checklist (pending iPhone checks)

Checks that earlier PRs left for bw on the iPhone. Each one is part of M1-13; a failure becomes an issue.

- Home-screen install: opens full screen with the splash screen, status bar matches the background, opens in airplane mode.
- Tabs: switching is smooth in light and dark, with Reduce Motion on and off; English shows no Chinese.
- Library: search, muscle filters, new and edit sheet with the keyboard up, detail sheet with cues and the muscle map.
- Workout: a set logged one-handed in 5 s or less; the stepper's typed digits replace the value instead of being appended (see Follow-ups).
- Plans: make a plan, start its next day from the Workout tab, finish, see the following day offered; add an exercise from its detail.
- Screen on: during a workout the screen stays on on every tab (Today, Food), and stops staying on after the workout ends (L-064).
- Rest timer: the cue and the blue pill on screen; the overdue rest after locking the phone or opening another app and coming back now beeps once (L-037); the cue still plays after switching away and back earlier in the workout (L-038).
- Supersets: link two exercises in a workout and in a plan; the superset sheet opens to set rounds and rest; the rest opens only after the last exercise of each round; "加一轮" adds a set to each exercise.
- Finish: the plates and the "新纪录" tag feel right; the rest sheet's wait after a celebration is not annoying.
- History: the swipe to delete does not fight vertical scrolling; editing a past set updates its figures.
- Design review: the workout header and finish prompt, the Workout and Today tabs, the summary's comparison with last time, the compact history, the rest sheet's next set, the plan editor's pencil and day menu, and the library's best sets all read well and nothing is cut off.
- Plateau (M5-04): a stalled lift's card names the weeks since its best and the muscle's sets a week in them; a bodyweight exercise stuck at its most reps suggests added load or a harder variant.
- M4 smart rules: a full rep range prefills one step heavier with its reason line; the energy target card, "再记一次" and "跟昨天早餐一样？", the amber plateau verdict and the evening protein line read well and are right for real data.
- Settings: Diagnostics shows errors and copies a report; the export saves to Files; "A new version is ready" appears after a deploy and updates.

## Blocked on bw

- Lock-screen notifications (M5-01): on the iPhone, open the prod app from the Home Screen, signed in; Settings → 锁屏通知 → turn on → Allow → 发一条测试通知, then lock the phone and check the notification arrives and a tap opens Settings.
- Evening protein nudge (M5-03): on a day with at least 12 working sets and more than a quarter of the protein target still to eat, with notifications on, check that one "睡前把蛋白补上" notification arrives between 18:00 and 21:00 and a tap opens Today. Open Settings once first, so the device registers its language.
- Low-volume card (M5-03): when a muscle group you trained in the last four weeks gets under 5 sets two weeks running, check that Today shows "训练量提醒" under the workout row, that "找…动作" opens that group's exercises with a working back link, and that the × hides it on the iPhone and on another signed-in device until Monday.
- Plateau analysis (M5-05): signed in to prod as a member of `ai`, with notifications on, finish a workout in which a lift stays under its best of three or more weeks ago (third workout since); check that "<动作> N 周没涨" arrives, a tap opens that exercise's page, and its plateau card shows "AI 为什么停滞" with numbers that match the card.
- Weekly report (M5-06): on Monday after 08:00, signed in to prod with notifications on, check that "上周总结" arrives, a tap opens Today, the card's figures match last week (workouts, days on target, weight change), its text reads naturally in Chinese, and the × hides it on every signed-in device until next Monday. A missed run can be repeated with `{ "job": "weekly" }` on the jobs function.
- Report eval (M5-07), about $0.03: in PowerShell, `cd C:\dev\gainframe`, `git checkout main`, `git pull`, `aws login --profile gainframe`, `$env:ANTHROPIC_API_KEY = aws ssm get-parameter --name /gainframe/dev/anthropic-api-key --with-decryption --query Parameter.Value --output text --profile gainframe`, then `pnpm eval:summary --out C:\eval\summary-report.md`. Send the report file (it holds only made-up figures); a failing run there decides whether weekly prompt v2 is needed, and a pass ticks M5-07.
- Rest alert (M5-02): with notifications on, complete a set, lock the phone, and check "休息结束" with the next set arrives within about a second of the rest's end and a tap opens the workout; then check that +15 s moves it and "开始下一组" before the end cancels it; and that no notification arrives when the rest ends with the workout open on screen, while one still arrives on the Today tab.

- Move the dev records to prod: on dev, Settings → Diagnostics → Export all data; on prod (signed in), Settings → Diagnostics → Import from a file (M2-11). Also check that the iPhone's file picker shows the exported JSON.
- Install the prod app on the iPhone (Safari, the prod URL from the Deploy run's Apply step, Share → Add to Home Screen) and add your account to prod's Cognito group `ai` to use AI there.
- Copy `m01.jpg` and `labels.json` from the project's `eval-meals` folder into `C:\eval\meals` (merge the case into an existing `labels.json`).
- Log a real meal by photo, by a sentence and by a photo taken in airplane mode on dev (ticks M3-03, M3-05, M3-06, M3-10).
- If not done yet: add your account to the Cognito group `ai` (User pool, Groups, `ai`, Add user) and sign out and in once (M3-13); subscribe an email to each alarm topic (M2-08, `docs/debugging.md`).
- The black flash when returning to the app: in light mode, is the flash white (an iOS limit, no change) or black (an app cause)?
- Settings → Code security: enable Dependabot alerts and Dependabot security updates.

## Follow-ups (noticed, not in scope yet)

- Plateau analysis prompt v1 (M5-05) has no eval: its text uses the same `{fact}` references, so `pnpm eval:summary` could take fixed plateau snapshots with the same checks (`evals/summary/checks.ts`, which reads only facts and text).
- The rest sheet's hint after a rest that ended while the app was away (`restAwayHint`) still says no reminder comes while the phone is locked. Once bw has seen the M5-02 alert, reword it for a device with notifications on, or hide it there.
- `protein.spec.ts`, `strength-chart.spec.ts` and `weight-chart.spec.ts` each keep their own copy of the IndexedDB seeding helpers that `e2e/seed.ts` now holds (PR `m3/smarter-fill-suggestions`); move them to it.
- `superset.spec.ts` "a set of a later round asks before it is completed" failed once on CI's iPhone SE (WebKit) and passed on the re-run (PR `m4/07-protein`, 2026-11-28): the options sheet was still open after its close button was tapped. It failed again on main's CI for PR #263 on CI's iPhone 17 (2026-12-04, element not found), which skipped that commit's deploy. A fail-then-pass is a defect: log the sheet's open and close events around that tap and measure before changing anything (L-023).
- The add-food page keeps chips for the meal type (`ChoiceGroup chips`). With the taller segmented control, CI's iPhone SE (WebKit) test "a search finds a food table entry, and one tap adds its serving" failed twice: the tap on "记入…" left the page on /food/add. Suspected, not measured (L-023): the page is taller, so the dock is pinned, and when the search field loses focus the tab bar returns and the dock jumps up between press and release. Measure in WebKit (per-frame position of the dock around the tap); if confirmed, fix the dock so it does not move on blur, then switch the page to segments.
- AI accuracy (2026-12-03): vision v4 (entry name checked against its number, cooking and economy rice rules, L-061) is served before an eval run, like v3. The first `pnpm eval:vision` run compares v4 with v3 and v2 (`--prompts 2,3,4 --split all`) on case `m01-chap-fan` and the M3-09 photos, re-measures v4's tokens with the counting endpoint (about 1,300 characters longer than v3), and chooses the image size. Text-meal v4 (v3's same-dish rule, L-062, plus Chinese names in the table lines and local food first, L-063) is served before it too; the run re-measures its tokens (the Chinese names add about 20,700 characters); it names entries by number like v3, so give it v4's name check if the eval shows number slips.
- Seven foods appear twice under the same name from two sources with different figures (Langsat, Salak, Mysore pak, Idli, Beef burger, Coleslaw, Samosa); the SG FoodID curation meant to leave out foods MyFCD already has. Decide per pair which to keep.
- Weight chart reading in WebKit: each new reading takes 25 to 60 ms in CI WebKit (L-056, measured in draft PR #213). Find the cause (next: the header text that changes on each reading), then set `P95_FRAME_MS` in `e2e/weight-chart.spec.ts` back to 34 ms and drag only over days with data. Check on the iPhone that reading the chart feels smooth.
- The "和饮食对一下" card's causes "or the daily target may need raising" and "consider lowering the daily energy target" now sit under the energy target card (M4-11), which makes the same point with a figure and a button. Decide whether the food check keeps them once bw has seen both together.
- The "和饮食对一下" card writes its causes for gaining only; maintain and cut show the energy and protein lines without a cause.
- The first AI call after the dev database had been idle failed in `ai_usage.reserve` with "Failed query" (Lambda request c9a791c8, 2026-11-27); the same call a minute later succeeded. Probably a connection dropped while Neon's compute was suspended. Measure first (log the pg error's `code` and `cause`, which Drizzle's wrapper hides), then decide on a retry for connection errors in `createPool` or the AI pipeline (L-023).
- Weight steps (M4-09) are only defaults until set by hand. A rule could infer a step from the logged weights (dumbbell weights all on a 2.5 kg grid and off the 2 kg one) and offer it on the setting page; decide after M4-10 shows how often the step matters.
- A kept photo confirmed on a later day says "记入后今天蛋白质…" with the figures of the photo's day; the line should name that day.
- Photo confirm screen (M3-06), left out of the first version: the "+ Add food" row (the manual screen would need the estimate kept across pages), the line on a row that used a remembered correction (the endpoint does not say which corrections it applied), and the Undo toast on the Food tab after saving.
- Stepper typing (`src/ui/stepper.tsx`) selects the value on focus, but in WebKit the tap that focused the field may clear that selection, so typed digits are appended ("8" then "5" gives "85"). Check on the iPhone during M1-13 and fix in the stepper if confirmed.
- A day's estimated length (`estimateDayS`) counts a rest after every set of a superset member, although a superset rests only after each round, so a day with supersets is estimated too long.
- Wide layout (M4-05): from 768 to 1023 px (an iPad in portrait) the phone layout stretches to the full width. If reviewers use tablets in portrait, cap the one-column pages at `--measure` there too.
- Plan days keep the order they were added in; exercises can be reordered, days cannot yet.
- The spacing scale has no 44 px step, so a 44 px tap target comes from padding (`py-12` around 15 px text). Consider a `--tap` size token when a third component needs one.
- `theme-color` and the splash screens follow the system colour scheme, not a theme forced with `data-theme`; revisit if Settings adds a theme switch.
- TypeScript is pinned to 6.0 because `typescript-eslint` 8.74 supports `<6.1`; move to TypeScript 7 once it does.
- `eslint-config-next` bundles plugins whose peer ranges stop at ESLint 9, so `pnpm install` prints a peer warning; lint runs clean. Re-check on each Next upgrade.
- The health response shape is declared in `apps/api`, not as a schema in `packages/shared`; move it there when the web app first consumes an API response.
- The two search fields (library page, exercise picker) repeat the same input markup with different backgrounds. Extract a `SearchField` in `src/ui` if a third one appears (M3-02 frequent foods).
- The dev site and function URLs appear in the dev deploy's public Actions logs (Terraform outputs). Nothing secret; `/api/health` no longer queries the database, and every other API route will require a token (M2-03).
