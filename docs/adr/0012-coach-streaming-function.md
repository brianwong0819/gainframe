# ADR-0012: Stream the coach's answers from a function of its own

- Status: accepted
- Date: 2026-12-07

## Context

M6-03 connects the coach to the model. bw chose streamed answers (text appears as the model writes it) and a conversation kept on the device (2026-12-07). The API function runs Hono through `handle` from `@hono/aws-lambda` behind a function URL in the default `BUFFERED` invoke mode, so a response leaves only when it is complete. An answer that reads the user's data takes several model calls (up to four rounds of tool calls, then the answer) and can pass the API's 30 s timeout.

What the current documentation says:

- A function URL in `RESPONSE_STREAM` mode invokes the function with `InvokeWithResponseStream`; all invocations through the URL stream until the mode is changed back, while a direct `Invoke` call is still buffered ([Invoking a response streaming enabled function using Lambda function URLs](https://docs.aws.amazon.com/lambda/latest/dg/config-rs-invoke-furls.html)).
- Streaming is supported on the Node.js managed runtimes, up to 200 MB a response; the first 6 MB has uncapped bandwidth. A stream is billed for the function's full duration and is not stopped when the client disconnects ([Response streaming for Lambda functions](https://docs.aws.amazon.com/lambda/latest/dg/configuration-response-streaming.html)).
- Origin access control for a function URL needs `AuthType` `AWS_IAM` and the body's SHA-256 in `x-amz-content-sha256` on `POST` and `PUT`; nothing in it depends on the invoke mode ([Restrict access to an AWS Lambda function URL origin](https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/private-content-restricting-access-to-lambda.html)). The site already uses it ([ADR-0002](0002-cloudfront-to-api-auth.md)).
- `@hono/aws-lambda` 1.0.2 exports `streamHandle`, which wraps the app in `awslambda.streamifyResponse`.

## Options considered

1. **Stream the whole API function.** No new resource, but every route and the deploy's direct checks (`{ "check": "database" }`, `{ "check": "ai" }`) move to the streaming handler, and the coach shares the API's 30 s timeout or raises it for every route.
2. **A coach function of its own.** The same bundle and role with the handler `index.coachHandler` (`streamHandle` over the same Hono app), a function URL in `RESPONSE_STREAM` mode, and a CloudFront behaviour for `/api/coach` ahead of `/api/*`. One more function, URL, log group and pair of invoke permissions; nothing billed while idle.
3. **No streaming.** Return the whole answer at once; bw chose streaming.

## Decision

Option 2 (bw chose it on 2026-12-07). `infra/modules/api` adds the `coach` function (512 MB, 75 s timeout, above the answer's 60 s budget in `aiConfig.coach`), and `infra/modules/site` adds its origin, with a 60 s response timeout, and the `/api/coach` behaviour, uncompressed so each event leaves as it is written. The route itself is part of the shared app, so the API function and `dev.ts` serve it too, buffered. The deploy's smoke test checks that `POST /api/coach` without a token returns the API's 401 through CloudFront.

## Consequences

- Sync, food and the deploy's direct checks keep the buffered handler and its 30 s timeout.
- The coach's server-sent events reach the device as they are written. A device that leaves mid-answer does not stop the function; the answer's 60 s budget bounds what that costs.
- The coach's `error` log lines count toward the error-lines alarm (its log group joins `log_groups`). It gets no `Errors` and `Throttles` alarms of its own: the account's ten free alarms are in use by dev and prod; a crash or timeout shows in its log group and in the device's `error` event or broken stream. Amended 2026-12-22 (M7-13): the lines the Lambda runtime writes for a crash or a timeout now count toward the error-lines alarm too. Throttled requests write no line, so they still raise no alarm.
- Cost: an answer runs for about the model's time, a few to about 20 seconds at 512 MB, inside the Lambda free tier (400,000 GB-seconds a month) at the coach's cap of 30 answers per user a day.
