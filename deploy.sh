#!/bin/bash
set -e

PROJECT_ID="cellular-unity-486912-m8"
REGION="europe-west1"

echo "==> Enabling core APIs needed for Terraform..."
gcloud services enable cloudresourcemanager.googleapis.com serviceusage.googleapis.com --project $PROJECT_ID

echo "==> Applying Terraform Infrastructure (Handling secrets, networking, and initial Cloud Run mappings)..."
# Navigate into the terraform directory
cd terraform
terraform init
terraform apply -auto-approve

echo "==> Extracting Infrastructure URLs..."
REGISTRY_URL=$(terraform output -raw registry_url)
GATEWAY_URL=$(terraform output -raw gateway_url)
FRONTEND_URL=$(terraform output -raw frontend_url)

# Navigate back to the root directory for Docker builds
cd ..

echo "Gateway URL: $GATEWAY_URL"
echo "Frontend URL: $FRONTEND_URL"

echo "==> Authenticating Docker with Artifact Registry..."
REGISTRY_HOST=$(echo $REGISTRY_URL | cut -d'/' -f1)
gcloud auth configure-docker $REGISTRY_HOST --quiet

# Deploy Backend Microservices
SERVICES=("gateway" "customer" "booking" "payment" "location" "fair-calculator")

for svc in "${SERVICES[@]}"; do
  echo "==> Building and Pushing backend service: $svc..."
  docker build -t "$REGISTRY_URL/$svc:latest" "./$svc"
  docker push "$REGISTRY_URL/$svc:latest"

  # Base deploy command
  DEPLOY_CMD="gcloud run deploy $svc-service --image $REGISTRY_URL/$svc:latest --region $REGION --project $PROJECT_ID --quiet"

  # Force event-driven services to stay awake so they don't drop NATS messages
  if [[ "$svc" == "customer" || "$svc" == "booking" || "$svc" == "payment" || "$svc" == "fair-calculator" ]]; then
    echo "==> Deploying $svc (with Always-On background execution)..."
    $DEPLOY_CMD --min-instances 1 --no-cpu-throttling
  else
    echo "==> Deploying $svc..."
    $DEPLOY_CMD
  fi
done

# Prepare and Deploy Frontend
echo "==> Injecting Gateway URL into Angular environment.prod.ts..."
# Cross-platform sed to replace the placeholder with the actual generated gateway URL
sed -i.bak "s|gatewayApiUrl:.*|gatewayApiUrl: '$GATEWAY_URL/api'|g" taxi-me-frontend/src/environments/environment.prod.ts

echo "==> Building and Pushing Frontend App..."
docker build -t "$REGISTRY_URL/frontend:latest" "./taxi-me-frontend"
docker push "$REGISTRY_URL/frontend:latest"

echo "==> Deploying Frontend to Cloud Run..."
gcloud run deploy frontend-service \
  --image "$REGISTRY_URL/frontend:latest" \
  --region "$REGION" \
  --project "$PROJECT_ID" \
  --quiet

echo "=========================================================="
echo "DEPLOYMENT COMPLETE! SYSTEM FULLY SYNCHRONIZED."
echo "Access your application at: $FRONTEND_URL"
echo "=========================================================="