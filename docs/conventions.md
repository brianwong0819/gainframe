# Code conventions

Short on purpose. If a rule here is enforceable by ESLint, TypeScript or CI, it should be enforced there (M0-04) — this file explains the why.

## TypeScript

- `strict`, `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`. ESM only.
- Types are inferred from Zod schemas in `packages/shared` (`z.infer`). Do not hand-write a type that a schema already describes.
- A Cognito `sub` is checked with `z.guid()`, never `z.uuid()`: it has a UUID's shape but not always its version and variant digits. IDs the app makes are UUIDv7 (L-158).
- Prefer plain functions and plain objects. Classes only where a library expects them (Dexie).
- Errors: throw typed errors in services; `app.onError` maps them to the shared error shape `{ error: { code, message, requestId } }` (`apiErrorSchema` in `packages/shared`). Never swallow an error with an empty `catch`.
- Naming: `camelCase` values, `PascalCase` types/components, `SCREAMING_SNAKE` for true constants, `kebab-case` file names. DB columns `snake_case`; Drizzle maps them.
- Schema fields are `camelCase` (`weightKg`, `localDate`); the column names in `docs/architecture.md` are their `snake_case` database form. Optional fields are `.nullable()`, never `.optional()`, so a client always sends them ([ADR-0003](adr/0003-data-model-and-sync.md)).
- A `local_date` has the branded type `LocalDate`; outside tests it comes only from `toLocalDate`.
- A rule that needs the time of one choice (when a target was set) reads a field written with that choice, never a row's `updatedAt`, which moves with every change. Before adding a write to an existing row, search for readers of its `updatedAt` (L-060).
- A rule that averages what the user ate reads full days (`fullDays`), not every day with a meal, and its tests include partly logged days (L-082).
- A plan counts sets a workout and the volume rules count sets a week: a rule that turns one into the other divides by how often the plan is trained, and its tests include a plan trained more than once a week (L-083).
- A rule that starts to leave rows out (a workout with only warm-ups) is one shared function, used by every reader of those rows: search for the other readers first, or two places describe the same day differently (L-105).
- A source file holds at most 500 lines of code, blank lines and comments aside (ESLint's `max-lines`; tests and data tables are exempt). A file that reaches it is split by what each part owns, as the workout page (`set-selection.ts`, `set-completion.ts`, `exercise-swap.ts`, `workout-sheet.tsx`) and the workout session's writes (`src/db/workout-session-*.ts`) are; the limit is not raised.
- No barrel files (`index.ts` re-exporting everything) except the public entry of `packages/shared`.
- `packages/shared` declares `"sideEffects": false`, so a page bundles only the exports it imports: a module there must not run code when imported (no registration or global setup at the top level). Data a page needs only after a tap, such as the sample (`features/demo/load.ts`), is loaded with `import()` at that tap.

## React (apps/web)

- Feature code lives in `src/features/<feature>`. A component used by two features moves to `src/ui`.
- Components read data through hooks that wrap Dexie live queries (`useLiveQuery`). No fetching in components. A query run by `useLiveQuery` calls Dexie directly for every read; awaiting one of our own async helpers first loses the context Dexie uses to observe the later reads, and the screen stops updating (L-026). iOS aborts the open read when it suspends the app: `useLiveSource` reads once more before the error screen (`src/db/live-source.ts`, L-166), so a new hook over a live query goes through it.
- A screen that needs a whole table reads it with `liveRows` or `completedSets` (`src/db/live-rows.ts`), several of them together in one `Promise.all`; Dexie's `filter` on a whole table walks it row by row. When a card needs only a span of days, read the span by its index (L-092).
- A live query on a page with quick taps reads only what a tap can change. What grows with the log goes in a second query whose ranges leave the changing rows out (`readHistories`; Dexie observes both ends of a range, excluded ones too), and the two are joined in one source for `useLiveSource`, as `src/db/workout-session-active.ts` does (L-127, `e2e/workout-reads.spec.ts`).
- `useLiveQuery` takes a module-level or memoised function; an inline one re-reads forever (L-069, lint-guarded). It runs again when a row changes, not when the day does: a sheet that states dates before an action reads them in a component mounted only while it is open (L-104). Cards that each read Dexie and stand above other cards are wrapped in `SettleGate` (`src/ui/settle-gate.tsx`), which shows them together once every read has returned, so none pushes another down (L-070; Today, measured by `e2e/layout-shift.spec.ts`). Buttons below such cards go inside the gate too, or they move under the tap (L-076). A sheet or screen that reads again for another day or set keeps its last content until the next is read, and reads what changes together in one query that returns its own key, so all of it changes in one frame; a single line read late holds its height with `NO_BREAK_SPACE` (L-134, `e2e/steps-in-place.spec.ts`).
- A change relative to a stored value (a stepper's step, a toggle) is worked out from the row read inside the write transaction, not from the value on screen, which may not have been read back yet (L-073).
- Local UI state with `useState`/`useReducer`; cross-screen state (active workout, rest timer) in one small store per concern. No global state library.
- State that belongs to the workout rather than to one screen (the wake lock, the rest alarm) lives in the tabs layout and follows the workout's row in Dexie, from its start to its end, never a page component's lifetime (L-064).
- Unexpected errors are recorded through `src/diagnostics`, never `console.*` (which nobody can read on the iPhone).
- The static export prerenders every control, so it is visible before React attaches its handlers. A button that writes (create, start, add) renders only once the data it acts on has loaded; every new screen with such a button gets an e2e test that delays the JavaScript chunks and taps at once (L-028, L-043). `<Pressable>` stays disabled until React has hydrated it, without the look of its `disabled:` classes (L-100, guarded on every built page by `e2e/first-tap.spec.ts`, which also fails on a plain `<button>` prerendered enabled). A value worked out from the clock or the device is rendered only once `useHydrated()` is true, because React keeps the build's attribute, and a prerendered text field takes `useEarlyText` as its ref so early typing is kept (L-102, same spec). A control whose use depends on something read on the device (AI access, the session) is disabled until that has been read (L-164).
- A text field for a number uses `useNumberField` (`src/ui/use-number-field.ts`, inside `Stepper`), so typing replaces the number in WebKit too, and a layout rule that depends on a field's focus waits for the tap to end, as `data-typing` does (L-112, `e2e/leave-field.spec.ts`).
- State that points at a synced row holds its id and looks the row up in the live data; a copied row goes stale when a write finishes later (L-107).
- Every interactive element is keyboard- and screen-reader-accessible (Radix where it applies). Tap targets ≥ 44×44 px (`tap-area` for a control drawn smaller; "Page layout" in `docs/design-system.md`).
- All user-facing text through next-intl. Numbers and dates formatted with `Intl` using the user's locale.
- A page inherits the root layout's web app manifest, whose icon opens Today. A page that people open by itself, such as `/admin`, sets its own manifest, icon and home-screen name (`src/pwa/web-manifest.ts`, L-160), and an origin of its own: iOS did not keep two installed apps on one origin apart (ADR-0014, L-162).

## API (apps/api)

- Route handler: parse with Zod → call a service → return. No SQL in routes.
- Every route except `/health` requires auth middleware; `userId` comes from the context, never from input.
- Responses are typed by shared schemas so the web app gets the same types.
- A value one app writes and the other parses (header format, query parameter, body shape) is defined once in `packages/shared` with a round-trip test; tests on either side import it rather than writing the literal (L-042, `token-header.ts`).
- Log only through `src/log.ts`, with primitive fields (`log.info('sync push', { received: 12, applied: 11 })`). Never log bodies, query strings, headers, tokens, keys, images or emails. Design: "Observability" in `docs/architecture.md`.
- Log an unexpected error once, where it is handled (normally `app.onError`); do not log and rethrow. Expected outcomes (validation failure, not found) are `info` or `warn`, not `error`, so the error alarm stays meaningful.
- External calls (database, model providers, S3) always have a timeout.

## Tests

- **Unit (Vitest):** every function in `packages/shared/src/domain`, every service branch, every Zod schema with tricky rules. Name tests by behaviour: `it('does not count warm-up sets toward a PR')`.
- **Integration (Vitest + Postgres in Docker/CI):** every API route, including an ownership test (user A cannot read/modify user B's rows). Files end in `.int.test.ts` and run with `pnpm test:integration` (after `pnpm db:up`); `pnpm check` runs unit tests only. The files run in parallel against one database, which the project's global setup migrates once: a file never migrates or changes the schema itself, and keeps its rows apart by using its own user IDs instead of clearing tables (L-040). A job that runs over every user (the weekly job) still reaches other files' users, so a test asserts on the rows it wrote, not on everything its user has (L-066).
- Data generated relative to today (the sample, M7-01) that a page or test quotes is checked on seven consecutive days, so its figures do not depend on the weekday CI runs (L-081, `features/demo/sample-data.test.ts`).
- Every test runs with `TZ=America/Los_Angeles` (set in `vitest.config.ts`, guarded by `packages/shared/src/time-zone.test.ts`), so a day derived from a UTC timestamp fails locally too.
- **E2E (Playwright, iPhone viewport):** the critical flows listed in ROADMAP. WebKit runs only in CI (the cloud container has Chromium only), so write each test for the slowest, strictest engine:
  - *Seeds and data*
    - Reload the page after seeding it with `put` (`e2e/seed.ts`): Dexie does not see that write and may answer from its cache (L-093).
    - A fixed date in a seed is compared only with other fixed dates: next to the sample, which moves with today, a seeded row takes its time from the clock (L-145).
    - A seed that derives IDs from other rows changes a digit the app's own IDs never have there (the version), not only random ones: a rare match overwrites a row (L-116).
    - A spec that needs an exercise missing from the library, or a set number of search results, says so in a comment; a change to the built-in catalog runs the specs that search it (`grep -l searchbox apps/web/e2e`) before pushing (L-036).
    - The scripts that cut the intro page's media (`apps/web/scripts/about-shots.ts`, `demo-clips.ts`) walk through the app as a spec does, but no CI job runs them: a change to a screen they open runs them too (L-122).
  - *Waiting, taps and gestures*
    - After a write, wait for the screen to show the stored value before navigating or reloading (L-024); assert each entered value right away (`toHaveValue`) and enter text with `fill` (L-027).
    - After loading the sample by its button, wait for its notice (`demo-notice`) before the next tap: Today hides its cards until all of them have read the sample, then shows them in place (L-114, guarded by `e2e/layout-shift.spec.ts`).
    - After a tap that opens another page, wait for something the page being left does not show, such as a sentence only the new page has. A heading both pages share, or an element's absence, passes before the navigation finishes, and the next step then acts on the old page (L-128).
    - After a back link, the page being left can stand in front for a moment, unseen by role queries but not by CSS ones: wait until `.held-page` is empty before a CSS locator (L-146).
    - After a tap that changes the day of a screen, wait until the rows of the day before have left, or for a text only the new day has: the heading changes at once, the rows once the new day is read (L-132).
    - After entering a text field on a screen with a dock, wait for the tab bar to be hidden before reading a position or tapping the dock: it moves down in a timer after the tap (issue #440).
    - After a tap that moves the next button ("加一组" adds a row above itself, joining a superset changes the sheet's height), wait for the result before the next tap (L-076). It also selects the new set once stored, unless another row was picked first: a test about the new set waits for its `aria-pressed` (L-109).
    - A tap that WebKit would lose because its target moves between press and release still counts in Chromium. Test it with the mouse held down and compare the target's box before the release (`tap` in `e2e/leave-field.spec.ts`, L-112).
    - Swipes and drags dispatch touch pointer events (`swipeLeft` in `e2e/food.spec.ts`); Playwright's mouse in emulated WebKit ends a drag as a click (L-029).
    - While a modal sheet is open, WebKit hides the page behind it from role queries: check the page after the sheet has closed (L-027).
    - Offline is a server the test owns being shut down (`e2e/site-server.ts`); in WebKit `context.setOffline` and `context.route` also block navigations the service worker would answer (L-033).
  - *What to measure*
    - On a page made of cards from several features (Today, Progress), locate an element inside its card (a `section` filtered by its heading), not by its label on the whole page: another card may use the same label (L-058).
    - Positions compared with each other (two columns side by side, an element beside another) are read in one `evaluateAll`, in the same frame; a card that appears between two `boundingBox` calls moves only one of them (L-068).
    - A style read with `evaluate` is retried until it is not empty (`toPass`): an element that a redraw has just taken off the page answers with an empty string, and a later comparison can then never pass (L-165).
    - A test that judges whether a text fits names its font, as `e2e/english.spec.ts` does: the app uses the phone's own, and each test machine falls back to another (L-115).
    - An element laid over a `<video>` is positioned (`relative`): WebKit otherwise paints the video above it and takes its taps (L-111).
    - A test that samples an animation frame by frame takes its first sample from the DOM change that starts the animation (a `MutationObserver`), not from the first `requestAnimationFrame` after the action: on a slow runner that frame is late (L-034).
    - A test that times frames during an interaction judges a percentile (95th under 34 ms) plus a hard stall limit (no frame at 100 ms), never the single longest frame: a shared runner drops a stray frame without any work from the app (L-054). Every step changes what is drawn, so no idle frame hides a slow one (`e2e/chart-drag.ts`). Its title carries `@timing`, which CI runs with one worker, and two versions are compared only on the same runner, taking turns (L-056).
  - *Reaching a screen*
    - A new screen or card has one test that reaches it by taps from a tab on an empty app, not by `goto`: the way in may depend on data a new user lacks (L-099).
    - Every page is reached by links from Today in `e2e/reachable.spec.ts`; a new page that only a button opens, or that needs data first, is named there with the reason (L-101).
  - *Before pushing, and when one fails*
    - When an element's class is added, removed or swapped, search `apps/web/e2e` for it and run the specs that name it on iPhone SE, the smallest screen, where the workout page scrolls by itself (L-124).
    - When a rule shows other words than before, search `apps/web/e2e` for the old ones and run every spec that quotes them, also those about another feature (L-149).
    - A new spec that scrolls or measures positions runs locally on all six sizes, since a pull request runs two of them (L-147).
    - Run a new or changed spec locally with `--repeat-each 5` before pushing (L-024), and the `@timing` specs of a page whose reads changed, with one worker (L-093).
    - Read the result line of each new or changed test, not only the end of the run, and see it fail once without the code it guards (L-097).
    - Join a build and the run that tests it with `&&`, and send the build's output to a file instead of a pipe: a failed build leaves the previous export in `out/`, and the run then tests that (L-119).
    - A spec that fails and then passes on a re-run is a defect, not noise: log its requests and navigations (`page.on('request')`, `framenavigated`, `load`) to find what differed before changing the test (L-041). Pull requests do not retry; `main` retries once, so that the deploy goes on, and records the test in the open issue "Flaky device tests on main". That issue is the next session's first job (M7-19).
- **Sync (Playwright, `apps/web/e2e/sync.spec.ts`):** two devices of one account through the real API on Postgres. The spec serves a second build with sign-in configured (`pnpm --filter @gainframe/web build:sync` into `out-sync`; the ordinary build has no sync engine) behind a server that forwards `/api/*` to `apps/api/src/e2e/sync-server.ts`, which replaces only the Cognito signature check (read from the token's payload; `auth.test.ts` covers the real one). It needs `DATABASE_URL` and a migrated database, skips without it locally and fails in CI. A second device is a new browser context; wait for the server to hold a push (`/api/sync/pull`) before another device signs in. Each test uses its own user. Cognito's hosted sign-in stays an iPhone check.
- **AI screens (Playwright, `apps/web/e2e/ai-steps.spec.ts`):** the same second build, with replies made up in the test, never a model. A screen that waits for an AI reply gets a test there that samples it while the reply arrives (L-136).
- **Device layout (Playwright, `apps/web/e2e/layout.spec.ts`):** every page on six iPhone and Android sizes, light and dark, with simulated safe-area insets (pull requests run two of them; `main` runs all six). Add each new page to its list. Details: "Device QA" in `docs/design-system.md`.
- **Critical flows (Playwright, `apps/web/e2e/offline.spec.ts`):** the whole workout flow offline from the service worker's precache, the one spec that allows the service worker. It also asserts that in-app navigation offline stays in one document (L-041). A change to the worker, routing or the workout flow keeps it green.
- **A rule that reads the workout or food log runs over the awkward log**, not only its own tidy fixtures (L-082 to L-088, L-094). `packages/shared/src/awkward-log.ts` holds every shape that has broken a rule: weights off the grid and below a step, drop sets, warm-ups, an exercise in two slots, skipped exercises, two breaks and a lighter week close together, pounds, timed and cardio sets, partly logged days, and newer partial records that must leave a conclusion standing.
  - A new rule gets a check in `awkward-log.test.ts` of what must hold on any log, on each day of it. Its last test fails for a function the package exports that is in no check and not on the list of functions that read no log; that list is not a way out for a rule.
  - A rule that lives in the app (a prefill) is checked the same way in `apps/web/src/db/awkward-log.test.ts`.
  - A shape that breaks a rule and is not in the log yet is added to the log, not only to that rule's test.
  - A change to what a logged row can hold (a new log type or field) is checked in the server's readers too: the coach's tools and the jobs (L-133).
- A screen or rule that reads the whole log is judged on two years of it (about 300 workouts, 5,000 sets and 3,000 meals), not on the eight-week sample: a cost that grows with the log is invisible in the sample (L-092). `e2e/long-log.spec.ts` holds the longest task of the pages that read it; add a new one to its list.
- A rule about a weight the user steps to is tested at every stop of the stepper, for each step the settings offer (`weightStepChoices`) in both units, not only the default step (L-098).
- Every Dexie schema version after v1 gets an upgrade test: open at the previous version with fixture rows, upgrade, assert the rows survive. Data on the phone cannot be repaired from the server. An upgrade function names the tables of its own version; it never iterates a list that grows later, such as `syncedTableNameSchema.options`, because a later table is not part of that step's transaction (L-048).
- A unit test that sweeps many inputs (every hour of two weeks) sets its own timeout with the time it takes alone, since CI's runner is slower than the 5 s default allows (L-068).
- A table derived from outside data is checked in every cell (against its neighbours, or a second source), not only in total: a fault in a small cell disappears in the whole (L-089).
- Fixtures are explicit and small; no snapshot tests of large objects; no tests that depend on the current date (inject a clock). An e2e seed that counts days back from now starts from `earlierToday()` in `e2e/seed.ts`, so it does not land on yesterday in the first hour of the day (L-065). A spec whose result depends on the time of day (meal types, the small hours, what is left to eat in the sample's day) fixes the time zone, the seeded times and the browser clock with `page.clock.setFixedTime` (L-138, L-159). `page.clock` also moves `performance.now()` ahead, by the time since it was first set, and every fade then starts that much late: a spec that opens and closes a sheet after a walk through several pages moves only the date, as `daysPass` (`e2e/days-pass.ts`) does (L-148).
- A verdict, tag or celebration that marks something special is counted on the sample and on two years of log: when most days carry it, it says nothing, and the rule is wrong however correct each case is (M1-24).
- A bug fix starts with a failing test that reproduces it.

## Git

- Branch: `m<milestone>/<nn>-<slug>` (e.g. `m1/05-set-logger`); work outside a numbered task uses `m<milestone>/<slug>` (e.g. `m0/review-maintainability`). Never commit to `main`.
- Commits: one logical change per commit, message in the same form as a PR title.
- PR title, which becomes the squash commit on `main`: an imperative sentence in sentence case that says what changes for the user or the project, ending with the ROADMAP task ID when there is one (`Lay out pages for wide screens [M4-05]`, `Plan the smart-defaults tasks M4-09 to M4-14`). Squash-merge. (The Conventional Commits form was dropped at the M4 retro: 3 of the last 45 titles on `main` used it.)
- Before the first push of a branch, run gitleaks on its commits: `gitleaks git . --config .gitleaks.toml --log-opts="origin/main..HEAD"` (version and checksum in `.github/workflows/ci.yml`). CI scans every branch's history, so a later commit cannot clear a finding (L-050).
- Deny patterns for secret files in `.claude/settings.json` start with `**/` so they cover every workspace; a task that adds a new kind of secret file adds its pattern (L-006).
- Lockfile changes only with a matching `package.json` change.
- After a merge, resolve each conflicted file by hand, then run `git diff --check origin/main` (it reports leftover conflict markers) before `git add`; never `git add -A` an unfinished merge (L-044).

## Dependencies

Before proposing a new package, answer in the PR: what it does that the current stack can't, size (bundle impact for web), last release date, licence, and alternatives considered. Pin exact versions (`pnpm` with `save-exact`).
