# Gainframe

English · [简体中文](README.zh.md)

**[Try the live demo](https://gainframe.pages.dev/about)**: one tap fills the app with eight weeks of sample data. No account needed.

<a href="https://gainframe.pages.dev/about/film.mp4"><img src="docs/media/film-poster.jpg" width="820" alt="Play the 49-second film: the name Gainframe beside the app's Today page on a phone"></a>

The film (49 seconds, with sound) follows one line from a scale that will not move to one that does.

Gainframe (积肌) is an offline-first web app for people who find it hard to gain muscle. It keeps training and food in one place, so it can work out the protein still to eat today, the lift that has stalled, and what to change next. It installs to the phone's home screen, in English and Chinese, light and dark.

<table>
  <tr>
    <td width="33%" valign="top" rowspan="2">
      <img src="docs/media/workout-en.gif" width="260" alt="Completing a set of back squats, which starts the rest timer"><br>
      <b>Log a set in one tap.</b> Last time's weights are filled in, and the rest timer starts by itself.
    </td>
    <td width="33%" valign="top">
      <img src="docs/media/protein-en.gif" width="260" alt="Adding a usual lunch, which updates the protein left for the day"><br>
      <b>Know what is left to eat.</b> The meals you often eat are one tap away.
    </td>
    <td width="33%" valign="top">
      <img src="docs/media/muscles-en.gif" width="260" alt="A body map showing each muscle's sets over seven days"><br>
      <b>See what you missed.</b> The body map shows each muscle's sets over the last seven days.
    </td>
  </tr>
  <tr>
    <td colspan="2" valign="top">
      <img src="docs/media/journey-en.gif" width="260" alt="A fun fact card worked out from the log, replaced by another on a tap"><br>
      <b>Look back.</b> Facts worked out from your own log show how far you have come.
    </td>
  </tr>
</table>

The recordings show the sample data.

- **Training:** plans that rotate by day, supersets, timed and cardio sets, and a suggestion to add weight once the target reps are reached.
- **Food:** a bundled table of Malaysian and common foods, targets that adjust to the logged food and body weight, and estimates from a photo or a sentence.
- **Progress:** body weight and strength trends, plateau detection with a cause and one change to make, and a weekly report.
- **Coach:** answers training and nutrition questions from the user's own log, and declines anything else.

Features that call an AI model (food estimates, written analyses, the coach and exercise lookup) are open only to accounts on an allow list, because every call costs money. Logging, trends and suggestions work without an account; backup and lock-screen notifications need a free one. The sample data shows AI output that was stored in advance.

## Architecture

```mermaid
flowchart TB
  subgraph device["Phone or browser"]
    ui["Next.js static export<br/>installable PWA"]
    db[("IndexedDB<br/>source of truth on the device")]
    sync["Sync engine<br/>outbox, push and pull"]
    ui <--> db
    db <--> sync
  end

  subgraph aws["AWS, ap-southeast-1, managed by Terraform"]
    cdn["CloudFront"]
    s3["S3<br/>static site"]
    api["Lambda: API<br/>Hono"]
    coach["Lambda: coach<br/>streamed answers"]
    jobs["Lambda: jobs<br/>alerts, reports, analyses"]
    cron["EventBridge Scheduler"]
    auth["Cognito<br/>email or Google sign-in"]
  end

  pg[("Neon<br/>Postgres")]
  claude["Claude API"]
  push["Web Push services"]

  ui -->|"pages and API calls"| cdn
  sync -->|"/api/sync"| cdn
  ui -->|"sign-in"| auth
  cdn -->|"/*"| s3
  cdn -->|"/api/*"| api
  cdn -->|"/api/coach"| coach
  api -->|"starts"| jobs
  cron --> jobs
  api --> pg
  coach --> pg
  jobs --> pg
  api --> claude
  coach --> claude
  jobs --> claude
  jobs --> push
```

The web app is TypeScript, React, Next.js, Tailwind CSS, Motion, Dexie and Serwist. The API is Hono with Drizzle. Both share one package of Zod schemas and domain rules. [docs/architecture.md](docs/architecture.md) describes the system as built.

## Engineering decisions

1. **The device is the source of truth.** A gym often has no signal, so every write goes to IndexedDB and an outbox in one transaction, and sync catches up later. Conflicts resolve per row by the latest edit. Pulls follow a per-user version counter instead of a clock, so a slow transaction is never skipped. An [end-to-end test](apps/web/e2e/offline.spec.ts) shuts its server down and logs a workout. [ADR-0003](docs/adr/0003-data-model-and-sync.md)

2. **Rules before AI.** Progression, plateaus, targets and nudges are [pure functions](packages/shared/src/domain) that run on the device: free, offline and unit-tested. A model is called only to read a photo, a sentence or a question, or to write prose. In the weekly report and the plateau analysis the model may not write a number: it refers to a fact by name and code fills in the value. [When to use AI](docs/ai.md#when-to-use-ai)

3. **AI features come with evals.** Food estimates, the weekly report and the coach each have a [runner in the repository](apps/api/evals) that compares models and prompt versions on fixed cases, with the cost per call beside the quality measures. Prompts are versioned files, and each stored result records the version that wrote it. [Evals](docs/ai.md#evals-the-ai-part-of-the-portfolio)

4. **Every merge deploys itself, and stops only for risk.** GitHub Actions signs in to AWS through OIDC, so no AWS key is stored. A merge deploys dev, smoke-tests it, then deploys prod. A plan that deletes or replaces a resource, or a migration that is not additive, waits for approval; a failed prod deploy rolls back to the previous release. [ADR-0009](docs/adr/0009-automatic-prod-deploy.md)

5. **A rest timer that survives a locked iPhone.** iOS suspends a web app when the screen locks. The timer therefore has three layers: the page itself, a state that is correct on return, and a push notification sent by a waiting Lambda function when the rest ends. [ADR-0005](docs/adr/0005-ios-rest-timer.md), [ADR-0011](docs/adr/0011-rest-alarm-job.md)

6. **Running cost near zero, by design.** Nothing is billed by the hour: there is no NAT gateway, load balancer, container or always-on database, and each AWS service is always free at this scale or paid per request. AI spend is bounded by the allow list, daily caps per user and a prepaid balance. [Cost watch](docs/infra.md#cost-watch)

All decisions, with the options weighed, are in the [architecture decision records](docs/adr/README.md).

## Measured results

### AI evals

Run on 27 December 2026 with Claude Haiku 5.5. Both use fixed, made-up cases, so they measure the model and prompt, not real use. Costs are at list prices.

| Eval | Cases | Result | Cost |
|---|---|---|---|
| Coach | 58 questions on what it should answer or decline and 16 on a made-up user's log, 3 runs each | 100 % of off-topic questions declined, no in-scope question declined, 98 % of data runs passed their checks (right tool, expected figures, no day outside the log) | USD 0.00028 an answer |
| Weekly report | 9 made-up weeks, 3 runs each | 26 of 27 runs passed, all valid on the first try. The failure calls volume low without giving the number of sets | about USD 0.002 a call |

The weekly report passed only on its third run. The first passed 0 of 27: the 2,048-token limit also covered the model's thinking and cut off nearly every reply, so reports in production very likely had figures and no text ([#480](https://github.com/brianwong0819/gainframe/pull/480)). The second passed 4 of 27: the text limit was too short once names were filled in, and units were printed twice ([#486](https://github.com/brianwong0819/gainframe/pull/486)). [The full story](docs/blog/2026-12-28-weekly-report-eval.md) is written up as a post. Photo estimate accuracy is not measured yet.

### Production

Dev and prod are separate stacks built from the same Terraform. A pull request gets the [plan as a comment](https://github.com/brianwong0819/gainframe/pull/469#issuecomment-8065126363), and a merge runs the [deploy](https://github.com/brianwong0819/gainframe/actions/runs/52105850769): dev, a smoke test, then prod.

The prod API over the week to 27 December 2026: 404 calls, no errors, no throttles. This is a personal app, so the load is small, and the calls include the checks each deploy makes.

<img src="docs/media/aws-api-week.png" width="820" alt="CloudWatch metrics of the prod API function for one week: 404 invocations, no errors, no throttles">

The 10 CloudWatch alarms of both environments on the same day, all OK. They watch function errors, throttles and error log lines, and send email.

<img src="docs/media/aws-alarms.png" width="820" alt="The list of 10 CloudWatch alarms for dev and prod, each in the OK state">

## Local development

Requires Node 24, pnpm (via Corepack) and Docker Desktop.

```
pnpm install
pnpm --filter web dev                     # web app at http://localhost:3000, works without the API

cp apps/api/.env.example apps/api/.env    # Windows: copy apps\api\.env.example apps\api\.env
pnpm db:up                                # Postgres 18 in Docker, waits until healthy
pnpm --filter api dev                     # http://localhost:8787/api/health
pnpm db:down                              # stop the database (data is kept in a Docker volume)
```

`pnpm check` runs lint, typecheck and unit tests. `pnpm test:integration` runs the tests that need the database (start it with `pnpm db:up` first). `pnpm test:e2e` runs the Playwright tests over the built site (`pnpm build` first). CI (`.github/workflows/ci.yml`) runs all of them, on four iPhone sizes in WebKit and two Android sizes in Chromium after each merge, and scans the git history for secrets with gitleaks.

## Documentation

| Document | Covers |
|---|---|
| [Architecture](docs/architecture.md) | the system as built: data model, sync, security headers, observability |
| [Decision records](docs/adr/README.md) | each structural decision and its alternatives |
| [AI features](docs/ai.md) | models, prompts, cost, evals |
| [Infrastructure](docs/infra.md) | Terraform, CI/CD, cost |
| [Security](docs/security.md) | the security review and the accepted risks |
| [Design system](docs/design-system.md) | tokens, motion, usability rules |
| [Lessons](docs/archive/lessons.md) | mistakes, their root causes and the check that prevents each one |
