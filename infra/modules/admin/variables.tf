variable "name" {
  description = "Resource name prefix, gainframe-<env>."
  type        = string
}

variable "ssm_prefix" {
  description = "SSM Parameter Store path for this environment, /gainframe/<env>."
  type        = string
}

variable "source_dir" {
  description = "Directory holding the bundled admin handler (apps/api/dist/admin)."
  type        = string
}

variable "log_retention_days" {
  type = number
}

variable "release" {
  description = "Git SHA of the deployed build, logged on every line as `release`."
  type        = string
}

variable "callback_urls" {
  description = "Pages managed login may redirect back to with an authorization code."
  type        = list(string)
}

variable "database_url_parameter" {
  description = "SSM parameter with the API's connection string, which the admin function uses too."
  type        = string
}

variable "app_user_pool_arn" {
  description = "The app's user pool, whose users the page lists and whose `ai` group it changes."
  type        = string
}

variable "app_auth_issuer" {
  description = "Issuer of the app's user pool; its last segment is the pool ID."
  type        = string
}

variable "request_function_names" {
  description = "Functions whose invocations the page counts as requests."
  type        = list(string)
}

variable "error_namespace" {
  description = "CloudWatch namespace of the ErrorLines metric (infra/modules/monitoring)."
  type        = string
}
