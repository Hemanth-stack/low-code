#!/bin/bash
set -e

# Adorable Local Deployment Script
# Zero external dependencies - fully self-contained

echo "🚀 Starting Adorable Local Deployment..."

# Check if Docker is installed and running
if ! command -v docker &> /dev/null; then
    echo "❌ Docker is not installed. Please install Docker first."
    exit 1
fi

if ! docker info &> /dev/null; then
    echo "❌ Docker is not running. Please start Docker first."
    exit 1
fi

# Check if Docker Compose is available
if ! command -v docker-compose &> /dev/null && ! docker compose version &> /dev/null; then
    echo "❌ Docker Compose is not available. Please install Docker Compose."
    exit 1
fi

# Function to use docker compose (prefer 'docker compose' over 'docker-compose')
docker_compose_cmd() {
    if docker compose version &> /dev/null; then
        docker compose "$@"
    else
        docker-compose "$@"
    fi
}

# Create necessary directories
echo "📁 Creating necessary directories..."
mkdir -p database/init
mkdir -p services/auth-server/src
mkdir -p services/filesystem-server/src
mkdir -p services/dev-tools/src
mkdir -p workspace
mkdir -p ai-models

# Download AI models if they don't exist
echo "🧠 Setting up local AI models..."
if [ ! -f "ai-models/models.txt" ]; then
    echo "Creating model configuration..."
    cat > ai-models/models.txt << EOF
# Local AI Models for Adorable
# These will be automatically downloaded by Ollama

llama3.1:8b
codellama:13b
mistral:7b
EOF
fi

# Initialize database schema
echo "🗄️  Setting up database schema..."
cat > database/init/01-init.sql << EOF
-- Adorable Local Database Schema
-- Self-contained, no external dependencies

-- Users table
CREATE TABLE IF NOT EXISTS users (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    email VARCHAR(255) UNIQUE NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    name VARCHAR(255) NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Apps table
CREATE TABLE IF NOT EXISTS apps (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    name VARCHAR(255) NOT NULL,
    description TEXT,
    template VARCHAR(100) NOT NULL DEFAULT 'nextjs',
    status VARCHAR(50) NOT NULL DEFAULT 'draft',
    config JSONB DEFAULT '{}',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Messages table
CREATE TABLE IF NOT EXISTS messages (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    app_id UUID NOT NULL REFERENCES apps(id) ON DELETE CASCADE,
    role VARCHAR(50) NOT NULL,
    content TEXT NOT NULL,
    metadata JSONB DEFAULT '{}',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- App deployments table
CREATE TABLE IF NOT EXISTS app_deployments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    app_id UUID NOT NULL REFERENCES apps(id) ON DELETE CASCADE,
    deployment_url VARCHAR(255),
    status VARCHAR(50) NOT NULL DEFAULT 'pending',
    logs TEXT,
    deployed_at TIMESTAMP WITH TIME ZONE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- App users table (for app-specific user management)
CREATE TABLE IF NOT EXISTS app_users (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    app_id UUID NOT NULL REFERENCES apps(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    role VARCHAR(50) NOT NULL DEFAULT 'user',
    permissions JSONB DEFAULT '{}',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    UNIQUE(app_id, user_id)
);

-- Indexes for performance
CREATE INDEX IF NOT EXISTS idx_apps_user_id ON apps(user_id);
CREATE INDEX IF NOT EXISTS idx_messages_app_id ON messages(app_id);
CREATE INDEX IF NOT EXISTS idx_app_deployments_app_id ON app_deployments(app_id);
CREATE INDEX IF NOT EXISTS idx_app_users_app_id ON app_users(app_id);
CREATE INDEX IF NOT EXISTS idx_app_users_user_id ON app_users(user_id);

-- Insert default admin user (password: admin123)
INSERT INTO users (email, password_hash, name) 
VALUES (
    'admin@adorable.local',
    '\$2a\$12\$LQv3c1yqBWVHxkd0LHAkCOYz6TtxMQJqhN8/LewlnwGntP7F3s6gC',
    'Local Admin'
) ON CONFLICT (email) DO NOTHING;

EOF

# Set up environment variables for local deployment
echo "⚙️  Setting up local environment..."
cat > .env.local << EOF
# Adorable Local Environment Configuration
# Zero external dependencies

NODE_ENV=local
NEXT_TELEMETRY_DISABLED=1

# Database
DATABASE_URL=postgresql://adorable:adorable_local_pass@localhost:5432/adorable_db

# Redis
REDIS_URL=redis://localhost:6379

# Authentication
AUTH_SERVICE_URL=http://localhost:3001
JWT_SECRET=adorable-local-jwt-secret-key-change-in-production
SESSION_SECRET=adorable-local-session-secret-change-in-production

# Services
FS_SERVICE_URL=http://localhost:3002
AI_SERVICE_URL=http://localhost:11434

# Public URLs
NEXT_PUBLIC_AUTH_URL=http://localhost:3001
NEXT_PUBLIC_APP_URL=http://localhost:3000

# AI Models (local Ollama)
AI_MODEL_CHAT=llama3.1:8b
AI_MODEL_CODE=codellama:13b
AI_MODEL_ASSISTANT=mistral:7b

# Freestyle (disabled - using local filesystem)
FREESTYLE_DISABLED=true

# Stack Auth (disabled - using local auth)
STACK_AUTH_DISABLED=true

# Disable external APIs
ANTHROPIC_API_KEY=disabled-using-local-ai
OPENAI_API_KEY=disabled-using-local-ai
MORPH_API_KEY=disabled-using-local-ai

# Local development
PREVIEW_DOMAIN=localhost:3000
EOF

# Build and start all services
echo "🔨 Building and starting all services..."
docker_compose_cmd down -v  # Clean slate
docker_compose_cmd build --no-cache
docker_compose_cmd up -d

# Wait for services to start
echo "⏳ Waiting for services to initialize..."
sleep 30

# Download AI models
echo "📥 Downloading AI models (this may take a while on first run)..."
docker_compose_cmd exec ollama ollama pull llama3.1:8b
docker_compose_cmd exec ollama ollama pull codellama:13b
docker_compose_cmd exec ollama ollama pull mistral:7b

# Health checks
echo "🔍 Performing health checks..."

check_service() {
    local service_name=$1
    local url=$2
    local max_attempts=30
    local attempt=1
    
    while [ $attempt -le $max_attempts ]; do
        if curl -s "$url" > /dev/null; then
            echo "✅ $service_name is healthy"
            return 0
        fi
        echo "⏳ Waiting for $service_name... (attempt $attempt/$max_attempts)"
        sleep 2
        attempt=$((attempt + 1))
    done
    
    echo "❌ $service_name failed to start"
    return 1
}

# Check all services
check_service "PostgreSQL" "http://localhost:5432" || echo "Note: Direct HTTP check for PostgreSQL not applicable"
check_service "Redis" "http://localhost:6379" || echo "Note: Direct HTTP check for Redis not applicable"
check_service "Auth Service" "http://localhost:3001/health"
check_service "Filesystem Service" "http://localhost:3002/health"
check_service "Ollama AI Service" "http://localhost:11434"
check_service "Main Application" "http://localhost:3000"

echo ""
echo "🎉 Adorable is now running locally!"
echo ""
echo "📊 Service URLs:"
echo "  • Main Application: http://localhost:3000"
echo "  • Auth Service: http://localhost:3001"
echo "  • Filesystem Service: http://localhost:3002"
echo "  • AI Service (Ollama): http://localhost:11434"
echo "  • Database Admin: http://localhost:8080 (dev mode)"
echo "  • Redis Admin: http://localhost:8081 (dev mode)"
echo ""
echo "🔐 Default Admin Account:"
echo "  • Email: admin@adorable.local"
echo "  • Password: admin123"
echo ""
echo "🛠️  Development Commands:"
echo "  • View logs: docker-compose logs -f"
echo "  • Stop services: docker-compose down"
echo "  • Restart: docker-compose restart"
echo "  • Clean slate: docker-compose down -v && ./deploy-local.sh"
echo ""
echo "📝 Environment: Local (.env.local)"
echo "🌐 Deployment: Self-contained (zero external dependencies)"

# Show running containers
echo ""
echo "📦 Running containers:"
docker_compose_cmd ps
