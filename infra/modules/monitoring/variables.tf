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

variable "runtime_failure_log_groups" {
  description = "Log groups of functions without Errors and Throttles alarms, whose crashes and timeouts count toward the error-lines alarm instead. Not the pre sign-up trigger's: it refuses a sign-up by throwing."
  type        = map(string)
}
