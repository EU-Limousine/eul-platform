# Production: eu-limo.
project_id  = "eu-limo"
environment = "production"

web_host     = "eulimousine.com"
app_host     = "app.eulimousine.com"
api_host     = "api.eulimousine.com"
driver_host  = "driver.eulimousine.com"
www_redirect = true

sql_tier    = "db-custom-1-3840" # 1 dedicated vCPU, 3.75 GB (covered by the SLA)
sql_pitr    = true
sql_backups = 14

noindex = false
# Load balancer for eulimousine.com (on since 29 Dec 2026). DNS records: tf.sh output dns_records → Cloudflare (DNS only).
enable_load_balancer = true
enable_monitoring    = true
alert_email          = "info@eulimousine.com" # uptime alerts start with the load balancer; worker alert from day one

budget_amount = 1600 # DKK ≈ 250 USD (estimate ≈ 1,240 DKK/month, ≈ 1,100 before launch)
