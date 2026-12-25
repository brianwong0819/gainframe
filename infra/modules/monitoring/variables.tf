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
  description = "Log groups of functions without Errors and Throttles alarms, whose crashes and timeouts count toward the error-lines alarm instead."
  type        = map(string)
}

variable "refusing_log_groups" {
  description = "As runtime_failure_log_groups, for a function that answers by throwing (the pre sign-up trigger refuses a sign-up that way): the runtime's Invoke Error line is an answer there, so only crashes and timeouts count."
  type        = map(string)
}
