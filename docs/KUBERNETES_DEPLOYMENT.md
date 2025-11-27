# Kubernetes Sandbox Deployment Guide

This guide explains how to deploy the Adorable application using Kubernetes instead of Freestyle sandboxes.

## Overview

The application has been migrated from using Freestyle sandboxes to a Kubernetes-based sandbox system that provides:

- **Self-hosted sandboxes**: All sandboxes run in your own Kubernetes cluster
- **No external dependencies**: No need for Freestyle API keys or external services
- **Better resource control**: Fine-grained control over compute resources
- **Enhanced security**: Sandboxes isolated in separate namespaces
- **Cost efficiency**: No per-sandbox charges

## Architecture

```
┌─────────────────────────────────────────────────────────────┐
│                    Kubernetes Cluster                       │
├─────────────────────────────────────────────────────────────┤
│ adorable-system namespace:                                  │
│ ┌─────────────┐ ┌─────────────┐ ┌─────────────┐           │
│ │ PostgreSQL  │ │ Redis Cache │ │ Main App    │           │
│ └─────────────┘ └─────────────┘ └─────────────┘           │
│                                                             │
│ ┌─────────────────────────────────────────────────────────┐ │
│ │              Sandbox Manager                           │ │
│ │ - Creates/deletes sandboxes                            │ │
│ │ - Manages Git repositories                             │ │
│ │ - Handles MCP connections                              │ │
│ └─────────────────────────────────────────────────────────┘ │
├─────────────────────────────────────────────────────────────┤
│ adorable-sandbox namespace:                                 │
│ ┌─────────────┐ ┌─────────────┐ ┌─────────────┐           │
│ │ Sandbox 1   │ │ Sandbox 2   │ │ Sandbox N   │           │
│ │ - Dev Server│ │ - Dev Server│ │ - Dev Server│           │
│ │ - MCP Server│ │ - MCP Server│ │ - MCP Server│           │
│ └─────────────┘ └─────────────┘ └─────────────┘           │
└─────────────────────────────────────────────────────────────┘
```

## Prerequisites

1. **Kubernetes Cluster**: A running Kubernetes cluster (local or cloud)
2. **kubectl**: Configured to access your cluster
3. **Docker**: For building application images
4. **Node.js 18+**: For local development

## Quick Start

### 1. Clean up Freestyle dependencies

```bash
./cleanup-freestyle.sh
```

This script will:
- Remove freestyle packages from node_modules
- Update environment configuration
- Clean up docker-compose.yml

### 2. Setup Kubernetes environment

```bash
./setup-k8s-env.sh
```

This script will:
- Validate your .env file
- Generate Kubernetes secrets
- Update configuration files

### 3. Deploy to Kubernetes

```bash
./deploy-k8s.sh
```

This script will:
- Build Docker images
- Deploy all Kubernetes resources
- Wait for services to be ready

### 4. Access the application

```bash
# Port forward to access the application
kubectl port-forward svc/adorable-app 3000:3000 -n adorable-system

# Visit http://localhost:3000
```

## Configuration

### Environment Variables

Update your `.env` file to remove Freestyle-specific variables:

```bash
# Remove this:
# FREESTYLE_API_KEY=your-key-here

# Add this:
SANDBOX_MANAGER_URL=http://sandbox-manager:3003
ANTHROPIC_API_KEY=your-anthropic-key
```

### Kubernetes Resources

The deployment creates several Kubernetes resources:

#### Namespaces
- `adorable-system`: Core application services
- `adorable-sandbox`: User sandboxes

#### Storage
- `postgres-pvc`: PostgreSQL data
- `redis-pvc`: Redis data  
- `workspace-pvc`: Shared workspace storage

#### Services
- `adorable-app`: Main Next.js application
- `sandbox-manager`: Sandbox management service
- `postgres`: Database
- `redis`: Cache and session store

## Sandbox Management

### Creating Sandboxes

Sandboxes are automatically created when users create new apps. The sandbox manager:

1. Clones the Git repository
2. Creates a Kubernetes namespace
3. Deploys development server and MCP server
4. Returns sandbox URL and MCP endpoint

### Sandbox Lifecycle

```mermaid
graph TD
    A[User creates app] --> B[Clone repository]
    B --> C[Create Kubernetes namespace]
    C --> D[Deploy sandbox pods]
    D --> E[Start dev server]
    E --> F[Start MCP server]
    F --> G[Sandbox ready]
    G --> H[User deletes app]
    H --> I[Delete namespace]
    I --> J[Cleanup storage]
```

### Resource Management

Each sandbox gets:
- **CPU**: 250m request, 1000m limit
- **Memory**: 512Mi request, 2Gi limit
- **Storage**: Shared workspace volume
- **Networking**: ClusterIP service with MCP endpoint

## Monitoring and Troubleshooting

### Check deployment status

```bash
# Check all pods
kubectl get pods -n adorable-system

# Check sandbox pods
kubectl get pods -n adorable-sandbox

# Check services
kubectl get svc -n adorable-system
```

### View logs

```bash
# Main application logs
kubectl logs -f deployment/adorable-app -n adorable-system

# Sandbox manager logs
kubectl logs -f deployment/sandbox-manager -n adorable-system

# Database logs
kubectl logs -f deployment/postgres -n adorable-system
```

### Common Issues

#### 1. Sandbox creation fails

Check sandbox manager logs:
```bash
kubectl logs -f deployment/sandbox-manager -n adorable-system
```

Ensure the sandbox manager has proper RBAC permissions:
```bash
kubectl describe clusterrolebinding sandbox-manager
```

#### 2. Database connection issues

Verify PostgreSQL is running:
```bash
kubectl get pods -n adorable-system | grep postgres
kubectl logs -f deployment/postgres -n adorable-system
```

#### 3. Storage issues

Check persistent volumes:
```bash
kubectl get pv,pvc -n adorable-system
```

## Production Considerations

### Security

1. **RBAC**: Sandbox manager has minimal required permissions
2. **Network Policies**: Consider adding network policies to isolate sandboxes
3. **Resource Limits**: Enforce resource quotas per namespace
4. **Image Security**: Scan container images for vulnerabilities

### Scaling

1. **Horizontal Pod Autoscaling**: Configure HPA for main app
2. **Sandbox Limits**: Implement per-user sandbox limits
3. **Resource Quotas**: Set namespace resource quotas
4. **Storage**: Use dynamic storage provisioning

### Backup

1. **Database**: Regular PostgreSQL backups
2. **Workspace**: Backup shared workspace storage
3. **Configuration**: Store Kubernetes manifests in version control

## Migration from Freestyle

### Database Migration

Run the database migration to update the schema:

```bash
# Apply the migration
kubectl exec -i deployment/postgres -n adorable-system -- psql -U adorable -d adorable_db < drizzle/0001_migrate_to_kubernetes.sql
```

### Data Migration

If you have existing Freestyle data:

1. Export existing sandbox information
2. Create corresponding Kubernetes sandboxes
3. Update database references

## Support

For issues related to:
- **Kubernetes deployment**: Check cluster logs and resource status
- **Sandbox creation**: Review sandbox manager logs
- **Application errors**: Check main app logs
- **Database issues**: Verify PostgreSQL connectivity

## Contributing

When contributing to the Kubernetes sandbox system:

1. Update relevant Kubernetes manifests
2. Test with local cluster (minikube/kind)
3. Update documentation
4. Consider backward compatibility
