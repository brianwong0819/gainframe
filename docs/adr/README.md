# Architecture decision records

Each record states a decision that shaped the system, the options weighed and what follows from it. Records are not rewritten when the code moves on: a later change is added as a dated "Amended" note in the record, and a reversed decision is marked "superseded by" its successor, which links back. Start a new record from [0000-template.md](0000-template.md).

Last audited against the code on 2026-12-10 (ROADMAP M7-04).

| ADR | Decision | Status | Date |
|---|---|---|---|
| [0001](0001-aws-account-model.md) | Activate AWS advanced features on the 2026 account plan, so the workload account can use `ap-southeast-1` | accepted | 2026-11-02 |
| [0002](0002-cloudfront-to-api-auth.md) | CloudFront reaches the API's function URLs through origin access control; the token travels in `x-gainframe-token` | accepted, amended 2026-12-10 | 2026-11-03 |
| [0003](0003-data-model-and-sync.md) | Local-first data: row-level last writer wins, a transactional outbox, push and pull by a per-user server version | accepted, amended 2026-11-22 to 2026-12-10 | 2026-11-08 |
| [0004](0004-pwa-over-native.md) | Ship a progressive web app, not a native iOS app | accepted | 2026-11-08 |
| [0005](0005-ios-rest-timer.md) | The rest timer in three layers: the page, a correct state on return, and a Web Push while hidden | accepted, amended 2026-12-10 | 2026-11-07 |
| [0006](0006-strength-standing.md) | Strength standing from a percentile table derived from OpenPowerlifting | accepted, amended 2026-12-22 | 2026-11-13 |
| [0007](0007-sign-in-flow.md) | Sign in by a full-page redirect with PKCE; the session is a device setting; one account per email | accepted, amended 2026-12-10 | 2026-11-22 |
| [0008](0008-anthropic-api-provider.md) | Call Claude through Anthropic's API while Bedrock does not offer Claude Haiku 5.5 to the account | accepted, amended 2026-12-10 | 2026-11-25 |
| [0009](0009-automatic-prod-deploy.md) | Deploy prod after every dev deploy; stop for the owner only on a risky change; roll back on failure | accepted | 2026-11-27 |
| [0010](0010-web-push-sender.md) | Send Web Push with Node's crypto and a VAPID key that Terraform generates | accepted | 2026-12-03 |
| [0011](0011-rest-alarm-job.md) | Push the end of a rest from a waiting jobs function, not an EventBridge schedule | accepted, amended 2026-12-10 | 2026-12-03 |
| [0012](0012-coach-streaming-function.md) | Stream the coach's answers from a function of its own | accepted, amended 2026-12-22 | 2026-12-07 |
| [0013](0013-admin-function.md) | Give the admin page a user pool and a function of its own | accepted, amended 2026-12-29 | 2026-12-29 |
| [0014](0014-admin-address.md) | Give the admin page an address of its own | accepted | 2026-12-29 |

No record is superseded. Amendments so far refine a decision as it was built; none reverses one.
