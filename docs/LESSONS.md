# Lessons

The project's memory of mistakes. Read "Active rules" before every task. Add an entry in the same PR whenever something goes wrong (see "Learning loop" in `CLAUDE.md`).

## Active rules

Rules from recent lessons that have not yet moved into `CLAUDE.md`, a `docs/*` file or an automated check. Each links to the lesson that created it. At each milestone retro, rules that have proved themselves move into the matching doc (and leave this list); rules that turned out wrong are deleted.

None at the moment: the review of 2026-12-24 after M7-23 found every rule from L-107 to L-116 in its doc or guarded by a test.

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

### L-117 · 2026-12-24 · ui · A tapped row still looked pressed after swiping back
- **What happened:** bw's recording: the row "每周总结" on Progress opens its page; swiping back from the screen's edge shows the row still shrunk to 0.96, and about half a second later it jumps to full size. The test below found the same for a row, a tab and a button.
- **Root cause:** when a history entry is added, WebKit takes a picture of the page as last painted (`WebPageProxy::recordNavigationSnapshot`) and shows it during the swipe back until the page has drawn again. Next adds the entry within a few frames of the tap, before the press has sprung back. No test looked at the moment a page is left.
- **Fix:** PR `m1/29-tap-effect-after-back`: opening a page first puts every pressable control at rest, waits until that is painted, then adds the entry.
- **Prevention:** `useOpenPage` is the way to open a page from code (`router.push` is a lint error) and `<PressableLink>` uses it; `e2e/open-page.spec.ts` reads what the screen shows when the entry is added (6 of 6 cases failed before the fix). Rule in "Motion" of `docs/design-system.md`.
- **Status:** guarded

## Retros

At the end of each milestone, append a short retro here:

```md
### Retro M0 · YYYY-MM-DD
- Lessons this milestone: L-00x, L-00y
- Promoted to rules: …
- Rules removed or rewritten: …
- What slowed us down most / what to try next milestone: …
```
