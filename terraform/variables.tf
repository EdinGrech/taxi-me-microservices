variable "project_id" {
  type = string
}

variable "region" {
  type    = string
  default = "europe-west1"
}

variable "jwt_secret" {
  type      = string
  sensitive = true
}

variable "rapid_api_key" {
  type      = string
  sensitive = true
}