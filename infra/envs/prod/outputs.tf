output "site_url" {
  value = "https://${module.site.domain_name}"
}

output "site_bucket" {
  value = module.site.bucket
}

output "distribution_id" {
  value = module.site.distribution_id
}

output "admin_url" {
  value = "https://${module.site.admin_domain_name}/admin"
}

output "admin_distribution_id" {
  value = module.site.admin_distribution_id
}

output "api_function_url" {
  description = "Direct calls must be rejected with 403; only CloudFront may invoke it."
  value       = module.api.function_url
}

output "api_function_name" {
  description = "The deploy smoke test invokes it directly for the database check."
  value       = module.api.function_name
}

output "api_log_group" {
  value = module.api.log_group
}

output "database_url_parameter" {
  value = module.api.database_url_parameter
}

# The web build reads these after apply. The IDs are not secret (the app ships
# them), but they stay out of the public deploy log.
output "auth_client_id" {
  value     = module.auth.client_id
  sensitive = true
}

output "auth_user_pool_id" {
  value     = module.auth.user_pool_id
  sensitive = true
}

output "admin_client_id" {
  value     = module.admin.client_id
  sensitive = true
}

output "admin_user_pool_id" {
  value     = module.admin.user_pool_id
  sensitive = true
}

output "admin_domain_origin" {
  value = module.admin.domain_origin
}

output "auth_domain_origin" {
  value = module.auth.domain_origin
}

output "alarm_topic_arn" {
  description = "Subscribe an email address by hand (docs/debugging.md)."
  value       = module.monitoring.alarm_topic_arn
  sensitive   = true
}
