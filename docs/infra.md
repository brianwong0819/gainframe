# Infrastructure, CI/CD and cost

## Principles

- **Everything in Terraform.** The console is for reading, plus the one-off account setup in ROADMAP M0-03. If you clicked something, import it or delete it.
- **CI applies, humans review.** PRs get a `terraform plan` comment; `main` applies to dev, then prod; prod waits for bw's approval only on a risky change ([ADR-0009](adr/0009-automatic-prod-deploy.md)). No local `apply` except `infra/bootstrap` and the first apply of `infra/envs/dev` before CD exists (bw, once each).
- **No long-lived AWS keys.** GitHub Actions uses OIDC roles; bw uses `aws login` (short-lived credentials via the AWS Builder ID). See "Account structure".
- **Cost guardrail:** only always-free or pay-per-request services. Forbidden: NAT gateway, RDS/Aurora, ALB/NLB, EC2, ECS/EKS, ElastiCache, OpenSearch, provisioned concurrency, KMS customer keys (unless an ADR justifies the $1/month), CloudWatch dashboards beyond the free tier.

## Account structure

See [ADR-0001](adr/0001-aws-account-model.md). The account was created under the 2026 AWS account plans and upgraded to advanced features.

- **Management account:** billing, credits, Budgets, Cost Anomaly Detection and AWS Organizations policies only. No workload resources.
- **Workload account** (the original project account): every Gainframe resource, dev and prod. Terraform and CI target this account only.
- **Identity Delegated Admin account:** created and used by AWS; leave untouched.
- **Sign-in:** AWS Builder ID with MFA → `AccountFullAccessRole` in the workload account. Project accounts have no usable root user.
- **Region guardrail:** the SCP `AdvancedModeRegionRestrictionSecurityControlPolicy` (statement `RegionFloor`) denies every Region except `ap-southeast-1`, plus global-service calls in `us-east-1`/`us-west-2` and Bedrock inference calls (so cross-Region inference profiles work). Adding a Region means editing this SCP in the management account, and an ADR.
- **No spend limit.** Activation removed the hard spend limit permanently; cost control relies on "Cost watch" below.

## Layout

- `infra/bootstrap` — state bucket `gainframe-tfstate` (versioned, SSE-S3, TLS only, S3 native locking via `use_lockfile`), GitHub OIDC provider, `gainframe-ci-plan` (read-only, `pull_request` events) and `gainframe-ci-apply` (`main` only) roles. Trust policies pinned to the repository by its immutable OIDC subject `repo:brianwong0819@59221587/gainframe@1439499232:…` (owner and repository IDs; GitHub sends this form, not `repo:brianwong0819/gainframe:…`). Applied by hand; its own state lives in the bucket under `bootstrap/`. Details and first-run steps: [infra/bootstrap/README.md](../infra/bootstrap/README.md).
- **State:** every stack uses the S3 backend in `gainframe-tfstate` with key `<stack>/terraform.tfstate` (`envs/dev` → `dev/terraform.tfstate`), `use_lockfile = true`, `encrypt = true`.
- `infra/modules/*` — `site` (S3 + CloudFront with two origins, and a second distribution for the admin page, [ADR-0014](adr/0014-admin-address.md), both behind origin access control; [ADR-0002](adr/0002-cloudfront-to-api-auth.md)), `api` (Lambda zip + Function URL + log group + SSM parameters, and the jobs function: the same zip with a 15-minute timeout, started by the API with an asynchronous invocation, [ADR-0011](adr/0011-rest-alarm-job.md)), `admin` (the admin page's user pool and function, [ADR-0013](adr/0013-admin-function.md)), `auth` (Cognito user pool, managed login, the Google identity provider, and the pre sign-up trigger Lambda bundled from `apps/api/src/cognito`), `monitoring` (alarms, budget), `scheduler` (EventBridge Scheduler schedules that invoke the jobs function at a time of day, and the role they invoke it with; M5-03's nudge job every 30 minutes in the evening, Malaysia time). No `storage` module: meal photos are sent inside the estimate request and never stored (M3-03, bw 2026-11-24).
- `infra/envs/{dev,prod}` — thin: call modules with env-specific variables. First-apply steps: [infra/envs/dev/README.md](../infra/envs/dev/README.md).
- **API bundle:** `pnpm --filter @gainframe/api build` runs rolldown and writes one ES module (`apps/api/dist/lambda/index.mjs`, dependencies included); the `api` module zips that folder with the `archive` provider, so build before `terraform plan`. Lambda runs `nodejs24.x` on `arm64`.

## Conventions

- Provider and Terraform versions pinned; `terraform fmt` and `terraform validate` in CI; `tflint` if it stays cheap.
- Every resource tagged `project=gainframe`, `env=<env>`, `managed_by=terraform` (provider `default_tags`).
- Names: `gainframe-<env>-<thing>`.
- Least-privilege IAM: one role per Lambda, scoped to its own resources. No `*` actions on `*` resources.
- Log groups always have retention (14 days dev, 30 days prod).
- Monitoring (M2-08): a metric filter on `level=error` lines feeding an alarm, Lambda `Errors` and `Throttles` alarms, one SNS topic with an email subscription, saved Logs Insights queries (`aws_cloudwatch_query_definition`). Logging design: "Observability" in `docs/architecture.md`.
- Secrets in SSM Parameter Store `SecureString` under `/gainframe/<env>/…`. Terraform creates the parameter with a write-only placeholder (`value_wo`, never stored in state); bw sets the real value with `aws ssm put-parameter --overwrite`. The exception is the VAPID key (`vapid-private-key`), which Terraform generates once from an ephemeral key, so it is never in state either ([ADR-0010](adr/0010-web-push-sender.md)). Lambda reads the value at cold start; its environment holds only the parameter name.

## Workflows (GitHub Actions)

| Workflow | Trigger | Does |
|---|---|---|
| `ci.yml` | PR, push to main (on main a running one finishes and the newest commit waits, L-155) | install, lint, typecheck, unit + integration tests (Postgres service), build; `terraform fmt -check` and `validate` for every stack; device layout e2e (two devices on a PR, all six on main, one parallel shard per device, skipped for a docs-only PR); the required `Device layout` check passes only when every shard did. On main a failed device test runs once more: failing twice fails the job, passing the second time lets the deploy go on, and the `Flaky tests` job names the test in a warning and in the open issue "Flaky device tests on main" (M7-19) |
| `plan.yml` | PR touching `infra/**`, `apps/api/**`, `packages/shared/**` or the lockfile | builds the API bundle, `terraform plan` for dev and prod as `gainframe-ci-plan`, posts both plans as one PR comment (updated on each push; the account ID and Cognito IDs replaced) |
| `deploy.yml` | CI succeeded on a push to main (`workflow_run`) | build the API bundle → migrate the dev database → `terraform apply` dev as `gainframe-ci-apply` → build the web app with `RELEASE` = the commit SHA and the Cognito origin and client ID from the Terraform outputs → upload the site to S3 → invalidate CloudFront → smoke test; then prod for the same commit, if no newer commit has passed CI by then: `Check prod changes` plans prod and stops for the owner's approval only on a risky change, `Deploy prod` runs the same steps, and `Roll prod back` redeploys the previous release if it fails ([ADR-0009](adr/0009-automatic-prod-deploy.md)). The steps are one composite action, `.github/actions/deploy`, used by both jobs |

Deploy details:

- **Database migrations.** `apps/api/src/db/schema.ts` is the Drizzle schema; `pnpm --filter @gainframe/api db:generate` writes the SQL migration for a change into `apps/api/drizzle/`, and CI fails when the schema and the committed migrations disagree. The deploy reads the connection string from SSM, masks it, and runs `db:migrate` before `terraform apply`, so the release still serving runs against the new schema for a few minutes: every migration is backward compatible (add nullable columns or new tables; rename or drop only in a later release, after no deployed code uses the old shape). Migrations connect directly, not through Neon's pooler, as Neon recommends. After migrating, the runner sets the role's `statement_timeout` (8 s, below the 10 s Lambda timeout); a role default is the way Neon documents to give pooled connections a setting, since a session `SET` leaks between clients in transaction mode.
- **Release.** The commit SHA reaches the Lambda environment as `RELEASE` (the `release` Terraform variable; a local run reports `local`) and the web bundle as `NEXT_PUBLIC_RELEASE`, rendered as `<meta name="release">`.
- **Site upload.** Hashed assets under `_next/static` are uploaded first with `Cache-Control: public, max-age=31536000, immutable`; everything else with `no-cache`, so browsers revalidate HTML. Old hashed assets are removed only after the invalidation has completed.
- **Smoke test.** The page must carry the new release; `/api/health` must return 200 and its `x-request-id` must find its access line in the API log group within two minutes, with the same `release`; a direct invocation of the function with `{ "check": "database" }` must report the database as connected (the public route never queries it).
- **Prod.** Deploys without a person unless `Check prod changes` finds a plan that deletes or replaces a resource, a migration since the serving release that is not additive (`.github/scripts/risky-migrations.sh`), or no serving release to roll back to; the run then waits in the `prod-approval` Environment, which requires the owner and fails if that rule is missing. A failed prod deploy is rolled back to the release prod served before, with that release's code and action; the database is not rolled back, and a rollback whose plan deletes a resource stops with an error instead. The `prod` Environment allows only `main`. A job in an Environment gets the OIDC subject `repo:…:environment:prod`, which `gainframe-ci-apply`'s trust policy lists next to `ref:refs/heads/main`. An environment's first deploy skips migrations while its `database-url` parameter is missing or still the placeholder; the smoke test then fails until the owner sets it ([infra/envs/prod/README.md](../infra/envs/prod/README.md)).
- **Account ID.** Workflows build role ARNs from the `AWS_ACCOUNT_ID` repository secret. GitHub masks it in logs; the plan comment replaces it explicitly, because comments are not masked.
- **Plan role and SSM.** Refreshing an `aws_ssm_parameter` decrypts it, so `gainframe-ci-plan` has `kms:Decrypt` on the `aws/ssm` key, only through SSM and only for `/gainframe/*` parameters. Only collaborators can trigger it: fork pull requests get no OIDC token.

Workflow scripts:

- A command whose failure matters runs on its own, never inside a pipeline or a `$(...)` with other commands; a smoke test asserts the healthy result (200, then `database: connected` from the direct check), not just a response (L-014).
- AWS CLI results are parsed as JSON (`--output json` piped to `jq`); text output repeats values once per page (L-013).
- An identity or permission change (trust policy, IAM policy, secret) is verified from its real caller, a workflow run, not by reading the resource (L-012).
- Workflow logs are public. Terraform output, plan text and `GITHUB_ENV` values appear in them; only repository secrets are masked. Anything that must stay private is a secret, masked with `::add-mask::`, or not printed.

Actions are pinned to a full commit SHA. Workflow permissions default to `contents: read`; jobs add only what they need (`id-token: write` for OIDC, `pull-requests: write` for plan comments).

## Account limits

An account holds 50 MB of records by default (`syncConfig.accountMbMax`). The owner sees and changes the limit of single accounts in the Neon console: project, branch `production`, SQL Editor. A change counts from the account's next backup; rows refused before it are sent again within a day.

```sql
-- What each account uses, largest first. No limit_mb means the default.
select user_id, round(stored_bytes / 1000000.0, 2) as used_mb, limit_mb, backup_paused_at
from sync_state order by stored_bytes desc limit 50;

-- Another limit for one account; 0 stops its backup, null returns to the default.
update sync_state set limit_mb = 100 where user_id = 'PASTE-USER-ID';
```

`backup_paused_at` (M2-17) pauses an account whatever its limit: set it to `now()` to pause and to `null` to resume. `user_id` is the user's `sub` in Cognito (User pools, Users), where the email is. Lowering a limit deletes nothing: the account keeps what it holds and takes no more. Do not edit `server_version` or `stored_bytes`, which sync counts on.

## Admin account

The admin page ([ADR-0013](adr/0013-admin-function.md)) has a user pool of its own, `gainframe-<env>-admin`, with one account that only the owner creates. Once for each environment, in PowerShell (check `aws --version` first); the password typed here is used once, at the first sign-in, and needs at least 14 characters:

```powershell
cd C:\dev\gainframe
$env:AWS_PROFILE = "gainframe"
aws login --profile gainframe
$pool = aws cognito-idp list-user-pools --max-results 20 --query "UserPools[?Name=='gainframe-prod-admin'].Id" --output text
$email = Read-Host "Email of the admin account"
$password = Read-Host "One-time password"
aws cognito-idp admin-create-user --user-pool-id $pool --username $email --temporary-password $password --message-action SUPPRESS --user-attributes "Name=email,Value=$email" "Name=email_verified,Value=true" --query User.UserStatus
Remove-Variable email, password, pool
```

It prints `"FORCE_CHANGE_PASSWORD"`. Sign in at `https://gainframe.pages.dev/admin`, which leads to the page's own address in production ([ADR-0014](adr/0014-admin-address.md)). The first sign-in, within seven days, asks for a new password and sets up the authenticator app. If the authenticator is lost, delete the user (`aws cognito-idp admin-delete-user`) and create it again. No email is sent, so mask the email address before sharing a screenshot.

## Cost watch

- Budgets (management account, covers the whole organization): `monthly-5usd`, credits excluded so alerts reflect real usage even while credits pay the bill; alerts at USD 1 (actual), 5 (actual) and forecast > 5.
- Cost Anomaly Detection on (management account): AWS-created services monitor, daily email summary for anomalies above USD 1 (individual alerts require SNS; not worth a topic at this scale).
- AI spend is capped by per-user daily limits in `ai_usage` and, on Anthropic's API, by its prepaid balance (auto-reload off); AWS Budgets do not see it ([ADR-0008](adr/0008-anthropic-api-provider.md)).
- Cognito (`infra/modules/auth`) uses the Essentials plan, the cheapest with managed login: 10,000 monthly active users free per account, a free tier that does not expire at the end of the 12-month AWS Free Tier; Google sign-in counts as a direct or social sign-in, not as the 50-user federation tier ([Cognito pricing](https://aws.amazon.com/cognito/pricing/), [feature plans](https://docs.aws.amazon.com/cognito/latest/developerguide/cognito-sign-in-feature-plans.html)). Sign-up and reset emails use Cognito's own sender (daily quota), not SES. The pre sign-up trigger runs once per new user, inside the Lambda free tier. The Google OAuth client's ID and secret are SSM parameters the owner writes by hand (`/gainframe/<env>/google-client-id`, `google-client-secret`); Terraform reads them, so the secret is in the encrypted state but never in the repository.
- The admin page reads metrics with `GetMetricStatistics`, three calls each time it opens, inside the million free API requests a month. `GetMetricData` is billed from the first metric, so the function's role does not allow it ([CloudWatch pricing](https://aws.amazon.com/cloudwatch/pricing/)).
- Monitoring stays inside the free tier: up to 10 alarms and 10 custom metrics (metric filters create custom metrics), 1,000 SNS email notifications and 5 GB of log ingestion per month. No CloudWatch dashboards; saved queries are free.
- **Neon compute hours.** The free plan gives the project 100 CU-hours a month, shared by the `dev` and `production` branches; once they are used up, the compute is suspended until the next billing period, prod included ([Neon plans](https://neon.com/docs/introduction/plans)). A query wakes a branch for at least five minutes at 0.25 CU, so a job every 30 minutes around the clock costs about 30 CU-hours a month per branch. The nudge job therefore runs ten times an evening (about 6 a month per branch, L-080). A new schedule that queries the database states its cost here. The month's usage is on the project's dashboard in the Neon console.
- Check the Billing console at each milestone retro and note the month-to-date in STATUS.
- **GitHub Actions minutes.** Standard runners are free on a public repository, which this one is since 2026-11-15. While it was private, Actions was billed against bw's included compute (USD 12 a month), and once that was used up every workflow failed in seconds, including the required checks and the dev deploy (L-030). If the repository is ever private again, that limit applies. Each job is billed in whole minutes. Measured on 2026-11-15: the Device layout job took 10 minutes on all six devices (336 e2e tests on one worker), Check and build 2, Terraform checks and Secret scan under 1 each, Deploy 3, Terraform plan 1. Since 2026-12-22 the device tests run in one parallel job per device (1,464 tests took 18 minutes in one job), which repeats the setup of about two minutes in each. Keep the expensive matrix on `main`, and check usage under Settings → Billing at each milestone retro.
