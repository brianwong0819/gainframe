# The API: one Lambda function running the Hono app, reachable only through
# CloudFront (the function URL uses AWS_IAM auth; see ADR-0002), and the jobs
# function, the same bundle with a longer timeout, which runs work the API
# starts without waiting for it (the rest alarm job, M5-02).

data "archive_file" "handler" {
  type        = "zip"
  source_dir  = var.source_dir
  output_path = "${var.source_dir}.zip"
}

# Terraform writes a placeholder once; the owner sets the real value with the
# AWS CLI. A write-only argument keeps the value out of the Terraform state.
# value_wo_version is ignored after creation: an imported parameter has none in
# state, and a planned change would overwrite the owner's value with the
# placeholder.
resource "aws_ssm_parameter" "database_url" {
  name             = "${var.ssm_prefix}/database-url"
  description      = "Postgres connection string for the API (Neon, pooled)."
  type             = "SecureString"
  value_wo         = "placeholder"
  value_wo_version = 1

  lifecycle {
    ignore_changes = [value_wo_version]
  }
}

# The key the API calls Claude with on Anthropic's API (apps/api/src/ai/claude.ts,
# ADR-0008). Set by the owner in the same way as the database URL.
resource "aws_ssm_parameter" "anthropic_api_key" {
  name             = "${var.ssm_prefix}/anthropic-api-key"
  description      = "Anthropic API key for the API's AI calls."
  type             = "SecureString"
  value_wo         = "placeholder"
  value_wo_version = 1

  lifecycle {
    ignore_changes = [value_wo_version]
  }
}

# The VAPID key the API signs Web Push requests with (RFC 8292,
# apps/api/src/notifications/web-push.ts). Terraform generates it once: the
# ephemeral key never reaches the plan or the state, and value_wo_version is
# not raised, so later applies keep the stored key. A new key would invalidate
# every device's subscription.
ephemeral "tls_private_key" "vapid" {
  algorithm   = "ECDSA"
  ecdsa_curve = "P256"
}

resource "aws_ssm_parameter" "vapid_private_key" {
  name             = "${var.ssm_prefix}/vapid-private-key"
  description      = "VAPID private key (P-256, PKCS#8 PEM) for the API's Web Push requests."
  type             = "SecureString"
  value_wo         = ephemeral.tls_private_key.vapid.private_key_pem_pkcs8
  value_wo_version = 1
}

resource "aws_cloudwatch_log_group" "api" {
  name              = "/aws/lambda/${var.name}-api"
  retention_in_days = var.log_retention_days
}

resource "aws_cloudwatch_log_group" "coach" {
  name              = "/aws/lambda/${var.name}-coach"
  retention_in_days = var.log_retention_days
}

resource "aws_cloudwatch_log_group" "jobs" {
  name              = "/aws/lambda/${local.jobs_function_name}"
  retention_in_days = var.log_retention_days
}

locals {
  # Named rather than referenced: the jobs function's own environment holds
  # it, for a job that hands its wait to a new invocation.
  jobs_function_name = "${var.name}-jobs"

  environment = {
    DATABASE_URL_PARAMETER      = aws_ssm_parameter.database_url.name
    AUTH_CONFIG_PARAMETER       = "${var.ssm_prefix}/auth-config"
    ANTHROPIC_API_KEY_PARAMETER = aws_ssm_parameter.anthropic_api_key.name
    VAPID_PRIVATE_KEY_PARAMETER = aws_ssm_parameter.vapid_private_key.name
    JOBS_FUNCTION_NAME          = local.jobs_function_name
    NODE_OPTIONS                = "--enable-source-maps"
    RELEASE                     = var.release
  }
}

data "aws_iam_policy_document" "assume_lambda" {
  statement {
    actions = ["sts:AssumeRole"]

    principals {
      type        = "Service"
      identifiers = ["lambda.amazonaws.com"]
    }
  }
}

resource "aws_iam_role" "api" {
  name               = "${var.name}-api"
  assume_role_policy = data.aws_iam_policy_document.assume_lambda.json
}

data "aws_iam_policy_document" "api" {
  statement {
    sid     = "WriteOwnLogs"
    actions = ["logs:CreateLogStream", "logs:PutLogEvents"]
    resources = [
      "${aws_cloudwatch_log_group.api.arn}:*",
      "${aws_cloudwatch_log_group.coach.arn}:*",
      "${aws_cloudwatch_log_group.jobs.arn}:*",
    ]
  }

  # The API starts jobs, and a job hands a long wait to a new invocation.
  statement {
    sid       = "StartJobs"
    actions   = ["lambda:InvokeFunction"]
    resources = ["arn:aws:lambda:${data.aws_region.current.region}:${data.aws_caller_identity.current.account_id}:function:${local.jobs_function_name}"]
  }

  # SecureString values are encrypted with the AWS managed key aws/ssm, whose
  # key policy already lets account principals decrypt through SSM.
  statement {
    sid     = "ReadOwnParameters"
    actions = ["ssm:GetParameter"]
    resources = [
      aws_ssm_parameter.database_url.arn,
      aws_ssm_parameter.anthropic_api_key.arn,
      aws_ssm_parameter.vapid_private_key.arn,
    ]
  }

  # Written by the auth module; named here rather than referenced (see its comment).
  statement {
    sid       = "ReadAuthConfig"
    actions   = ["ssm:GetParameter"]
    resources = ["arn:aws:ssm:${data.aws_region.current.region}:${data.aws_caller_identity.current.account_id}:parameter${var.ssm_prefix}/auth-config"]
  }

  # Claude through Bedrock's Messages API endpoint when it is the configured
  # provider (apps/api/src/ai/claude.ts), limited to the models in `ai_models`.
  statement {
    sid       = "CallClaude"
    actions   = ["bedrock-mantle:CreateInference"]
    resources = ["arn:aws:bedrock-mantle:${data.aws_region.current.region}:${data.aws_caller_identity.current.account_id}:project/*"]

    condition {
      test     = "StringEquals"
      variable = "bedrock-mantle:Model"
      values   = var.ai_models
    }
  }
}

data "aws_region" "current" {}

data "aws_caller_identity" "current" {}

resource "aws_iam_role_policy" "api" {
  name   = "${var.name}-api"
  role   = aws_iam_role.api.id
  policy = data.aws_iam_policy_document.api.json
}

resource "aws_lambda_function" "api" {
  function_name    = "${var.name}-api"
  role             = aws_iam_role.api.arn
  runtime          = "nodejs24.x"
  architectures    = ["arm64"]
  handler          = "index.handler"
  filename         = data.archive_file.handler.output_path
  source_code_hash = data.archive_file.handler.output_base64sha256
  memory_size      = 512
  # An AI call may take two attempts of the feature's timeout (apps/api/src/ai/config.ts);
  # CloudFront gives up on the origin after 30 s.
  timeout = 30

  environment {
    variables = local.environment
  }

  logging_config {
    log_format = "Text"
    log_group  = aws_cloudwatch_log_group.api.name
  }

  depends_on = [aws_iam_role_policy.api]
}

resource "aws_lambda_function_url" "api" {
  function_name      = aws_lambda_function.api.function_name
  authorization_type = "AWS_IAM"
}

# The coach's answers (POST /api/coach, ADR-0012): the same bundle and role,
# with a streamed function URL. Its own function, so the API keeps buffered
# responses and its 30 s timeout. The timeout covers the answer's budget
# (`aiConfig.coach.answerTimeoutMs`, 60 s) with room for the database reads;
# a stream is billed until it ends, even if the viewer has gone.
resource "aws_lambda_function" "coach" {
  function_name    = "${var.name}-coach"
  role             = aws_iam_role.api.arn
  runtime          = "nodejs24.x"
  architectures    = ["arm64"]
  handler          = "index.coachHandler"
  filename         = data.archive_file.handler.output_path
  source_code_hash = data.archive_file.handler.output_base64sha256
  memory_size      = 512
  timeout          = 75

  environment {
    variables = local.environment
  }

  logging_config {
    log_format = "Text"
    log_group  = aws_cloudwatch_log_group.coach.name
  }

  depends_on = [aws_iam_role_policy.api]
}

resource "aws_lambda_function_url" "coach" {
  function_name      = aws_lambda_function.coach.function_name
  authorization_type = "AWS_IAM"
  invoke_mode        = "RESPONSE_STREAM"
}

# Runs the events the API sends it with an asynchronous invocation. Lambda's
# longest timeout, so a rest alarm job waits up to 15 minutes before handing
# over. A failed job is not retried: a late rest alarm is worth nothing.
resource "aws_lambda_function" "jobs" {
  function_name    = local.jobs_function_name
  role             = aws_iam_role.api.arn
  runtime          = "nodejs24.x"
  architectures    = ["arm64"]
  handler          = "index.handler"
  filename         = data.archive_file.handler.output_path
  source_code_hash = data.archive_file.handler.output_base64sha256
  # A waiting job only sleeps and reads one row; billed by memory and time.
  memory_size = 256
  timeout     = 900

  environment {
    variables = local.environment
  }

  logging_config {
    log_format = "Text"
    log_group  = aws_cloudwatch_log_group.jobs.name
  }

  depends_on = [aws_iam_role_policy.api]
}

resource "aws_lambda_function_event_invoke_config" "jobs" {
  function_name                = aws_lambda_function.jobs.function_name
  maximum_retry_attempts       = 0
  maximum_event_age_in_seconds = 60
}
