terraform {
  backend "s3" {
    bucket       = "gainframe-tfstate"
    key          = "dev/terraform.tfstate"
    region       = "ap-southeast-1"
    encrypt      = true
    use_lockfile = true
  }
}

provider "aws" {
  region = "ap-southeast-1"

  default_tags {
    tags = {
      project    = "gainframe"
      env        = "dev"
      managed_by = "terraform"
    }
  }
}

variable "release" {
  description = "Git SHA of the build being deployed; CD passes it, a local run reports `local`."
  type        = string
  default     = "local"
}

locals {
  name = "gainframe-dev"
}

module "api" {
  source = "../../modules/api"

  name               = local.name
  ssm_prefix         = "/gainframe/dev"
  source_dir         = "${path.root}/../../../apps/api/dist/lambda"
  log_retention_days = 14
  release            = var.release
}

module "site" {
  source = "../../modules/site"

  name              = local.name
  api_function_name = module.api.function_name
  api_function_url  = module.api.function_url

  coach_function_name = module.api.coach_function_name
  coach_function_url  = module.api.coach_function_url

  admin_function_name = module.admin.function_name
  admin_function_url  = module.admin.function_url

  # The dev deploy builds with GAINFRAME_DEV_PAGES=1.
  dev_pages = true
}

module "auth" {
  source = "../../modules/auth"

  name          = local.name
  ssm_prefix    = "/gainframe/dev"
  api_role_name = module.api.role_name

  pre_sign_up_source_dir = "${path.root}/../../../apps/api/dist/pre-sign-up"
  log_retention_days     = 14
  release                = var.release

  # The sign-in page is the redirect URI and Settings the sign-out target
  # (ADR-0007).
  callback_urls = [
    "https://${module.site.domain_name}/settings/sign-in",
    "http://localhost:3000/settings/sign-in",
  ]
  logout_urls = [
    "https://${module.site.domain_name}/settings",
    "http://localhost:3000/settings",
  ]
}

# The owner's admin page: its sign-in and its function (ADR-0013).
module "admin" {
  source = "../../modules/admin"

  name               = local.name
  ssm_prefix         = "/gainframe/dev"
  source_dir         = "${path.root}/../../../apps/api/dist/admin"
  log_retention_days = 14
  release            = var.release

  database_url_parameter = module.api.database_url_parameter
  app_user_pool_arn      = module.auth.user_pool_arn
  app_auth_issuer        = module.auth.issuer
  request_function_names = [module.api.function_name, module.api.coach_function_name]
  # As infra/modules/monitoring names it.
  error_namespace = "Gainframe/${local.name}"

  callback_urls = [
    "https://${module.site.admin_domain_name}/admin",
    # The app's address, for a phone whose service worker still holds the page
    # from before ADR-0014.
    "https://${module.site.domain_name}/admin",
    "http://localhost:3000/admin",
  ]
}

module "scheduler" {
  source = "../../modules/scheduler"

  name              = local.name
  jobs_function_arn = module.api.jobs_function_arn
}

module "monitoring" {
  source = "../../modules/monitoring"

  name = local.name
  function_names = {
    api  = module.api.function_name
    jobs = module.api.jobs_function_name
  }
  log_groups = {
    api         = module.api.log_group
    admin       = module.admin.log_group
    coach       = module.api.coach_log_group
    jobs        = module.api.jobs_log_group
    pre-sign-up = module.auth.pre_sign_up_log_group
  }
  runtime_failure_log_groups = {
    admin = module.admin.log_group
    coach = module.api.coach_log_group
  }
  refusing_log_groups = {
    pre-sign-up = module.auth.pre_sign_up_log_group
  }
}
