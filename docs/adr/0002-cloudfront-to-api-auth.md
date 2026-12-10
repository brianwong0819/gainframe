# ADR-0002: CloudFront reaches the API through origin access control

- Status: accepted
- Date: 2026-11-03

## Context

CloudFront serves the site and forwards `/api/*` to a Lambda function URL. A function URL is a public HTTPS endpoint, so without a guard anyone who learns its host name can call the API directly, bypassing CloudFront (and any future CloudFront-level protection) and invoking the function at our cost. The ROADMAP requires the raw function URL to reject direct calls.

## Options considered

1. **Origin access control (OAC).** The function URL uses `AuthType AWS_IAM`; CloudFront signs every origin request with SigV4, and a resource policy lets only this distribution invoke the function. Direct calls fail at the IAM layer with 403 before the function runs, so they cost nothing and need no code. Constraints: CloudFront replaces the viewer's `Authorization` header with its own signature, so the client must send its Cognito token in another header; `PUT` and `POST` requests must carry the SHA-256 of the body in `x-amz-content-sha256` (Lambda does not accept unsigned payloads).
2. **`AuthType NONE` plus a secret header.** CloudFront adds a custom header holding a shared secret, and Hono rejects requests without it. The client uses a normal `Authorization` header and needs no body hash. Costs: every direct call still invokes the function; the secret lives in Terraform state and the CloudFront configuration and has to be rotated by hand; the check is application code that a refactor can break.

## Decision

Option 1: OAC with signing behaviour `always`, plus two Lambda permissions for `cloudfront.amazonaws.com` scoped to the distribution ARN (`lambda:InvokeFunctionUrl`, and `lambda:InvokeFunction` limited to invocations through the function URL), as the CloudFront documentation requires.

## Consequences

- The `/api/*` behaviour forwards viewer headers except `Host` (managed policy `AllViewerExceptHostHeader`); forwarding `Host` would break the signature.
- The web app calls the API through one fetch wrapper (`apps/web/src/api/client.ts`). It sends the Cognito access token in `x-gainframe-token`, never in `Authorization`, and adds `x-amz-content-sha256` (Web Crypto `SHA-256` of the exact body bytes) to every `PUT` and `POST`. The API's auth middleware (`apps/api/src/auth.ts`, M2-03) reads the token from that header and accepts only access tokens. Amended 2026-12-10 (M7-04): this ADR first named the ID token; the access token has been used since M2-03 ([ADR-0007](0007-sign-in-flow.md)).
- Meal photos travel in the body of `POST /api/food/estimate` as base64 JSON, so the client hashes bodies up to `FOOD_ESTIMATE_BODY_BYTES_MAX` (a shrunk JPEG plus about 1 KB). Amended 2026-12-10 (M7-04): this ADR first planned presigned S3 uploads; bw dropped them on 2026-11-24 (M3-03), since the estimate takes the photo in its request and no meal photo is kept on the server.
- Response streaming through OAC was checked at M6-03: it does not depend on the invoke mode, and the coach has a streaming function URL of its own behind the same OAC ([ADR-0012](0012-coach-streaming-function.md)), with its own pair of permissions.
- Verification: a request to the function URL itself returns 403; the same path through CloudFront returns 200.
