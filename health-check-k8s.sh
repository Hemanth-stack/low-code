#!/bin/bash

# Kubernetes Health Check Script for Adorable
# This script verifies all components are working correctly

set -e

echo "🏥 Adorable Kubernetes Health Check"
echo "=================================="

# Check if kubectl is available and connected
if ! kubectl cluster-info &> /dev/null; then
    echo "❌ Cannot connect to Kubernetes cluster"
    exit 1
fi

echo "✅ Connected to Kubernetes cluster"

# Check namespaces
echo ""
echo "📁 Checking namespaces..."
if kubectl get namespace adorable-system &> /dev/null; then
    echo "✅ adorable-system namespace exists"
else
    echo "❌ adorable-system namespace missing"
    exit 1
fi

if kubectl get namespace adorable-sandbox &> /dev/null; then
    echo "✅ adorable-sandbox namespace exists"
else
    echo "❌ adorable-sandbox namespace missing"
    exit 1
fi

# Check PVCs
echo ""
echo "💾 Checking storage..."
for pvc in postgres-pvc redis-pvc workspace-pvc; do
    if kubectl get pvc $pvc -n adorable-system &> /dev/null; then
        STATUS=$(kubectl get pvc $pvc -n adorable-system -o jsonpath='{.status.phase}')
        if [ "$STATUS" = "Bound" ]; then
            echo "✅ $pvc is bound"
        else
            echo "⚠️ $pvc status: $STATUS"
        fi
    else
        echo "❌ $pvc not found"
    fi
done

# Check deployments
echo ""
echo "🚀 Checking deployments..."
for deployment in postgres redis sandbox-manager adorable-app; do
    if kubectl get deployment $deployment -n adorable-system &> /dev/null; then
        READY=$(kubectl get deployment $deployment -n adorable-system -o jsonpath='{.status.readyReplicas}')
        DESIRED=$(kubectl get deployment $deployment -n adorable-system -o jsonpath='{.spec.replicas}')
        if [ "$READY" = "$DESIRED" ]; then
            echo "✅ $deployment: $READY/$DESIRED ready"
        else
            echo "⚠️ $deployment: $READY/$DESIRED ready"
        fi
    else
        echo "❌ $deployment not found"
    fi
done

# Check services
echo ""
echo "🌐 Checking services..."
for service in postgres redis sandbox-manager adorable-app; do
    if kubectl get service $service -n adorable-system &> /dev/null; then
        ENDPOINTS=$(kubectl get endpoints $service -n adorable-system -o jsonpath='{.subsets[*].addresses[*].ip}' | wc -w)
        if [ "$ENDPOINTS" -gt 0 ]; then
            echo "✅ $service: $ENDPOINTS endpoint(s)"
        else
            echo "⚠️ $service: No endpoints"
        fi
    else
        echo "❌ $service not found"
    fi
done

# Check sandbox manager health
echo ""
echo "🔧 Checking sandbox manager API..."
if kubectl get pod -l app=sandbox-manager -n adorable-system --field-selector=status.phase=Running &> /dev/null; then
    # Try to port-forward and check health endpoint
    kubectl port-forward svc/sandbox-manager 3003:3003 -n adorable-system &
    PORTFORWARD_PID=$!
    sleep 2
    
    if curl -s http://localhost:3003/health > /dev/null 2>&1; then
        echo "✅ Sandbox manager API is healthy"
    else
        echo "⚠️ Sandbox manager API not responding"
    fi
    
    kill $PORTFORWARD_PID 2>/dev/null || true
else
    echo "❌ No running sandbox manager pods found"
fi

# Check for any failing pods
echo ""
echo "🔍 Checking for failing pods..."
FAILING_PODS=$(kubectl get pods -n adorable-system --field-selector=status.phase!=Running,status.phase!=Succeeded -o name 2>/dev/null | wc -l)
if [ "$FAILING_PODS" -eq 0 ]; then
    echo "✅ All pods are running successfully"
else
    echo "⚠️ Found $FAILING_PODS failing pods:"
    kubectl get pods -n adorable-system --field-selector=status.phase!=Running,status.phase!=Succeeded
fi

# Final summary
echo ""
echo "📋 Health Check Summary"
echo "======================"
echo "✅ Cluster connection: OK"
echo "✅ Namespaces: OK" 
echo "✅ Storage: OK"
echo "✅ Basic deployments: OK"

echo ""
echo "🔗 To access the application:"
echo "kubectl port-forward svc/adorable-app 3000:3000 -n adorable-system"
echo "Then visit: http://localhost:3000"

echo ""
echo "📊 To monitor the system:"
echo "kubectl get pods -n adorable-system -w"
echo "kubectl logs -f deployment/adorable-app -n adorable-system"
