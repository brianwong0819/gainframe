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

### L-166 · 2026-12-30 · pwa · A read iOS interrupted showed the error screen and raised the alarm
- **What happened:** the prod alarm `error-lines` fired. The log held one client error from `/food` on the iPhone: "Attempt to open a cursor in database without an in-progress transaction".
- **Root cause:** most likely iOS suspending the app in the middle of a read, which aborts the transaction (WebKit bug 202705, open); the log does not say whether the app was in the background. `useLiveSource` treated every failed read as final, although a new transaction would have worked.
- **Fix:** PR `m7/98-read-again`: an interrupted read runs once more. A second interruption in a row and any other failure still reach the error screen and the alarm.
- **Prevention:** `live-source.test.ts` and `e2e/interrupted-read.spec.ts`; the rule under "React" in `docs/conventions.md`.
- **Status:** guarded

### L-165 · 2026-12-29 · ci · A chart test compared a colour with an empty string
- **What happened:** the weight chart test of M4-22 failed once in two runs of main and passed on the retry (issue #550), then failed twice in a third run, which stopped the deployment.
- **Root cause:** the CI log shows `Expected: ""`. The test read the latest dot's fill on the weight page at once, while the chart was being drawn again, and an element off the page has no computed style. Only the second read, on the next page, was retried.
- **Fix:** the first read is retried until it holds a colour.
- **Prevention:** the rule "a style read with `evaluate` is retried until it is not empty" in the e2e rules of `docs/conventions.md`.
- **Status:** documented

### L-164 · 2026-12-29 · ui · The coach's field took text before the page knew who may ask
- **What happened:** in M6-09 the request for AI replaces the coach's field, so the field lost its `disabled` for users without access. The static page then offered an open field that vanished with what had been typed. CI's `first-tap.spec.ts` found it, and `line-breaks.spec.ts` a separator without its no-break space in a new button.
- **Root cause:** the state "access not read yet", which is what the export prerenders, was treated like "allowed". The local run before the push left out `first-tap.spec.ts`.
- **Fix:** PR `m6/09-ai-access-screens`: the field stays disabled until access is known; the button has no separator.
- **Prevention:** both specs guard it. Rule under "React" in `docs/conventions.md`: a control that depends on a device read is disabled in the prerendered page.
- **Status:** guarded

### L-163 · 2026-12-29 · auth · AI turned on again did not work, although turning it off had
- **What happened:** on the iPhone, bw saw the admin page's AI switch take effect at once when turned off, and not at all when turned on again a few minutes later.
- **Root cause:** the API and the app read the group from the access token, which lasts an hour. Whether a change shows at once depends on when the token happens to be renewed, so the two directions looked different. "Within an hour" was written down as a property of the token, and nobody asked whether a switch may behave like that.
- **Fix:** PR `m6/08-ai-access-server`: each AI request asks the user pool; the app reads its access when it opens (M6-09).
- **Prevention:** `ai-access.int.test.ts` changes the group under one token and expects both directions at once. `requireUser` no longer reads the groups, so no route can depend on them.
- **Status:** guarded

### L-162 · 2026-12-29 · pwa · The admin icon still opened the app after its manifest was fixed
- **What happened:** with a manifest, name and icon of its own, the icon added from `/admin` still opened Today.
- **Root cause:** not known inside iOS. The design left it to iOS to keep two installed apps on one origin apart, which web.dev advises against, and the M2-21 tests read the manifest, not what an icon opens.
- **Fix:** PR `m2/23-admin-address`: the page has its own address, where every page address leads to it (ADR-0014).
- **Prevention:** `src/app/routes.test.ts` and the deploy's smoke test check it. Rule under "React" in `docs/conventions.md`: a second installed app gets its own origin.
- **Status:** guarded

### L-161 · 2026-12-29 · pwa · A new admin page was served from the old release
- **What happened:** after M2-21 was live, bw had to close every Safari tab and open `/admin` again to be sure of getting it.
- **Root cause:** the service worker precached the page with the rest of the export, and a new release waits until every window of the old one is closed. That suits the app; a page used online only, and just after a release, gains nothing from it. The M2-21 tests block service workers, so none of them met a phone that already held the app.
- **Fix:** PR `m2/22-admin-always-current`: the precache leaves the admin page out.
- **Prevention:** `e2e/admin-current.spec.ts`. A change that must reach the owner's phone is checked with the previous release's worker in control.
- **Status:** guarded

### L-160 · 2026-12-29 · pwa · The icon of the admin page opened the app
- **What happened:** bw added `/admin` to the iPhone's home screen, and the icon opened an empty Today page under the app's own name and icon.
- **Root cause:** every page inherits the root layout's manifest, whose `start_url` is `/`. The page was built as one more page of the app, and nobody asked how the owner would open it each day.
- **Fix:** PR `m2/21-admin-apart`: a manifest, name and icon of its own.
- **Prevention:** `e2e/admin.spec.ts` checks what each of the two manifests opens. Rule under "React" in `docs/conventions.md`: a page that is opened by itself sets its own manifest.
- **Status:** guarded

### L-159 · 2026-12-29 · ci · A layout test failed only in the evening
- **What happened:** `e2e/english-rows.spec.ts` found no foods for the protein gap in any run after about 20:40 UTC, on code it has nothing to do with. Noticed in a local run for M2-20.
- **Root cause:** the sample logs today's meals up to the current time, so late in the day the target is met and the card has no gap. The rule of L-138 (fix the clock) was not applied: the spec does not look as if it depended on the time.
- **Fix:** PR `m2/19-admin-routes`, since the failure held up its checks: the spec runs at noon.
- **Prevention:** `docs/conventions.md` now names today's meals of the sample among what depends on the time of day.
- **Status:** documented

### L-158 · 2026-12-29 · auth · A user ID that looks like a UUID was refused as one
- **What happened:** the review of the admin routes (M2-19) found that `z.uuid()` refuses many Cognito `sub` values. Changing such an account would have answered 400, and one of them in the list would have failed the whole page. Every test passed.
- **Root cause:** `z.uuid()` checks the version and variant digits of RFC 9562, which Cognito's `sub` does not keep to. The tests made their IDs with `randomUUID()`, which does.
- **Fix:** PR `m2/19-admin-routes`: `z.guid()`, which checks the shape only.
- **Prevention:** the integration test gives its users IDs shaped like Cognito's. Rule under "TypeScript" in `docs/conventions.md`.
- **Status:** guarded

### L-157 · 2026-12-29 · motion · What opened in place stayed clipped for good
- **What happened:** the review after the five reviews found that a list opened by `<Unfold>` keeps `overflow: hidden`, which cuts off the focus ring of its rows. The code says it is clipped only on the way (M7-70).
- **Root cause:** Motion 15.0.3 gives a value named only in `transitionEnd` its place without writing it to the element; the next render of the parent writes it, if there is one. The comment described the intent, and no test read the style at rest.
- **Fix:** PR `m7/96-review-faults`: `overflow` stands in the target as well, in `<Unfold>` and in the cells of `<RollingNumber>`.
- **Prevention:** `e2e/unfold.spec.ts` checks that nothing is clipped once a row has opened. Rule under "Motion" in `docs/design-system.md`.
- **Status:** guarded

### L-156 · 2026-12-29 · motion · A list that opened stood at no height for one frame
- **What happened:** main failed on two iPhones after days of single flaky runs (issue #542): the rows of the weigh-in list were "covered", or their text was empty. The pull requests passed, because they run two other devices.
- **Root cause:** with Reduce Motion, `<Unfold>` (M7-70) changed the height without a transition, but still started from zero, so the rows were in the page one frame before they could be reached. A test that read them at once met that frame on a slow machine.
- **Fix:** PR `m7/85-wait-unfold`: with Reduce Motion the content has its height from the start.
- **Prevention:** `e2e/unfold.spec.ts` measures the height in the same task as the tap, so it does not depend on the machine's speed.
- **Status:** guarded

### L-155 · 2026-12-28 · ci · Frequent merges stopped every deploy
- **What happened:** pull requests were merged every few minutes for more than an hour (16 commits from 16:30 to 17:41 UTC), and none of them reached prod. Each merge cancelled the CI run of the commit before it.
- **Root cause:** a run on main takes about 15 minutes and was cancelled by the next push, as on a pull request. The deploy also skipped a commit that was no longer main's tip (L-022), so a run that finished would not have deployed either.
- **Fix:** PR `m7/57-finish-main-runs`: on main a running CI finishes and the newest commit waits. A commit deploys unless a newer one has passed CI.
- **Prevention:** both rules are in the workflows.
- **Status:** guarded

### L-154 · 2026-12-28 · ai · A reason in the prompt came back with its meaning reversed
- **What happened:** the eval of weekly prompt v3 passed 34 of 36. One failure called back volume low in English without its sets, one wrote 训练增至 4 次训练, and a run that passed told a user whose waist grew fast that this is "close to what training alone would give"; the facts said "without training". It was found by reading the report.
- **Root cause:** the prompt gave the model the rule's reasoning ("about as much as it does without training"), which the text does not need and a small model can turn round. The new rule "name the lowest group" pointed at biceps, while the eval week is about the back.
- **Fix:** PR #513: the prompt says only what the verdict means, the low groups come as a list worked out by code, and `fillFacts` drops the noun after up to three words.
- **Prevention:** the eval weeks with a verdict fail a text that speaks of not training or of training alone; tests hold the other two. Rule in "Prompts" in `docs/ai.md`: a prompt gives the conclusion, not the derivation. Read the sample texts of a run, also those that passed.
- **Status:** guarded; the rerun of the four weeks whose prompt changed passed 11 of 12, with no reversed meaning in the texts read. Its one failure, "4 days of the days you trained", is now mended by `fillFacts`

### L-153 · 2026-12-28 · ui · Two-column pages lost their width on laptops
- **What happened:** a layout review at 1440 px found Today, Progress and Food at 640 px instead of 1040, with columns narrower than a phone's.
- **Root cause:** the width hung on `main:has(> .wide-columns)`. When `SettleGate` was put around the columns (M7-35, M7-38) they were no longer direct children, and the rule matched nothing. The test only checked that a page is not wider than 1040 px.
- **Fix:** PR `m7/80-wide-pages`: the page's `<main>` takes `wide-page`.
- **Prevention:** `e2e/wide-layout.spec.ts` checks the exact width of the wide pages and an upper limit of 640 px on the others.
- **Status:** guarded

### L-152 · 2026-12-28 · sync · Every batch of a first backup read the whole queue again
- **What happened:** a review measured the backup of a long log: 12,000 queued rows took 28.9 s of device time in 60 batches, and the time grew with the square of the queue (M7-50).
- **Root cause:** the rule against walking a whole table row by row (L-092) was applied to screens only. The sync code was tested with a few rows, where a cursor over the outbox costs nothing.
- **Fix:** PR `m7/50-long-queue`: a batch reads the outbox a part at a time, and rows are read and written per table in one request.
- **Prevention:** `sync.test.ts` counts the outbox entries read for one batch of a long queue.
- **Status:** guarded

### L-151 · 2026-12-28 · infra · A rest sent twice kept two jobs waiting
- **What happened:** a security review found that `PUT /api/notifications/rest` with an end already stored started another waiting job, and all of them waited until the end (M7-49).
- **Root cause:** ADR-0011 states that a user has one waiting job, but a job recognised its row by the rest's end alone, which two requests can share. The tests moved the end and never repeated it.
- **Fix:** PR `m7/49-security-review`: the job also holds the time its request was stored, which every request moves forward.
- **Prevention:** `rest-alarm.int.test.ts` sends the same rest again and sets it back, and expects one job to wait.
- **Status:** guarded

### L-150 · 2026-12-28 · i18n · English visitors saw the Chinese clips
- **What happened:** a review found that `/about` in English played all four clips in Chinese (M7-47).
- **Root cause:** the page is prerendered in Chinese. React changes the `src` of a `<source>` after hydration, and a `<video>` that has chosen its file ignores it. The tests checked the page's text, not the files the videos had chosen.
- **Fix:** PR `m7/47-english-clips`: the video is keyed by its file, so another language gets a new element.
- **Prevention:** `e2e/about.spec.ts` compares each clip's `currentSrc` with the language and colour scheme. It waits for that before it touches a video: CI's iPhone SE caught the new test holding the element that hydration replaces.
- **Status:** guarded

### L-149 · 2026-12-28 · tests · A new verdict word broke a test that quoted the old one
- **What happened:** CI failed on PR #508: `e2e/weigh-in.spec.ts` stores a wrong, much lower weight and expected "偏慢", which M4-27 had just replaced for a falling weight.
- **Root cause:** only the specs known to be about the verdict were run before the push; the specs were not searched for the words that changed.
- **Fix:** the spec expects the new word.
- **Prevention:** "Testing" in `docs/conventions.md`: the search of `apps/web/e2e` before a push covers changed words as well as classes.
- **Status:** documented

### L-148 · 2026-12-28 · tests · A sheet closed at once stayed open under a set clock
- **What happened:** the new test of M4-25 failed on iPhone SE in PR #502: the weigh-in was saved, but its sheet was still there five seconds later.
- **Root cause:** measured in PR #503 on CI's WebKit. `page.clock` replaces `performance.now()`, and after the walk through the pages it was five to six seconds ahead of `document.timeline`, the clock the browser's animations run on. Every fade of the sheet began that much late, the one that closes it included. A first fix, waiting until the sheet had faded in, failed 40 times out of 40, and on the Galaxy S24's Chromium too, for the same reason: the panel stood at opacity 0.001 for the whole five seconds. In the app both clocks are the same one, so no user can meet it.
- **Fix:** the test moves the date alone (`daysPass`) and leaves the clock of the animations as it is.
- **Prevention:** the rule beside `page.clock.setFixedTime` in "Tests", `docs/conventions.md`.
- **Status:** documented

### L-147 · 2026-12-28 · ci · A test that scrolls found a page shorter than the tall phones
- **What happened:** `main` failed after PR #500 on the iPhone 17 and 17 Pro Max: `back-to-place.spec.ts` could not scroll Food away from its top. Pull requests run the iPhone SE and one Android size, which passed.
- **Root cause:** the spec counted on a sample day being longer than the screen, and was run before the push on two sizes only.
- **Fix:** PR `m7/45-tall-phones`: the test gives Food a page of twice the screen's height.
- **Prevention:** "Before pushing" in `docs/conventions.md`: a new spec that scrolls or measures runs on all six sizes locally.
- **Status:** documented

### L-146 · 2026-12-28 · ci · A test found the back link of the page it had left
- **What happened:** CI's iPhone SE job failed twice on `back-link.spec.ts` in PR #500: `[data-back-link]` matched two links after going back to Settings.
- **Root cause:** since M7-45 the page being left stays in front while a page that was scrolled returns to its place, as it did for tabs. For those frames both pages are in the document. Before the push only the specs about places and steps had been run, on Chromium, where the frames are fewer.
- **Fix:** PR #500: the test waits until the held page is gone, then checks the same as before.
- **Prevention:** "Waiting, taps and gestures" in `docs/conventions.md`.
- **Status:** documented

### L-145 · 2026-12-28 · ci · A plan seeded with a fixed date stopped being the current one
- **What happened:** `main` went red on all six devices after PR #499, which changed only documents: `workout-reads.spec.ts` waited in vain for "开始「推」". Nothing was deployed from that commit.
- **Root cause:** the current plan is the one activated last. The spec seeds its plan with a fixed date, 2026-11-01, beside the sample's plan, which starts 57 days before today. On 2026-12-28 the sample's became the later one.
- **Fix:** PR #500: `putPlan` takes the time of activation, and this spec passes the present one.
- **Prevention:** "Seeds and data" in `docs/conventions.md`: a fixed date is not mixed with data that moves with today. No other spec seeds a plan beside the sample's and starts it.
- **Status:** documented

### L-144 · 2026-12-27 · ui · A sheet grew under the tap on its close button
- **What happened:** three tests of `steps-in-place.spec.ts` each failed once in CI's WebKit jobs and passed on the retry (issue #494, PR #493): the tap on 关闭 left the targets sheet open, a tab switch had a frame with the title alone, and a page read just after a switch still showed the tab before.
- **Root cause:** three, of which two were faults of the app. The targets sheet opened before its read returned and then grew by 184 px, so its close button left the place where the tap landed; the sheets for a forgotten workout and a lighter week did the same. A tab waits 1 s for its reads and then opens, but the gate around its cards counted its own second from later, so on a slow device the screen showed its title alone in between (280 ms with the reads held back). And `eachFrame` stopped 700 ms after the tap, while a slow machine rightly still showed the old screen (1.1 to 1.2 s at a sixth of the speed). The CI runs keep no timing; the match with these three is by the frames in their error messages.
- **Fix:** PR "Open sheets at their full height": `Sheet` rises once the reads of its content have returned, a gate opens with the scope around it, and `eachFrame` waits until the screen has settled.
- **Prevention:** two tests in `e2e/steps-in-place.spec.ts` that fail on the build before. "Sheets" in `docs/design-system.md` says where a sheet's reads belong. The first version of the gate change let Today's cards move while the sample loaded; `e2e/layout-shift.spec.ts` caught it before the commit, so a change to `SettleScope` runs that spec 12 times (`--repeat-each 12`).
- **Second part:** the new test for a slow tab failed once on `main` after the merge (issue #497). When the reads that mount the cards came after the tab had stopped waiting, the gate waited its own second again: the title alone for 62 frames, reproduced with those reads held for 1.2 s. PR `m7/44-late-gate`: gates in a scope that has stopped waiting open at once until its late reads are in. The test had held the reads for one length of time only; it now covers a read before and one after the limit, and looks for hidden cards instead of counting on the machine's speed. Its first run in CI failed too, for a reason of its own: it held the foods while the page's first transaction, over all tables, was still to come. That one then waited, a write queued behind it, and the profile read behind that never returned. Measured in CI's WebKit, 6 of 40 runs failed that way and 0 of 40 once the test waits for `dataLoaded` first.
- **Status:** guarded

### L-143 · 2026-12-27 · ci · A test read Today while its cards were still hidden
- **What happened:** `reachable.spec.ts` failed once on `main` and passed on the retry (issue #485): it found no way to the coach, Progress or the pages below it, all of which start from cards on Today.
- **Root cause:** `dataLoaded` called a page loaded after 150 ms without an IndexedDB transaction. A busy machine can pause that long between two reads, while `SettleGate` still hides the cards. The run's own timing is not recorded; holding React's work back by 250 ms reproduces the fault in 6 of 6 loads.
- **Fix:** M7-41, PR `m7/41-back-to-tab`: `dataLoaded` also waits until no gate is closed, which gives 0 of 6 with the same delay.
- **Prevention:** every spec that waits for a page's data uses `dataLoaded`, so all of them have the check.
- **Status:** guarded

### L-142 · 2026-12-27 · ai · The weekly report's own limits and examples made it fail
- **What happened:** with room to finish (L-139), the second run of `pnpm eval:summary` passed 4 of 27. 11 runs had no valid reply, on `en.summary` in every line seen, and the texts that passed read "72 sets sets", "7 days logged days" and 训练4 次训练.
- **Root cause:** the limit of 600 characters counted references as written. A full English summary holds about 16, whose names alone take about 250 characters, while the prompt named no limit (the same gap as L-075). The prompt's own examples wrote `{logged_days} logged days`, and it listed facts as "workouts: 4 workouts", so the model could not see the words a reference becomes. It also promised spacing in zh that the app never added. That the length was the cause is worked out from the texts: neither the log nor the report held the reason.
- **Fix:** PR "Let the weekly report read well and fit its limits": limits of 1,200 and 400 characters (plateau analysis 800 and 400; sync version 24), weekly prompt v2, and `fillFacts` leaves out a unit the sentence already says and adds the zh spacing.
- **Prevention:** a test takes an English summary with 16 references; `fillFacts` has tests for the repeats seen; the eval checks the text as the user reads it, and shows what the schema refused with the reply itself. Rule in "Prompts" in `docs/ai.md`: a limit on text with references leaves room for their names.
- **Status:** guarded; the third run, with prompt v2, passed 26 of 27, all valid on the first try

### L-141 · 2026-12-27 · ui · Every tab switch flashed an empty screen
- **What happened:** bw found that switching tabs flashes on the iPhone. The 60 fps recording showed, on each of the ten switches, 1 to 5 frames (17 to 83 ms) with the new title and nothing under it.
- **Root cause:** Next removes the old page as soon as the new one opens, and the new one shows its cards only after its reads (`SettleGate`). The gate had solved cards that push each other, and its empty frames counted as no layout shift. The walk of M7-35 filmed the tabs too, but its tests asked whether what appears moves, not whether anything is there.
- **Fix:** M7-38, PR `m7/38-tab-switch-no-blank`: the old screen stays in front until the new one has read its data.
- **Prevention:** `e2e/steps-in-place.spec.ts` switches through the tabs and finds one title with its cards in every frame; it fails on the build before.
- **Status:** guarded

### L-140 · 2026-12-27 · pwa · A lost connection was recorded as an error
- **What happened:** bw switched airplane mode during the check walk and Diagnostics listed `api /` "Load failed".
- **Root cause:** a failed `fetch` counted as expected only when `navigator.onLine` was false, and Safari can still report true when a request is lost on the way.
- **Fix:** M7-39.
- **Prevention:** the request itself raises `ConnectionError` (`apps/web/src/api/connection-error.ts`), which `reportError` leaves out; unit tests cover a lost request while the device reports being online.
- **Status:** guarded

### L-139 · 2026-12-27 · ai · The weekly report was cut off before it was written
- **What happened:** the first real run of `pnpm eval:summary` passed none of 27 runs. 26 got no valid reply, nearly all of them stopped at `max_tokens`, so the Monday report in prod has very likely had figures but no text since M5-06. The plateau analysis has the same limits and the same kind of reply, so it is likely affected too.
- **Root cause:** the limit of 2,048 tokens was chosen without a real call, and it covers the thinking as well as a text in two languages. L-075 had found the same for photo estimates, but only that feature was raised. Nobody could notice: the job logged the lost text as `warn`, and the eval report said only "invalid".
- **Fix:** PR "Give the weekly report and plateau analysis room to finish": 8,192 tokens and 60 s an attempt for both.
- **Prevention:** a report or analysis that ends without text is now an `error` line, which raises the alarm email (tests in `weekly.int.test.ts` and `plateau.int.test.ts`); the eval report names the stop reason and the most output tokens; "Models and cost" in `docs/ai.md` says how a limit is set. The proof is the next eval run by bw.
- **Status:** guarded; no reply was cut off in the two runs after the fix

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
