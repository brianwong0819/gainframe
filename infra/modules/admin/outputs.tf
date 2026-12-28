output "function_name" {
  value = aws_lambda_function.admin.function_name
}

output "function_url" {
  value = aws_lambda_function_url.admin.function_url
}

output "log_group" {
  value = aws_cloudwatch_log_group.admin.name
}

output "user_pool_id" {
  value = aws_cognito_user_pool.admin.id
}

output "client_id" {
  value = aws_cognito_user_pool_client.admin.id
}

# The origin of managed login and the OAuth endpoints for the admin page.
output "domain_origin" {
  value = "https://${aws_cognito_user_pool_domain.admin.domain}.auth.${data.aws_region.current.region}.amazoncognito.com"
}
