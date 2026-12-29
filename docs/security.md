# Security

How the app protects its users' data, what was checked and when, and the risks accepted on purpose. The rules for writing code are in `CLAUDE.md` ("Security") and `docs/conventions.md`; this file records the review behind them. Update it when a review runs or an accepted risk changes.

## Review of 2026-12-28 (M7-49)

A second reading of the code, after the features built since the first review: every API route and server job, the sync and coach queries, the sign-in flow, the service worker, import and export, the workflows, and the IAM policies in Terraform. No way was found for one user to read or change another's rows. Fixed in the same pull request:

- **The rest alarm kept more than one waiting job.** Setting a rest again with the same end started a second job beside the first, although ADR-0011 says that a user has one. Each request now supersedes the job before it (`apps/api/src/notifications/rest-alarm.ts`).
- **Another account could sign in over an expired one.** The device kept the first account's records, showed them to the second and would have backed up its unsent changes there. The sign-in page now refuses and names the account the records belong to (`joinAccount` in `apps/web/src/db/auth-session.ts`); signing out empties the device first.
- **Devices per user had no limit.** Notifications go to the ten devices registered last (`DEVICES_PER_USER`).

## Review of 2026-12-10 (M7-06)

A code-level review of `apps/api`, `apps/web` and `infra/modules`, plus `pnpm audit`. No vulnerability was found in the application code. Each line names what was checked and where it lives.

- **Authentication** (`apps/api/src/auth.ts`). Every route except `/api/health` sits behind `requireUser`, registered on `/api/*` before the routes, so an unknown path without a token gets 401, not 404. Tokens are verified against Cognito's JWKS with `RS256` only, the issuer, `token_use: access`, the web client's `client_id` and a required `exp`. A token with an unknown key ID refetches the key set at most once every 5 minutes.
- **One user's data** (`apps/api/src/sync`, `apps/api/src/coach/tools`). `userId` comes only from the verified token. A push replaces any user field with it, and the upsert's `where user_id = excluded.user_id` guard means a row ID owned by another user is refused, never overwritten. Pulls, coach tools, jobs and notifications filter by it. Integration tests in `routes/sync.int.test.ts`, `routes/food.int.test.ts`, `routes/account.int.test.ts`, `routes/notifications.int.test.ts` and `coach/toolbox.int.test.ts` prove that one user cannot read or change another's rows.
- **AI allow list** ("Who can use AI" in `docs/ai.md`). Photo and text estimates and the coach answer 403 unless the user pool says at that moment that the caller is in the group `ai` (M6-08); the plateau job starts only for such a user; the weekly job reads the group's members from the user pool. Daily caps per feature are reserved in Postgres before each model call (`apps/api/src/ai/usage.ts`), so a member cannot run up the bill either.
- **Direct invocations** (`apps/api/src/lambda.ts`). The database check, AI check and job events are matched with strict schemas. The function URLs use `AWS_IAM` authorization, reached only through CloudFront's origin access control, so a request from the internet cannot be read as a job event.
- **Outbound requests.** The only URL a user supplies is a Web Push endpoint, and its host must be a known push service (`notificationSubscriptionSchema`), so the server cannot be pointed at an internal address.
- **Input size.** Body limits on the estimate, coach and client error routes; a push holds at most `syncConfig.pushBatchMax` rows, and an account at most `syncConfig.accountMbMax` of them in all (M2-15); every body is parsed with a Zod schema from `packages/shared`.
- **Errors and logs.** The error handler answers with a code and the request ID, never the error message. Logs carry the route pattern, not the path, and never a body, a token or a photo (`apps/api/src/log.ts`).
- **The web app.** Response headers from CloudFront: CSP, HSTS, `nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: same-origin` ("Security headers" in `docs/architecture.md`). Each page's inline scripts are pinned by hash (`scripts/csp-hashes.ts`, tested by `e2e/csp.spec.ts`). The code has no `dangerouslySetInnerHTML`, `eval` or `new Function`.
- **Dependencies.** `pnpm audit --prod` found nothing on 2026-12-22, after the lockfile moved `semver` under Next.js's build tools to a fixed version (GHSA-rfgr-cjwv-66j6, M7-14). CI fails on a high or critical advisory in a runtime dependency. Of the development tools, `cross-spawn` (ESLint) and `minimatch` (Serwist's build) and `vite` (Vitest, GHSA-p4f5-76q4-ffq7) were moved to fixed versions in the lockfile. `drizzle-kit` 0.31 declares the deprecated `@esbuild-kit/esm-loader` without importing it, and that loader pins an `esbuild` with a development-server advisory (GHSA-67mh-4wv8-2f99); an override in `pnpm-workspace.yaml` drops it from the install (2026-12-28). Remove the override when `drizzle-kit` stops declaring the loader.

## Accepted risks

- **Tokens on the device.** The session, refresh token included, is kept in IndexedDB (ADR-0007), where any script running on the origin could read it. The CSP's script hashes are the defence: no third-party script is loaded and no inline script runs unless its hash is in the page.
- **No rate limit beyond AWS's own.** There is no WAF (billed monthly) and no reserved concurrency on the API function; the account's Lambda concurrency limit is the cap. A flood of requests without a token is refused before any database or model call, and the AWS budget alerts at USD 5. AI spending is bounded by the allow list and the daily caps, and the error entries a user can write to the logs by a daily cap (M7-13). Reserved concurrency was considered again on 2026-12-22 (#171) and left out:
  - Lambda keeps [100 units of the account's limit unreserved](https://docs.aws.amazon.com/lambda/latest/dg/configuration-concurrency.html), and [new accounts start with a reduced limit](https://docs.aws.amazon.com/lambda/latest/dg/gettingstarted-limits.html), so there may be nothing to reserve. A low account limit is itself the tighter cap.
  - It would bound the cost of a flood, not stop it: the flood would take the reserved places, and the owner's own requests would be refused.
  - Revisit if the app gets users beyond the owner, or if the account's limit is raised.
- **The dev and prod URLs are public** in the deploy logs. Nothing behind them answers without a token except `/api/health`, which returns only `ok`.

## Dynamic scan (Strix)

[Strix](https://github.com/usestrix/strix) (Apache-2.0) runs AI agents that attack a running app and read its source. It needs Docker, Python 3.12 or later and, on Windows, WSL2; each run is billed by the model provider (USD 0.5 to 2 for a quick scan, per its FAQ). It does not run in GitHub Actions: the repository is public, so the run's log and its findings would be too. The steps for bw's computer are in `docs/STATUS.md` ("Blocked on bw"); the scan targets dev only. Its findings go into this file, without details that would help an attacker until each one is fixed.
