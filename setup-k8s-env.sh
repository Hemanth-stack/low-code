#!/bin/bash

# Environment setup script for Kubernetes deployment
set -e

echo "🔧 Setting up environment for Kubernetes deployment..."

# Check if .env exists
if [ ! -f .env ]; then
    echo "❌ .env file not found. Please create one first."
    exit 1
fi

# Read values from .env
source .env

# Validate required environment variables
required_vars=("ANTHROPIC_API_KEY")
for var in "${required_vars[@]}"; do
    if [ -z "${!var}" ]; then
        echo "❌ Required environment variable $var is not set in .env"
        exit 1
    fi
done

# Create secrets with base64 encoded values
echo "🔐 Creating Kubernetes secrets..."

# Encode secrets
POSTGRES_PASSWORD_B64=$(echo -n "adorable_pass" | base64)
ANTHROPIC_API_KEY_B64=$(echo -n "$ANTHROPIC_API_KEY" | base64)
JWT_SECRET_B64=$(echo -n "adorable-jwt-secret-$(openssl rand -hex 16)" | base64)
SESSION_SECRET_B64=$(echo -n "adorable-session-secret-$(openssl rand -hex 16)" | base64)

# Update the config file with base64 encoded secrets
cp k8s/config.yaml k8s/config.yaml.bak

# Use envsubst for safer variable substitution
export POSTGRES_PASSWORD_PLACEHOLDER="$POSTGRES_PASSWORD_B64"
export ANTHROPIC_API_KEY_PLACEHOLDER="$ANTHROPIC_API_KEY_B64"
export JWT_SECRET_PLACEHOLDER="$JWT_SECRET_B64"
export SESSION_SECRET_PLACEHOLDER="$SESSION_SECRET_B64"

envsubst < k8s/config.yaml.bak > k8s/config.yaml

# Remove backup file
rm k8s/config.yaml.bak

echo "✅ Kubernetes configuration updated with secrets"
echo "📋 Next steps:"
echo "  1. Run: ./deploy-k8s.sh"
echo "  2. Wait for deployment to complete"
echo "  3. Access via: kubectl port-forward svc/adorable-app 3000:3000 -n adorable-system"
