# The owner's admin page (ADR-0013): a user pool with no sign-up, and a function
# with its own role behind /api/admin/*, so that the app's API never holds the
# permission to read the list of users or to change who may use AI.

# --- The owner's account ---

# Essentials is the cheapest plan with managed login. One monthly user is far
# inside its free tier (docs/infra.md, "Cost watch").
resource "aws_cognito_user_pool" "admin" {
  name           = "${var.name}-admin"
  user_pool_tier = "ESSENTIALS"

  # Unlike the app's pool: it holds one account the owner can create again, and a
  # rollback to a release from before this module must be able to remove it.
  deletion_protection = "INACTIVE"

  username_attributes      = ["email"]
  auto_verified_attributes = ["email"]

  username_configuration {
    case_sensitive = false
  }

  # Accounts are created with the AWS CLI only (docs/infra.md, "Admin account").
  admin_create_user_config {
    allow_admin_create_user_only = true
  }

  password_policy {
    minimum_length                   = 14
    require_lowercase                = false
    require_numbers                  = false
    require_symbols                  = false
    require_uppercase                = false
    temporary_password_validity_days = 7
  }

  # A code from an authenticator app at every sign-in, set up at the first one.
  mfa_configuration = "ON"
  software_token_mfa_configuration {
    enabled = true
  }

  # No reset by email: whoever reads the owner's mail must not get in.
  account_recovery_setting {
    recovery_mechanism {
      name     = "admin_only"
      priority = 1
    }
  }

  email_configuration {
    email_sending_account = "COGNITO_DEFAULT"
  }
}

resource "aws_cognito_user_pool_domain" "admin" {
  domain                = "${var.name}-admin"
  user_pool_id          = aws_cognito_user_pool.admin.id
  managed_login_version = 2
}

resource "aws_cognito_user_pool_client" "admin" {
  name         = "${var.name}-admin"
  user_pool_id = aws_cognito_user_pool.admin.id

  # A public client with PKCE, as the app's (infra/modules/auth).
  generate_secret                      = false
  allowed_oauth_flows_user_pool_client = true
  allowed_oauth_flows                  = ["code"]
  allowed_oauth_scopes                 = ["openid"]
  supported_identity_providers         = ["COGNITO"]
  callback_urls                        = var.callback_urls
  explicit_auth_flows                  = ["ALLOW_REFRESH_TOKEN_AUTH"]

  # The page renews its access token with the refresh token, so the owner signs
  # in again once it ends, counted from the sign-in. The sign-in card names the
  # days (`admin.signIn.ends`).
  access_token_validity  = 60
  id_token_validity      = 60
  refresh_token_validity = 7
  token_validity_units {
    access_token  = "minutes"
    id_token      = "minutes"
    refresh_token = "days"
  }

  prevent_user_existence_errors = "ENABLED"
  enable_token_revocation       = true
}

# Managed login renders only for an app client with a style.
resource "aws_cognito_managed_login_branding" "admin" {
  client_id    = aws_cognito_user_pool_client.admin.id
  user_pool_id = aws_cognito_user_pool.admin.id

  use_cognito_provided_values = true
}

data "aws_region" "current" {}

data "aws_caller_identity" "current" {}

# What the function needs to verify the owner's tokens. A parameter, not an
# environment variable: the client's callback URLs name the CloudFront domain,
# which depends on the function.
resource "aws_ssm_parameter" "auth_config" {
  name        = local.auth_config_parameter
  description = "Issuer and client ID of the admin user pool, read by the admin function at cold start."
  type        = "String"
  value = jsonencode({
    issuer   = "https://cognito-idp.${data.aws_region.current.region}.amazonaws.com/${aws_cognito_user_pool.admin.id}"
    clientId = aws_cognito_user_pool_client.admin.id
  })
}

# --- The function ---

locals {
  auth_config_parameter = "${var.ssm_prefix}/admin-auth-config"
  parameter_arn_prefix  = "arn:aws:ssm:${data.aws_region.current.region}:${data.aws_caller_identity.current.account_id}:parameter"
}

data "archive_file" "handler" {
  type        = "zip"
  source_dir  = var.source_dir
  output_path = "${var.source_dir}.zip"
}

resource "aws_cloudwatch_log_group" "admin" {
  name              = "/aws/lambda/${var.name}-admin"
  retention_in_days = var.log_retention_days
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

resource "aws_iam_role" "admin" {
  name               = "${var.name}-admin"
  assume_role_policy = data.aws_iam_policy_document.assume_lambda.json
}

data "aws_iam_policy_document" "admin" {
  statement {
    sid       = "WriteOwnLogs"
    actions   = ["logs:CreateLogStream", "logs:PutLogEvents"]
    resources = ["${aws_cloudwatch_log_group.admin.arn}:*"]
  }

  # The auth config is named rather than referenced: it depends on the function.
  # The connection string is encrypted with the AWS managed key aws/ssm, whose
  # key policy already lets account principals decrypt through SSM.
  statement {
    sid     = "ReadOwnParameters"
    actions = ["ssm:GetParameter"]
    resources = [
      "${local.parameter_arn_prefix}${local.auth_config_parameter}",
      "${local.parameter_arn_prefix}${var.database_url_parameter}",
    ]
  }

  # The app's user pool: its list of users and who is in its groups. Its only
  # group is `ai`.
  statement {
    sid = "ReadUsersAndChangeAiGroup"
    actions = [
      "cognito-idp:ListUsers",
      "cognito-idp:ListUsersInGroup",
      "cognito-idp:AdminAddUserToGroup",
      "cognito-idp:AdminRemoveUserFromGroup",
    ]
    resources = [var.app_user_pool_arn]
  }

  # CloudWatch has no resource-level permission for reading metrics. This call
  # is in the free tier; GetMetricData never is, so it is not allowed.
  statement {
    sid       = "ReadMetrics"
    actions   = ["cloudwatch:GetMetricStatistics"]
    resources = ["*"]
  }
}

resource "aws_iam_role_policy" "admin" {
  name   = "${var.name}-admin"
  role   = aws_iam_role.admin.id
  policy = data.aws_iam_policy_document.admin.json
}

resource "aws_lambda_function" "admin" {
  function_name    = "${var.name}-admin"
  role             = aws_iam_role.admin.arn
  runtime          = "nodejs24.x"
  architectures    = ["arm64"]
  handler          = "index.handler"
  filename         = data.archive_file.handler.output_path
  source_code_hash = data.archive_file.handler.output_base64sha256
  memory_size      = 512
  timeout          = 30

  environment {
    variables = {
      AUTH_CONFIG_PARAMETER  = local.auth_config_parameter
      DATABASE_URL_PARAMETER = var.database_url_parameter
      APP_AUTH_ISSUER        = var.app_auth_issuer
      REQUEST_FUNCTIONS      = join(",", var.request_function_names)
      ERROR_NAMESPACE        = var.error_namespace
      NODE_OPTIONS           = "--enable-source-maps"
      RELEASE                = var.release
    }
  }

  logging_config {
    log_format = "Text"
    log_group  = aws_cloudwatch_log_group.admin.name
  }

  depends_on = [aws_iam_role_policy.admin]
}

resource "aws_lambda_function_url" "admin" {
  function_name      = aws_lambda_function.admin.function_name
  authorization_type = "AWS_IAM"
}
