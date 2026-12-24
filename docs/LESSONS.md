# Lessons

The project's memory of mistakes. Read "Active rules" before every task. Add an entry in the same PR whenever something goes wrong (see "Learning loop" in `CLAUDE.md`).

## Active rules

Rules from recent lessons that have not yet moved into `CLAUDE.md`, a `docs/*` file or an automated check. Each links to the lesson that created it. At each milestone retro, rules that have proved themselves move into the matching doc (and leave this list); rules that turned out wrong are deleted.

- A live query on a page with quick taps reads only what the tap can change; count its reads with a long log (L-127, until M1-32 guards it).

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

### L-127 · 2026-12-24 · workout, ui · The speed test watched for busy pages, not for late answers
- **What happened:** with two years of log a tap on the weight shows its figure after about 0.4 s, and 0.8 s on a slowed CPU; with eight weeks it is 0.1 and 0.3 s. M7-16 had made long logs fast and its test stayed green. The in-depth review saw the late rest sheet but not that every weight tap has the same cause.
- **Root cause:** `e2e/long-log.spec.ts` measures the longest task while a page loads. The delay here is hundreds of small database reads with the main thread idle, after a tap, which is neither.
- **Fix:** M1-32.
- **Prevention:** M1-32 adds a test on the number of reads of a tap, which does not depend on the machine. Until then: a change to a live query of the workout states its reads per tap.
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
