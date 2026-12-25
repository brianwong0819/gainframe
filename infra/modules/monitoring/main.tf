# Alerts and saved queries ("Observability" in docs/architecture.md, runbook in
# docs/debugging.md). Every resource is free at this volume: the first 10
# alarms and 10 custom metrics of the account, 1,000 SNS email notifications a
# month, and query definitions.

# The alarms' one destination. The email subscription is created by hand,
# because it needs the owner's address and a confirmation click.
resource "aws_sns_topic" "alarms" {
  name = "${var.name}-alarms"
}

# Hono turns a thrown error into a 500 response, so Lambda's Errors metric never
# sees it; the logger's `error` lines do. No default value: a period without
# errors has no data point, and the alarm treats missing data as fine.
resource "aws_cloudwatch_log_metric_filter" "error_lines" {
  for_each = var.log_groups

  name           = "${var.name}-${each.key}-error-lines"
  log_group_name = each.value
  pattern        = "{ $.level = \"error\" }"

  metric_transformation {
    name      = "ErrorLines"
    namespace = "Gainframe/${var.name}"
    value     = "1"
    unit      = "Count"
  }
}

# A function without alarms of its own: its crashes and timeouts never reach the
# logger, so the lines the Lambda runtime writes for them count as error lines.
# REPORT and INIT_REPORT carry the status
# (https://docs.aws.amazon.com/lambda/latest/dg/lambda-runtime-environment.html);
# Invoke Error and the two Uncaught and Unhandled phrases are the Node.js
# runtime's own (https://github.com/aws/aws-lambda-nodejs-runtime-interface-client).
# One failure may match two lines, which the alarm does not mind.
locals {
  runtime_failures = [
    "Status: timeout",
    "Status: error",
    "Invoke Error",
    "Uncaught Exception",
    "Unhandled Promise Rejection",
  ]
  # The same without what a thrown answer may write: Invoke Error, and a status
  # of error that is not named a crash of the runtime.
  crashes = [
    "Status: timeout",
    "Uncaught Exception",
    "Unhandled Promise Rejection",
    "Runtime.ExitError",
    "Runtime.OutOfMemory",
  ]
  runtime_failure_filters = merge(
    { for key, group in var.runtime_failure_log_groups :
    key => { log_group = group, phrases = local.runtime_failures } },
    { for key, group in var.refusing_log_groups :
    key => { log_group = group, phrases = local.crashes } },
  )
}

resource "aws_cloudwatch_log_metric_filter" "runtime_failures" {
  for_each = local.runtime_failure_filters

  name           = "${var.name}-${each.key}-runtime-failures"
  log_group_name = each.value.log_group
  # `?` before each phrase: any of them.
  pattern = join(" ", [for phrase in each.value.phrases : "?\"${phrase}\""])

  metric_transformation {
    name      = "ErrorLines"
    namespace = "Gainframe/${var.name}"
    value     = "1"
    unit      = "Count"
  }
}

# Any error line: each one needs action (docs/architecture.md, log levels).
resource "aws_cloudwatch_metric_alarm" "error_lines" {
  alarm_name          = "${var.name}-error-lines"
  alarm_description   = "An error line was logged. Find it with the saved query errors, or runtime-failures for a crash or timeout."
  namespace           = "Gainframe/${var.name}"
  metric_name         = "ErrorLines"
  statistic           = "Sum"
  period              = 300
  evaluation_periods  = 1
  threshold           = 1
  comparison_operator = "GreaterThanOrEqualToThreshold"
  treat_missing_data  = "notBreaching"
  alarm_actions       = [aws_sns_topic.alarms.arn]
  ok_actions          = [aws_sns_topic.alarms.arn]

  depends_on = [
    aws_cloudwatch_log_metric_filter.error_lines,
    aws_cloudwatch_log_metric_filter.runtime_failures,
  ]
}

# Failures that never reach the logger: Errors counts crashes, init failures
# and timeouts; Throttles counts invocations refused at the concurrency limit.
locals {
  function_metrics = merge([
    for function, function_name in var.function_names : {
      for key, metric in { errors = "Errors", throttles = "Throttles" } :
      "${function}-${key}" => { function = function, function_name = function_name, metric = metric }
    }
  ]...)
}

resource "aws_cloudwatch_metric_alarm" "function" {
  for_each = local.function_metrics

  alarm_name          = "${var.name}-${each.key}"
  alarm_description   = "The ${each.value.function} function reported ${each.value.metric}. Its REPORT and error lines are in its log group."
  namespace           = "AWS/Lambda"
  metric_name         = each.value.metric
  dimensions          = { FunctionName = each.value.function_name }
  statistic           = "Sum"
  period              = 300
  evaluation_periods  = 1
  threshold           = 1
  comparison_operator = "GreaterThanOrEqualToThreshold"
  treat_missing_data  = "notBreaching"
  alarm_actions       = [aws_sns_topic.alarms.arn]
  ok_actions          = [aws_sns_topic.alarms.arn]
}

moved {
  from = aws_cloudwatch_metric_alarm.api["errors"]
  to   = aws_cloudwatch_metric_alarm.function["api-errors"]
}

moved {
  from = aws_cloudwatch_metric_alarm.api["throttles"]
  to   = aws_cloudwatch_metric_alarm.function["api-throttles"]
}

# Saved Logs Insights queries, in a folder named after the environment. A
# query definition stores no time range; pick it when running the query.
locals {
  queries = {
    by-request-id    = <<-EOT
      fields @timestamp, @log, level, msg, route, status, durationMs, errorName, errorMessage, causeMessage, causeCode, feature, outcome, stopReason, issuePaths, outputTokens, release
      | filter requestId = "REPLACE_WITH_REQUEST_ID"
      | sort @timestamp asc
    EOT
    errors           = <<-EOT
      fields @timestamp, @log, requestId, msg, route, errorName, errorMessage, causeMessage, causeCode, release
      | filter level = "error"
      | sort @timestamp desc
      | limit 100
    EOT
    runtime-failures = <<-EOT
      fields @timestamp, @log, @message
      | filter @message like /${join("|", distinct(concat(local.runtime_failures, local.crashes)))}/
      | sort @timestamp desc
      | limit 100
    EOT
    slowest-routes   = <<-EOT
      filter msg = "request"
      | stats count() as requests, avg(durationMs) as avgMs, pct(durationMs, 95) as p95Ms, max(durationMs) as maxMs by route
      | sort p95Ms desc
    EOT
  }
}

resource "aws_cloudwatch_query_definition" "this" {
  for_each = local.queries

  name            = "${var.name}/${each.key}"
  log_group_names = values(var.log_groups)
  query_string    = each.value
}
