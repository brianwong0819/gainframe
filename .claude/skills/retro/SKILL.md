---
name: retro
description: End-of-milestone retro or between-batch review for Gainframe — review lessons, promote recurring ones into rules or automated checks, prune stale rules, and propose the doc changes as a PR.
---

1. Read `docs/LESSONS.md` (and search `docs/archive/lessons.md` for repeats), `CLAUDE.md`, `docs/STATUS.md` and the milestone's section of `docs/ROADMAP.md`. Look at the milestone's merged PRs (`gh pr list --state merged --search "[M<n>-"`) and their review comments.
2. Group the lessons by root cause. For every group:
   - Recurring or costly → promote: turn it into an automated guard if possible (lint rule, test, type, CI check, hook); otherwise a rule in `CLAUDE.md` or the matching `docs/*` file.
   - One-off and already guarded → leave it in the log.
3. Prune: remove or rewrite rules that were wrong, never applied, or duplicated. Keep `CLAUDE.md` under ~200 lines — move detail into `docs/`.
   - Work that two reviews put off ("split it when a task next changes it") → make it a task with a Verify step, or drop it.
4. Check the plan: does the next milestone in ROADMAP still make sense given what we learned? Walk every task of the next milestone against the code as it is now (paths, schemas, scripts, CI jobs it assumes) and list the ones that need changing. Propose changes (split, reorder, drop) — don't apply them silently.
5. Note month-to-date AWS cost and how Claude usage went (which tasks were expensive and why). Run `pnpm outdated -r`; list major upgrades worth doing as tasks in the next milestone (Dependabot only covers security fixes).
6. Archive what is finished, moving text without rewriting it: ticked ROADMAP entries to `docs/archive/roadmap.md` (a milestone with no open task keeps one line), and lessons now promoted or guarded to `docs/archive/lessons.md`, with their numbers and the row that says where each rule lives in `docs/archive/lessons-promoted.md`.
7. Append the retro to `docs/archive/retros.md` and open one PR `docs(process): M<n> retro` with all rule changes, and walk the owner through the changes in chat.

**Between batches** (the "Next batch" of `docs/ROADMAP.md` is done and the milestone is not): the same steps, over the batch, and three more before step 4.
- Reliability: `main`'s runs since the last review, the open issue "Flaky device tests on main" and open pull requests. Measure a flaky test before planning anything else.
- Design: load the sample and read every page of `apps/web/e2e/pages.ts` and the sheets of the daily flows at 390×844, in both languages, light and dark, then the empty app. Ask of each screen whether its main job is the easiest thing to do (Usability rule 1), whether each word and mark is true and useful at that moment, and what could go. `e2e/page-layout.spec.ts` measures controls, headings and gaps; check that its list still has every page and daily sheet, and note over all pages the page on which each verdict that needs an action is first seen (L-123).
- People: open the same pages with the sample cut down to its last days, moved back three weeks, without food and without workouts. Ask of each verdict whether its data is enough and recent enough to say it. Then turn the figures around (the weight falling in a bulk, rising in a cut) and ask whether each word still fits.
- Corrections: for each kind of record the batch added or changed, make a slip, then try to correct, move and delete it on a later day.
- Pick about eight tasks that need neither bw nor money, order them by what bw meets most often, and replace "Next batch". Say in one line each why it is there.
