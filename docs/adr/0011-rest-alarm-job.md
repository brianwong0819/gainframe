# ADR-0011: Push the end of a rest from a waiting job, not an EventBridge schedule

- Status: accepted
- Date: 2026-12-03

## Context

M5-02 sends a Web Push to the lock screen when a rest ends ([ADR-0005](0005-ios-rest-timer.md), layer 3). Rests are short (60 to 180 s for most sets), the user moves the end with ±15 s taps, and a rest can end early (skipped, the set undone, the workout finished). The alert is useful only within a few seconds of the end.

The plan named a one-off EventBridge Scheduler schedule per rest. Its documentation gives schedules a precision of 60 seconds: a target set for 1:00 is invoked between 1:00:00 and 1:00:59 ([Schedule types](https://docs.aws.amazon.com/scheduler/latest/UserGuide/schedule-types.html)). Published measurements report invocations about 26 s after the scheduled minute for recurring schedules, and about 40 s after creation for a one-time schedule set in the past; we found no figure that shows seconds in `at()` being honoured. A 90-second rest would often be announced half a minute late.

## Options considered

1. **One EventBridge schedule per rest.** Least code; up to a minute late, and a short rest's schedule may already be in the past when it is created.
2. **A waiting job.** The API stores the rest's end and starts a jobs function with an asynchronous invocation; the job sleeps until the end, checking every 5 s that the stored end is still its own, and pushes on the second. One more function (same bundle, 15-minute timeout) and the `@aws-sdk/client-lambda` package.
3. **Both.** A schedule wakes a job a few minutes before a long rest ends, and short rests start the job at once. On time, but two mechanisms for one alert.

## Decision

Option 2 (`apps/api/src/notifications/rest-alarm.ts`, `infra/modules/api`). The table `rest_alarms` holds one row per user with the running rest's end and the device's wording; `PUT /api/notifications/rest` writes or clears it and starts the job. A job whose row no longer holds its end stops; the row is deleted when the alert is sent, so a repeated invocation sends nothing. A wait longer than the invocation (rests up to an hour) is handed to a new invocation 30 s before the timeout. Failed jobs are not retried, and events older than 60 s are dropped.

## Consequences

- The alert arrives within about a second of the end; a moved or ended rest stops its job within 5 s.
- Cost: a waiting job uses 256 MB for the length of the rest, about 30 GB-seconds for a two-minute rest, inside the Lambda free tier (400,000 GB-seconds a month) for a few hundred rests a day.
- Waiting jobs count toward the account's Lambda concurrency with the API. One user has at most one waiting job, plus one for at most 5 s after each change; the `jobs-throttles` alarm shows if this ever runs out. Amended 2026-12-28 (M7-49): a job is identified by the time its request was stored as well as by the end, since sending the same end twice kept two jobs waiting.
- No alert while the workout is on screen (2026-12-04): the device still sends the end when the rest starts, and the workout screen cancels it 5 s before the end if the page is visible, sending it again if the page hides in those seconds (`watchRestAlarm`). Sending only on hiding was rejected: iOS may suspend a page before `visibilitychange` fires ([WebKit bug 207256](https://bugs.webkit.org/show_bug.cgi?id=207256)), and a missed alert on a locked phone costs more than an extra one. A cancel always reaches the server before the job sends, so the service worker never has to drop a push, which iOS does not allow. On another tab the alert stays: the in-app cue and the pill live on the workout screen only.
- EventBridge Scheduler is still the plan for jobs at a time of day (M5-03 nudges, M5-06 weekly report); `infra/modules/scheduler` arrives with the first of them. Amended 2026-12-10 (M7-04): it arrived with M5-03 and invokes the same jobs function, which also runs the plateau analysis started after a sync (M5-05).
