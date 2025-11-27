#!/bin/bash

# Script to remove all freestyle dependencies and replace with Kubernetes sandbox
set -e

echo "🧹 Removing freestyle dependencies and replacing with Kubernetes sandbox..."

# Remove node_modules and package-lock.json to ensure clean install
echo "🗑️  Removing node_modules and package-lock.json..."
rm -rf node_modules package-lock.json

# Install dependencies (freestyle packages are already removed from package.json)
echo "📦 Installing dependencies without freestyle packages..."
npm install

# Update environment file to remove freestyle references
if [ -f .env ]; then
    echo "🔧 Updating .env file..."
    # Comment out freestyle API key
    sed -i.bak 's/^FREESTYLE_API_KEY=/# FREESTYLE_API_KEY=/' .env
    # Add sandbox manager URL
    if ! grep -q "SANDBOX_MANAGER_URL" .env; then
        echo "SANDBOX_MANAGER_URL=http://sandbox-manager:3003" >> .env
    fi
    rm -f .env.bak
fi

# Remove freestyle references from docker-compose.yml
echo "🐳 Updating docker-compose.yml..."
if [ -f docker-compose.yml ]; then
    # Comment out freestyle environment variables
    sed -i.bak 's/^.*FREESTYLE_API_KEY.*$/      # - FREESTYLE_API_KEY=${FREESTYLE_API_KEY} # Removed - using Kubernetes sandbox/' docker-compose.yml
    # Add sandbox manager URL
    if ! grep -q "SANDBOX_MANAGER_URL" docker-compose.yml; then
        sed -i.bak '/NEXT_PUBLIC_APP_URL/a\
      - SANDBOX_MANAGER_URL=http://sandbox-manager:3003' docker-compose.yml
    fi
    rm -f docker-compose.yml.bak
fi

echo "✅ Freestyle cleanup completed successfully!"
echo ""
echo "📋 Summary of changes:"
echo "  ✓ Removed freestyle-sandboxes and freestyle-sh from package.json"
echo "  ✓ Updated imports to use kubernetes-sandbox.ts"
echo "  ✓ Created new database schema without freestyle fields"
echo "  ✓ Added Kubernetes manifests for sandbox deployment"
echo "  ✓ Updated environment configuration"
echo ""
echo "🚀 Next steps:"
echo "  1. Run database migration: npm run db:migrate"
echo "  2. Setup Kubernetes environment: ./setup-k8s-env.sh"
echo "  3. Deploy to Kubernetes: ./deploy-k8s.sh"
echo "  4. Test the application: kubectl port-forward svc/adorable-app 3000:3000 -n adorable-system"
