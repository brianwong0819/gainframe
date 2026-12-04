variable "name" {
  description = "Resource name prefix, gainframe-<env>."
  type        = string
}

variable "function_names" {
  description = "The Lambda functions whose Errors and Throttles raise an alarm, by short name (api, jobs)."
  type        = map(string)
}

variable "log_groups" {
  description = "Log groups of the functions that log through apps/api/src/log.ts; each `error` line counts toward the alarm."
  type        = map(string)
}
