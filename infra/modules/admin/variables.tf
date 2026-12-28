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
