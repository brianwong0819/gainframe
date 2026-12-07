output "function_name" {
  value = aws_lambda_function.api.function_name
}

output "jobs_function_name" {
  value = aws_lambda_function.jobs.function_name
}

output "jobs_log_group" {
  value = aws_cloudwatch_log_group.jobs.name
}

output "function_url" {
  value = aws_lambda_function_url.api.function_url
}

output "database_url_parameter" {
  value = aws_ssm_parameter.database_url.name
}

output "log_group" {
  value = aws_cloudwatch_log_group.api.name
}

output "role_name" {
  description = "The function's role; the auth module grants it account deletion on its user pool."
  value       = aws_iam_role.api.name
}

output "jobs_function_arn" {
  value = aws_lambda_function.jobs.arn
}

output "coach_function_name" {
  value = aws_lambda_function.coach.function_name
}

output "coach_function_url" {
  value = aws_lambda_function_url.coach.function_url
}

output "coach_log_group" {
  value = aws_cloudwatch_log_group.coach.name
}
