# Where each lesson's rule lives

Moved from "Active rules" in [the lessons log](../LESSONS.md).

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

Checked at the review after M7-23 (2026-12-24), covering L-107 to L-116:

| Area | Lessons | Now in |
|---|---|---|
| State that points at a synced row holds its id | L-107 | "React" in `docs/conventions.md` (guarded in `e2e/plans.spec.ts`) |
| A finished pull request left open | L-108 | "Project threads" in `docs/working-with-claude.md` and `/start-task` |
| Taps lost while a page moves or a field closes | L-109, L-112, L-113, L-114 | "React" and "Tests" in `docs/conventions.md` (guarded by `e2e/leave-field.spec.ts` and `e2e/layout-shift.spec.ts`; the sample's load is M7-25) |
| A video in WebKit | L-110, L-111 | "Tests" in `docs/conventions.md` (guarded by `e2e/about.spec.ts`) |
| A test that depends on its machine or on chance | L-115, L-116 | "Tests" in `docs/conventions.md` |

Checked at the review after M1-28 (2026-12-24), covering L-117 to L-122:

| Area | Lessons | Now in |
|---|---|---|
| A limit is checked on the figures worked out, not only on the typed one | L-117 | guarded by `e2e/food.spec.ts` |
| Leaving a page with a control still pressed | L-118 | "Motion" in `docs/design-system.md` (guarded by lint and `e2e/open-page.spec.ts`) |
| A failed build under a passing test; scripts that open a changed screen | L-119, L-122 | "Before pushing" and "Tests" in `docs/conventions.md` |
| A rule read on the server gets the same rows as on the device | L-120 | guarded by `toolbox.int.test.ts` |
| Entry buttons that move while the page loads | L-121 | guarded by `e2e/layout-shift.spec.ts` |

Checked at the review after M7-28 (2026-12-24), covering L-123 to L-126:

| Area | Lessons | Now in |
|---|---|---|
| Layout rules that nothing measured; a layer over a text field | L-123, L-125 | guarded by `e2e/page-layout.spec.ts` |
| A class swapped in the app that a test names | L-124 | "Before pushing" in `docs/conventions.md` |
| A fault about where something stands on the screen | L-126 | "Device QA" in `docs/design/device.md` |

Checked at the review after M7-36 (2026-12-25), covering L-127 to L-136:

| Area | Lessons | Now in |
|---|---|---|
| Taps that wait for many small reads | L-127 | "React" in `docs/conventions.md` (guarded by `e2e/workout-reads.spec.ts`) |
| A test that acts on the page or the day it is leaving | L-128, L-132, L-135 | rules on taps and navigation in `docs/conventions.md` |
| Two cards for one thing | L-129 | guarded by `e2e/update-card.spec.ts` |
| Motion that is missing, uneven or in the wrong place | L-130, L-131, L-134, L-136 | "Motion" in `docs/design-system.md` (guarded by lint, `motion.test.ts`, `e2e/motion.spec.ts`, `e2e/summary.spec.ts`, `e2e/steps-in-place.spec.ts` and `e2e/ai-steps.spec.ts`) |
| The server's readers of a logged row | L-133 | `docs/conventions.md` (guarded by `coach/log-types.int.test.ts`) |
| An alarm on a function that refuses by throwing | L-135 | `refusing_log_groups` in Terraform |
