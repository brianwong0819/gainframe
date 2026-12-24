---
name: start-task
description: Start the next Gainframe ROADMAP task — load status, lessons and the task, create the branch, and post a plan for bw before writing code.
---

1. Read `docs/STATUS.md`, the "Active rules" in `docs/LESSONS.md` (and search `docs/archive/lessons.md` for this task's area tag), and the task's entry in `docs/ROADMAP.md`. If the user named a task ID in the arguments, use that one; otherwise use STATUS's current task. List the open pull requests: a finished one that nobody merged comes first (L-108). List the open issues too: "Flaky device tests on main" comes before a new task, because a flaky test is a defect (L-041). Look at `main`'s last finished CI run as well: a red one stops the deploy of everything merged since, so it comes first (L-128).
2. Read only the docs the task touches (see the table in `CLAUDE.md`); for UI, `docs/design-system.md` and the area file its index names. For library APIs, look them up with context7 for the versions in `package.json`.
3. `git switch main && git pull`, then `git switch -c m<milestone>/<nn>-<slug>`.
4. Post a plan to the owner in chat, covering:
   - Goal (one sentence, from ROADMAP)
   - Files to change / add
   - Approach, and any choice between options (with your recommendation)
   - What the feature infers for the user (prefill, suggestion, warning or conclusion) from data the app already holds, and whether by rule or by AI; or why there is nothing to infer (Usability rule 8 in `docs/design-system.md`)
   - Verification (the task's Verify step + tests you will add)
   - Risks or open questions
   - Suggested model (see `docs/working-with-claude.md`)
   - New concepts bw will meet in this task, explained briefly
5. If the task has a design choice, touches infra/auth/sync/AI, or is likely > 1 hour: wait for bw's OK. Otherwise continue.
6. Update `docs/STATUS.md` "Current task" and commit it as the first commit on the branch.
