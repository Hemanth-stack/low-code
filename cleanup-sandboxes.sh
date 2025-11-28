#!/bin/bash

# Sandbox Cleanup Script
# Cleans up orphaned sandboxes and resources

set -e

echo "🧹 Cleaning up sandbox resources..."

# Delete all sandboxes that are older than 24 hours
echo "🗑️ Cleaning up old sandboxes..."

# Get all sandbox namespaces
SANDBOX_NAMESPACES=$(kubectl get namespaces -l app=adorable,type=sandbox -o name 2>/dev/null | sed 's|namespace/||' || true)

if [ -z "$SANDBOX_NAMESPACES" ]; then
    echo "✅ No sandbox namespaces found"
else
    echo "Found sandbox namespaces: $SANDBOX_NAMESPACES"
    
    for namespace in $SANDBOX_NAMESPACES; do
        # Get creation timestamp
        CREATED=$(kubectl get namespace $namespace -o jsonpath='{.metadata.creationTimestamp}')
        CREATED_TIMESTAMP=$(date -d "$CREATED" +%s)
        CURRENT_TIMESTAMP=$(date +%s)
        AGE=$((CURRENT_TIMESTAMP - CREATED_TIMESTAMP))
        AGE_HOURS=$((AGE / 3600))
        
        echo "Sandbox $namespace is $AGE_HOURS hours old"
        
        # Delete if older than 24 hours (86400 seconds)
        if [ $AGE -gt 86400 ]; then
            echo "🗑️ Deleting old sandbox namespace: $namespace"
            kubectl delete namespace $namespace --ignore-not-found=true
        fi
    done
fi

# Clean up completed jobs
echo "🧽 Cleaning up completed jobs..."
kubectl delete jobs -n adorable-system --field-selector=status.successful=1 --ignore-not-found=true

# Clean up failed pods
echo "🧹 Cleaning up failed pods..."
kubectl delete pods -n adorable-system --field-selector=status.phase=Failed --ignore-not-found=true
kubectl delete pods -n adorable-sandbox --field-selector=status.phase=Failed --ignore-not-found=true --all-namespaces

# Show current resource usage
echo ""
echo "📊 Current resource usage:"
echo "Namespaces:"
kubectl get namespaces -l app=adorable

echo ""
echo "Pods in adorable-system:"
kubectl get pods -n adorable-system

echo ""
echo "Sandbox namespaces:"
kubectl get namespaces -l type=sandbox

echo ""
echo "✅ Cleanup completed!"
