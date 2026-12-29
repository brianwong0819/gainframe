# ADR-0013: Give the admin page a user pool and a function of its own

- Status: accepted
- Date: 2026-12-29, amended 2026-12-29

## Context

bw wants one small page that shows the app's use and lets the owner change who may use AI, how much an account may back up, and whether its backup runs, instead of opening AWS and Neon for it (2026-12-29). bw chose a new, separate admin account. The page reads the list of users with their emails and changes other people's accounts, which nothing in the app can do today: every route of the API is scoped to the caller's own `sub`, and the API's role cannot change a group.

What the current documentation says:

- With MFA required, managed login asks a user to set up a one-time-password app at the first sign-in ([Adding MFA to a user pool](https://docs.aws.amazon.com/cognito/latest/developerguide/user-pool-settings-mfa.html)).
- Essentials, the cheapest plan with managed login, has 10,000 free monthly active users an account ([Cognito pricing](https://aws.amazon.com/cognito/pricing/)).

## Options considered

1. **An `admin` group in the app's user pool, and routes in the API.** Little to add, but the app's sign-up, password reset by email and Google sign-in would all lead to the admin account, and the API's role, which serves every user, would hold the permission to put anyone in the `ai` group.
2. **A second user pool, with the routes in the API.** Separates the accounts but not the permission.
3. **A second user pool and a function of its own.** The admin function has its own bundle, role and log group, behind `/api/admin/*`. One more pool, function, URL and pair of invoke permissions; nothing billed while idle.
4. **No page.** The Neon SQL editor and the Cognito console, as until now.

## Decision

Option 3. `infra/modules/admin` holds the pool, its client, the function and its role.

- **The account.** The pool has no sign-up: the owner creates the one account with the AWS CLI ("Admin account" in [infra.md](../infra.md)). Password and a code from an authenticator app at every sign-in, no reset by email, no Google.
- **The session.** An access token of one hour, kept for the browser tab only; the refresh token is dropped.

  _Amended 2026-12-29 (M2-24):_ bw had to sign in with password and code at every opening of the installed page, since iOS ends the tab with it. The page now keeps the refresh token on the device and renews the access token with it for 7 days from the sign-in. Signing out deletes both and revokes the refresh token; an access token copied before that still works for the rest of its hour, because the function checks signatures and does not ask Cognito. What makes this acceptable: the page has an origin of its own (ADR-0014) with no third-party script, a Content-Security-Policy that names its own scripts, and Cognito's sign-in still asks for password and code.
- **The function.** It accepts only tokens signed by the admin pool for its own client; a token of the app's pool is refused whatever it claims. Everything but `/api/admin/health` needs one. The API function does not serve these routes.
- **The permissions.** The role may read and change what the page shows and nothing else; each task that adds a route adds the permission it needs.

## Consequences

- A fault in the app's API cannot be used to change who may use AI, and a fault in the admin function does not reach the app.
- Losing the authenticator means deleting the account and creating it again with the CLI.
- The function's `error` lines, crashes and timeouts count toward the error-lines alarm; it has no alarms of its own, since the ten free ones are in use.
