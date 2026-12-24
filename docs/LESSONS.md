# Lessons

The project's memory of mistakes. Read "Active rules" before every task. Add an entry in the same PR whenever something goes wrong (see "Learning loop" in `CLAUDE.md`).

## Active rules

Rules from recent lessons that have not yet moved into `CLAUDE.md`, a `docs/*` file or an automated check. Each links to the lesson that created it. At each milestone retro, rules that have proved themselves move into the matching doc (and leave this list); rules that turned out wrong are deleted.

None at the moment: the review of 2026-12-24 after M1-28 found every rule from L-117 to L-122 in its doc or guarded by a test. L-123 stays open until M7-27 has added its check (M4-20 and M7-26 have).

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

### L-124 · 2026-12-24 · ui · A changed dock class made a passing layout test fail
- **What happened:** the workout dock moved from `.screen-dock` to `.screen-dock-band` (M1-30), and CI's layout-shift test failed on iPhone SE: it reads a dock's place on the screen, but knew only the old class, so the page's own scroll counted as a move.
- **Root cause:** the test names a class of the app. The full local run was on a phone where the page does not scroll, and the later run on the small one left this spec out.
- **Fix:** PR #439; the test knows both docks.
- **Prevention:** "Before pushing" in `docs/conventions.md`: a class added, removed or swapped on an element is searched in `apps/web/e2e`, and those specs run on iPhone SE.
- **Status:** documented

### L-123 · 2026-12-24 · ui · Written layout rules that nothing measured had drifted
- **What happened:** the in-depth review measured 23 pages. Six kinds of control are 34 to 42 px high against the written minimum of 44, group headings come in two weights and two indents, and the main button in two shapes and two colours. The stalled bench press of the sample, the app's main promise, was two taps away behind a closed list.
- **Root cause:** four layout reviews looked at screenshots one page at a time, where each page looks right on its own. The rules were in the checklist of a UI pull request, but only `e2e/reachable.spec.ts` measures anything across pages, and it asks whether a page can be reached, not whether its message can be seen.
- **Fix:** M4-20 (the stalled lift leads the strength card and stands on Today; `e2e/demo.spec.ts` checks both on the sample); M7-26 (one `Button`, and a lint rule against its classes written out by hand); planned as M7-27 for the rest.
- **Prevention:** M7-27 adds a check of sizes and headings; until then, "Between batches" of `/retro` measures controls, headings and gaps over all pages instead of only reading screenshots, and asks where each verdict that needs an action is first seen.
- **Status:** open

## Retros

At the end of each milestone, append a short retro here:

```md
### Retro M0 · YYYY-MM-DD
- Lessons this milestone: L-00x, L-00y
- Promoted to rules: …
- Rules removed or rewritten: …
- What slowed us down most / what to try next milestone: …
```
