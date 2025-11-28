#!/bin/bash

# Kubernetes deployment script for Adorable
set -e

echo "🚀 Starting Adorable Kubernetes deployment..."

# Check if kubectl is available
if ! command -v kubectl &> /dev/null; then
    echo "❌ kubectl is not installed. Please install kubectl first."
    exit 1
fi

# Check if .env file exists and setup environment
if [ ! -f .env ]; then
    echo "❌ .env file not found. Please create one with required environment variables."
    echo "Required variables: ANTHROPIC_API_KEY"
    exit 1
fi

echo "🔧 Setting up environment..."
./setup-k8s-env.sh

# Build application image
echo "🔨 Building main application image..."
docker build -f Dockerfile.k8s -t adorable/app:latest .

# Build sandbox manager image
echo "🔨 Building sandbox manager image..."
docker build -f services/sandbox-manager/Dockerfile -t adorable/sandbox-manager:latest ./services/sandbox-manager

# Create MCP server image (if not exists)
echo "🔨 Building MCP server image..."
docker build -f services/filesystem-server/Dockerfile -t adorable/mcp-server:latest ./services/filesystem-server

# Deploy to Kubernetes
echo "☸️  Deploying to Kubernetes..."

# Apply in order (dependencies first)
kubectl apply -f k8s/namespace.yaml
kubectl apply -f k8s/storage.yaml
kubectl apply -f k8s/config.yaml

# Wait for PVCs to be ready
echo "⏳ Waiting for storage to be ready..."
kubectl wait --for=condition=Bound pvc/postgres-pvc -n adorable-system --timeout=60s
kubectl wait --for=condition=Bound pvc/redis-pvc -n adorable-system --timeout=60s
kubectl wait --for=condition=Bound pvc/workspace-pvc -n adorable-system --timeout=60s

# Deploy infrastructure
kubectl apply -f k8s/postgres.yaml
kubectl apply -f k8s/redis.yaml

# Wait for infrastructure to be ready
echo "⏳ Waiting for infrastructure to be ready..."
kubectl wait --for=condition=available deployment/postgres -n adorable-system --timeout=120s
kubectl wait --for=condition=available deployment/redis -n adorable-system --timeout=120s

# Deploy sandbox manager
kubectl apply -f k8s/sandbox-manager.yaml

# Apply network policies for security
echo "🔒 Applying network policies..."
kubectl apply -f k8s/network-policy.yaml

# Wait for sandbox manager to be ready
echo "⏳ Waiting for sandbox manager to be ready..."
kubectl wait --for=condition=available deployment/sandbox-manager -n adorable-system --timeout=120s

# Deploy main application
kubectl apply -f k8s/adorable-app.yaml

# Wait for main application to be ready
echo "⏳ Waiting for main application to be ready..."
kubectl wait --for=condition=available deployment/adorable-app -n adorable-system --timeout=120s

echo "✅ Deployment complete!"
echo ""
echo "📋 Deployment Information:"
echo "  Main App: kubectl get svc adorable-app -n adorable-system"
echo "  Sandbox Manager: kubectl get svc sandbox-manager -n adorable-system"
echo "  Logs: kubectl logs -f deployment/adorable-app -n adorable-system"
echo ""
echo "🌐 Access the application:"
echo "  Port Forward: kubectl port-forward svc/adorable-app 3000:3000 -n adorable-system"
echo "  Then visit: http://localhost:3000"
echo ""
echo "🔧 Troubleshooting:"
echo "  Check pods: kubectl get pods -n adorable-system"
echo "  Check logs: kubectl logs -f <pod-name> -n adorable-system"
echo "  Check events: kubectl get events -n adorable-system --sort-by='.lastTimestamp'"
