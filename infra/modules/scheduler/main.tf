# Jobs at a time of day (M5-03 onward): EventBridge Scheduler invokes the jobs
# function (infra/modules/api) with a fixed event, which apps/api/src/lambda.ts
# routes to the job. Schedules fire within a minute of their time, which is
# fine for these jobs but not for the rest alarm (ADR-0011). Scheduler is free
# for the first 14 million invocations a month
# (https://aws.amazon.com/eventbridge/pricing/).

data "aws_iam_policy_document" "assume_scheduler" {
  statement {
    actions = ["sts:AssumeRole"]
    principals {
      type        = "Service"
      identifiers = ["scheduler.amazonaws.com"]
    }
    # Only schedules in this account may use the role (confused deputy).
    condition {
      test     = "StringEquals"
      variable = "aws:SourceAccount"
      values   = [data.aws_caller_identity.current.account_id]
    }
  }
}

data "aws_caller_identity" "current" {}

resource "aws_iam_role" "scheduler" {
  name               = "${var.name}-scheduler"
  assume_role_policy = data.aws_iam_policy_document.assume_scheduler.json
}

data "aws_iam_policy_document" "scheduler" {
  statement {
    sid       = "InvokeJobs"
    actions   = ["lambda:InvokeFunction"]
    resources = [var.jobs_function_arn]
  }
}

resource "aws_iam_role_policy" "scheduler" {
  name   = "${var.name}-scheduler"
  role   = aws_iam_role.scheduler.id
  policy = data.aws_iam_policy_document.scheduler.json
}

# The nudge job (M5-03, apps/api/src/notifications/nudges.ts) every half hour
# from 18:00 to 22:30 Malaysia time, the hours in which the rule can push
# (`proteinPace`, `proteinNudgeWindow`; a test keeps the two in step). It does
# not run around the clock, because each run wakes the database for at least
# five minutes and the free plan's compute hours are shared by dev and prod
# ("Cost watch" in docs/infra.md, L-080). The job still checks each user's own
# time zone, so a user far from Malaysia's gets no evening push.
# A missed run is not retried; the next one is 30 minutes later.
resource "aws_scheduler_schedule" "nudges" {
  name                         = "${var.name}-nudges"
  description                  = "Evening protein nudge, every 30 minutes from 18:00 to 22:30 Malaysia time."
  schedule_expression          = "cron(0/30 18-22 * * ? *)"
  schedule_expression_timezone = "Asia/Kuala_Lumpur"

  flexible_time_window {
    mode = "OFF"
  }

  target {
    arn      = var.jobs_function_arn
    role_arn = aws_iam_role.scheduler.arn
    input    = jsonencode({ job = "nudges" })

    retry_policy {
      maximum_retry_attempts       = 0
      maximum_event_age_in_seconds = 60
    }
  }
}

# The weekly report (M5-06, apps/api/src/jobs/weekly.ts) on Monday at 08:00
# Malaysia time. The job works out each user's last full week in their own
# time zone. A missed run is not retried by the schedule; the job skips weeks
# already stored, so a manual invocation catches up.
resource "aws_scheduler_schedule" "weekly" {
  name                         = "${var.name}-weekly"
  description                  = "Weekly report, Monday 08:00 Malaysia time."
  schedule_expression          = "cron(0 8 ? * MON *)"
  schedule_expression_timezone = "Asia/Kuala_Lumpur"

  flexible_time_window {
    mode = "OFF"
  }

  target {
    arn      = var.jobs_function_arn
    role_arn = aws_iam_role.scheduler.arn
    input    = jsonencode({ job = "weekly" })

    retry_policy {
      maximum_retry_attempts       = 0
      maximum_event_age_in_seconds = 60
    }
  }
}
