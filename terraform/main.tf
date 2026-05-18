terraform {
  required_providers {
    google = {
      source  = "hashicorp/google"
      version = "~> 5.0"
    }
  }
}

provider "google" {
  project = var.project_id
  region  = var.region
}

# ==========================================
# 1. ENABLE APIS
# ==========================================
locals {
  apis = [
    "run.googleapis.com",
    "compute.googleapis.com",
    "artifactregistry.googleapis.com",
    "secretmanager.googleapis.com",
    "vpcaccess.googleapis.com"
  ]
}

resource "google_project_service" "apis" {
  for_each           = toset(local.apis)
  service            = each.key
  disable_on_destroy = false
}

# ==========================================
# 2. NETWORKING (VPC & Direct Egress)
# ==========================================
resource "google_compute_router" "router" {
  name    = "taxi-me-router"
  region  = var.region
  network = google_compute_network.vpc.id
}

resource "google_compute_router_nat" "nat" {
  name                               = "taxi-me-nat"
  router                             = google_compute_router.router.name
  region                             = google_compute_router.router.region
  nat_ip_allocate_option             = "AUTO_ONLY"
  source_subnetwork_ip_ranges_to_nat = "ALL_SUBNETWORKS_ALL_IP_RANGES"
}

resource "google_compute_network" "vpc" {
  name                    = "taxi-me-vpc"
  auto_create_subnetworks = false
  depends_on              = [google_project_service.apis]
}

resource "google_compute_subnetwork" "subnet" {
  name                     = "taxi-me-subnet" # Reverted back to original name
  ip_cidr_range            = "10.0.0.0/24"    # Keep the expanded /24 range
  region                   = var.region
  network                  = google_compute_network.vpc.id
  private_ip_google_access = true # Required for internal Cloud Run routing
}

resource "google_compute_firewall" "allow_internal" {
  name    = "allow-internal-vpc"
  network = google_compute_network.vpc.name
  allow {
    protocol = "tcp"
    ports    = ["0-65535"]
  }
  source_ranges = ["10.0.0.0/8"]
}

resource "google_compute_firewall" "allow_iap_ssh" {
  name          = "allow-iap-ssh"
  network       = google_compute_network.vpc.name
  source_ranges = ["35.235.240.0/20"]
  
  allow {
    protocol = "tcp"
    ports    = ["22"]
  }
}

# ==========================================
# 3. SECRETS MANAGEMENT
# ==========================================
resource "google_secret_manager_secret" "jwt_secret" {
  secret_id = "taxi-me-jwt"
  replication {
    auto {}
  }
  depends_on = [google_project_service.apis]
}

resource "google_secret_manager_secret_version" "jwt_secret_val" {
  secret      = google_secret_manager_secret.jwt_secret.id
  secret_data = var.jwt_secret
}

resource "google_secret_manager_secret" "rapid_api_key" {
  secret_id = "taxi-me-rapid-api"
  replication {
    auto {}
  }
  depends_on = [google_project_service.apis]
}

resource "google_secret_manager_secret_version" "rapid_api_val" {
  secret      = google_secret_manager_secret.rapid_api_key.id
  secret_data = var.rapid_api_key
}

data "google_project" "project" {}

resource "google_project_iam_member" "secret_access" {
  project = var.project_id
  role    = "roles/secretmanager.secretAccessor"
  member  = "serviceAccount:${data.google_project.project.number}-compute@developer.gserviceaccount.com"
}

# ==========================================
# 4. STATEFUL VM (MONGO & NATS)
# ==========================================
resource "google_compute_instance" "stateful_services" {
  name         = "taxi-me-db-broker"
  machine_type = "e2-medium"
  zone         = "${var.region}-b"

  boot_disk {
    initialize_params {
      image = "projects/cos-cloud/global/images/family/cos-stable"
    }
  }

  network_interface {
    network    = google_compute_network.vpc.name
    subnetwork = google_compute_subnetwork.subnet.name
    access_config {}
  }

  metadata_startup_script = replace(<<-EOT
    #!/bin/bash
    # Wait for the Docker daemon to initialize
    while ! docker info > /dev/null 2>&1; do
      sleep 2
    done
    
    # Remove old containers if we are restarting the VM
    docker rm -f mongo nats || true
    
    # Start MongoDB with port mapping and bind to all IPs (0.0.0.0)
    docker run -d --name mongo -p 27017:27017 --restart always mongo:latest --bind_ip_all
    
    # Start NATS with port mapping
    docker run -d --name nats -p 4222:4222 -p 8222:8222 --restart always nats:latest -m 8222
  EOT
  , "\r\n", "\n")

  depends_on = [google_project_service.apis]
}

locals {
  vm_ip = google_compute_instance.stateful_services.network_interface[0].network_ip
}

# ==========================================
# 5. ARTIFACT REGISTRY
# ==========================================
resource "google_artifact_registry_repository" "repo" {
  location      = var.region
  repository_id = "taxi-me-repo"
  format        = "DOCKER"
  depends_on    = [google_project_service.apis]
}

# ==========================================
# 6. CLOUD RUN: FRONTEND
# ==========================================
resource "google_cloud_run_v2_service" "frontend" {
  name     = "frontend-service"
  location = var.region
  ingress  = "INGRESS_TRAFFIC_ALL"

  template {
    containers {
      image = "us-docker.pkg.dev/cloudrun/container/hello"
    }
  }
  
  lifecycle {
    ignore_changes = [template[0].containers[0].image]
  }
  depends_on = [google_project_service.apis]
}

resource "google_cloud_run_service_iam_member" "public_frontend" {
  location = google_cloud_run_v2_service.frontend.location
  service  = google_cloud_run_v2_service.frontend.name
  role     = "roles/run.invoker"
  member   = "allUsers"
}

# ==========================================
# 7. CLOUD RUN: MICROSERVICES (INTERNAL)
# ==========================================
# 7.1 CUSTOMER
resource "google_cloud_run_v2_service" "customer" {
  name     = "customer-service"
  location = var.region
  ingress  = "INGRESS_TRAFFIC_INTERNAL_ONLY"

  template {
    vpc_access {
      network_interfaces {
        network    = google_compute_network.vpc.id
        subnetwork = google_compute_subnetwork.subnet.id
      }
      egress = "ALL_TRAFFIC"
    }
    containers {
      image = "us-docker.pkg.dev/cloudrun/container/hello"
      
      env {
        name  = "MONGO_URI"
        value = "mongodb://${local.vm_ip}:27017/taxi-me"
      }
      env {
        name  = "NATS_URL"
        value = "nats://${local.vm_ip}:4222"
      }
      env {
        name  = "CORS_ORIGIN"
        value = google_cloud_run_v2_service.frontend.uri
      }
      env {
        name  = "NODE_ENV"
        value = "production"
      }
      env {
        name = "JWT_SECRET"
        value_source {
          secret_key_ref {
            secret  = google_secret_manager_secret.jwt_secret.secret_id
            version = "latest"
          }
        }
      }
    }
  }
  lifecycle { ignore_changes = [template[0].containers[0].image] }
  depends_on = [google_project_service.apis]
}

# 7.2 FAIR CALCULATOR
resource "google_cloud_run_v2_service" "fair_calculator" {
  name     = "fair-calculator-service"
  location = var.region
  ingress  = "INGRESS_TRAFFIC_INTERNAL_ONLY"

  template {
    vpc_access {
      network_interfaces {
        network    = google_compute_network.vpc.id
        subnetwork = google_compute_subnetwork.subnet.id
      }
      egress = "ALL_TRAFFIC"
    }
    containers {
      image = "us-docker.pkg.dev/cloudrun/container/hello"
      
      env {
        name  = "MONGO_URI"
        value = "mongodb://${local.vm_ip}:27017/taxi-me"
      }
      env {
        name  = "NATS_URL"
        value = "nats://${local.vm_ip}:4222"
      }
      env {
        name  = "CORS_ORIGIN"
        value = google_cloud_run_v2_service.frontend.uri
      }
      env {
        name  = "NODE_ENV"
        value = "production"
      }
      env {
        name = "RAPID_API_KEY"
        value_source {
          secret_key_ref {
            secret  = google_secret_manager_secret.rapid_api_key.secret_id
            version = "latest"
          }
        }
      }
    }
  }
  lifecycle { ignore_changes = [template[0].containers[0].image] }
  depends_on = [google_project_service.apis]
}

# 7.3 BOOKING
resource "google_cloud_run_v2_service" "booking" {
  name     = "booking-service"
  location = var.region
  ingress  = "INGRESS_TRAFFIC_INTERNAL_ONLY"

  template {
    vpc_access {
      network_interfaces {
        network    = google_compute_network.vpc.id
        subnetwork = google_compute_subnetwork.subnet.id
      }
      egress = "ALL_TRAFFIC"
    }
    containers {
      image = "us-docker.pkg.dev/cloudrun/container/hello"
      
      env {
        name  = "MONGO_URI"
        value = "mongodb://${local.vm_ip}:27017/taxi-me"
      }
      env {
        name  = "NATS_URL"
        value = "nats://${local.vm_ip}:4222"
      }
      env {
        name  = "CORS_ORIGIN"
        value = google_cloud_run_v2_service.frontend.uri
      }
      env {
        name  = "NODE_ENV"
        value = "production"
      }
      env {
        name  = "FAIR_CALCULATOR_URL"
        value = google_cloud_run_v2_service.fair_calculator.uri
      }
    }
  }
  lifecycle { ignore_changes = [template[0].containers[0].image] }
  depends_on = [google_project_service.apis]
}

# 7.4 PAYMENT
resource "google_cloud_run_v2_service" "payment" {
  name     = "payment-service"
  location = var.region
  ingress  = "INGRESS_TRAFFIC_INTERNAL_ONLY"

  template {
    vpc_access {
      network_interfaces {
        network    = google_compute_network.vpc.id
        subnetwork = google_compute_subnetwork.subnet.id
      }
      egress = "ALL_TRAFFIC"
    }
    containers {
      image = "us-docker.pkg.dev/cloudrun/container/hello"
      
      env {
        name  = "MONGO_URI"
        value = "mongodb://${local.vm_ip}:27017/taxi-me"
      }
      env {
        name  = "NATS_URL"
        value = "nats://${local.vm_ip}:4222"
      }
      env {
        name  = "CORS_ORIGIN"
        value = google_cloud_run_v2_service.frontend.uri
      }
      env {
        name  = "NODE_ENV"
        value = "production"
      }
      env {
        name  = "BOOKING_URL"
        value = google_cloud_run_v2_service.booking.uri
      }
      env {
        name  = "FAIR_CALCULATOR_URL"
        value = google_cloud_run_v2_service.fair_calculator.uri
      }
    }
  }
  lifecycle { ignore_changes = [template[0].containers[0].image] }
  depends_on = [google_project_service.apis]
}

# 7.5 LOCATION
resource "google_cloud_run_v2_service" "location" {
  name     = "location-service"
  location = var.region
  ingress  = "INGRESS_TRAFFIC_INTERNAL_ONLY"

  template {
    vpc_access {
      network_interfaces {
        network    = google_compute_network.vpc.id
        subnetwork = google_compute_subnetwork.subnet.id
      }
      egress = "ALL_TRAFFIC"
    }
    containers {
      image = "us-docker.pkg.dev/cloudrun/container/hello"
      
      env {
        name  = "MONGO_URI"
        value = "mongodb://${local.vm_ip}:27017/taxi-me"
      }
      env {
        name  = "CORS_ORIGIN"
        value = google_cloud_run_v2_service.frontend.uri
      }
      env {
        name  = "NODE_ENV"
        value = "production"
      }
      env {
        name = "RAPID_API_KEY"
        value_source {
          secret_key_ref {
            secret  = google_secret_manager_secret.rapid_api_key.secret_id
            version = "latest"
          }
        }
      }
    }
  }
  lifecycle { ignore_changes = [template[0].containers[0].image] }
  depends_on = [google_project_service.apis]
}

# Allow internal routing invocations for all microservices
resource "google_cloud_run_service_iam_member" "internal_invokers" {
  for_each = toset([
    google_cloud_run_v2_service.customer.name,
    google_cloud_run_v2_service.booking.name,
    google_cloud_run_v2_service.payment.name,
    google_cloud_run_v2_service.location.name,
    google_cloud_run_v2_service.fair_calculator.name
  ])
  location = var.region
  service  = each.value
  role     = "roles/run.invoker"
  member   = "allUsers"
}

# ==========================================
# 8. CLOUD RUN: API GATEWAY (PUBLIC)
# ==========================================
resource "google_cloud_run_v2_service" "gateway" {
  name     = "gateway-service"
  location = var.region
  ingress  = "INGRESS_TRAFFIC_ALL"

  template {
    vpc_access {
      network_interfaces {
        network    = google_compute_network.vpc.id
        subnetwork = google_compute_subnetwork.subnet.id
      }
      egress = "ALL_TRAFFIC"
    }
    containers {
      image = "us-docker.pkg.dev/cloudrun/container/hello"

      env {
        name  = "CORS_ORIGIN"
        value = google_cloud_run_v2_service.frontend.uri
      }
      env {
        name  = "NODE_ENV"
        value = "production"
      }
      env {
        name  = "CUSTOMER_URL"
        value = google_cloud_run_v2_service.customer.uri
      }
      env {
        name  = "BOOKING_URL"
        value = google_cloud_run_v2_service.booking.uri
      }
      env {
        name  = "PAYMENT_URL"
        value = google_cloud_run_v2_service.payment.uri
      }
      env {
        name  = "LOCATION_URL"
        value = google_cloud_run_v2_service.location.uri
      }
      env {
        name  = "FAIR_CALCULATOR_URL"
        value = google_cloud_run_v2_service.fair_calculator.uri
      }
      env {
        name = "JWT_SECRET"
        value_source {
          secret_key_ref {
            secret  = google_secret_manager_secret.jwt_secret.secret_id
            version = "latest"
          }
        }
      }
    }
  }
  lifecycle { ignore_changes = [template[0].containers[0].image] }
  depends_on = [google_project_service.apis]
}

resource "google_cloud_run_service_iam_member" "public_gateway" {
  location = google_cloud_run_v2_service.gateway.location
  service  = google_cloud_run_v2_service.gateway.name
  role     = "roles/run.invoker"
  member   = "allUsers"
}

# ==========================================
# 9. OUTPUTS
# ==========================================
output "registry_url" {
  value = "${google_artifact_registry_repository.repo.location}-docker.pkg.dev/${var.project_id}/${google_artifact_registry_repository.repo.name}"
}

output "gateway_url" {
  value = google_cloud_run_v2_service.gateway.uri
}

output "frontend_url" {
  value = google_cloud_run_v2_service.frontend.uri
}