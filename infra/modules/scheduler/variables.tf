variable "name" {
  description = "Resource name prefix, gainframe-<env>."
  type        = string
}

variable "jobs_function_arn" {
  description = "The jobs function (infra/modules/api) that each schedule invokes."
  type        = string
}
