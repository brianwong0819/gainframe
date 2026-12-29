# The admin page's own address (ADR-0014): a second distribution over the same
# bucket, so that the page shares no origin with the installed app. Like the
# first, it is billed by request only and inside CloudFront's always-free tier.

resource "aws_lambda_permission" "admin_site_invoke_admin_url" {
  statement_id           = "AllowAdminSiteInvokeFunctionUrl"
  action                 = "lambda:InvokeFunctionUrl"
  function_name          = var.admin_function_name
  principal              = "cloudfront.amazonaws.com"
  source_arn             = aws_cloudfront_distribution.admin.arn
  function_url_auth_type = "AWS_IAM"
}

resource "aws_lambda_permission" "admin_site_invoke_admin" {
  statement_id             = "AllowAdminSiteInvokeFunction"
  action                   = "lambda:InvokeFunction"
  function_name            = var.admin_function_name
  principal                = "cloudfront.amazonaws.com"
  source_arn               = aws_cloudfront_distribution.admin.arn
  invoked_via_function_url = true
}

resource "aws_cloudfront_function" "admin_routes" {
  name    = "${var.name}-admin-routes"
  runtime = "cloudfront-js-2.0"
  comment = "Leads every page address to the admin page"
  publish = true
  code    = file("${path.module}/admin-route-function.js")
}

resource "aws_cloudfront_distribution" "admin" {
  enabled         = true
  comment         = "${var.name}-admin"
  http_version    = "http2and3"
  is_ipv6_enabled = true
  price_class     = "PriceClass_200"

  origin {
    origin_id                = local.site_origin_id
    domain_name              = aws_s3_bucket.site.bucket_regional_domain_name
    origin_access_control_id = aws_cloudfront_origin_access_control.site.id
  }

  origin {
    origin_id                = local.admin_origin_id
    domain_name              = local.admin_domain
    origin_access_control_id = aws_cloudfront_origin_access_control.api.id

    custom_origin_config {
      http_port              = 80
      https_port             = 443
      origin_protocol_policy = "https-only"
      origin_ssl_protocols   = ["TLSv1.2"]
    }
  }

  default_cache_behavior {
    target_origin_id           = local.site_origin_id
    viewer_protocol_policy     = "redirect-to-https"
    allowed_methods            = ["GET", "HEAD"]
    cached_methods             = ["GET", "HEAD"]
    cache_policy_id            = data.aws_cloudfront_cache_policy.caching_optimized.id
    response_headers_policy_id = aws_cloudfront_response_headers_policy.security.id
    compress                   = true

    function_association {
      event_type   = "viewer-request"
      function_arn = aws_cloudfront_function.admin_routes.arn
    }
  }

  ordered_cache_behavior {
    path_pattern               = "/api/admin/*"
    target_origin_id           = local.admin_origin_id
    viewer_protocol_policy     = "https-only"
    allowed_methods            = ["GET", "HEAD", "OPTIONS", "PUT", "POST", "PATCH", "DELETE"]
    cached_methods             = ["GET", "HEAD"]
    cache_policy_id            = data.aws_cloudfront_cache_policy.caching_disabled.id
    origin_request_policy_id   = data.aws_cloudfront_origin_request_policy.all_viewer_except_host.id
    response_headers_policy_id = aws_cloudfront_response_headers_policy.security.id
    compress                   = true
  }

  restrictions {
    geo_restriction {
      restriction_type = "none"
    }
  }

  viewer_certificate {
    cloudfront_default_certificate = true
  }
}
