output "bucket" {
  value = aws_s3_bucket.site.bucket
}

output "distribution_id" {
  value = aws_cloudfront_distribution.site.id
}

output "admin_distribution_id" {
  value = aws_cloudfront_distribution.admin.id
}

output "admin_domain_name" {
  value = aws_cloudfront_distribution.admin.domain_name
}

output "domain_name" {
  value = aws_cloudfront_distribution.site.domain_name
}
