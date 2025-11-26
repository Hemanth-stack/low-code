#!/bin/bash
set -e

# Quick Local Deployment for Adorable
# Uses your existing PostgreSQL and Redis setup + Anthropic API

echo "🚀 Quick Local Setup for Adorable (using your Anthropic subscription)..."

# Check for API key
if [ ! -f .env ]; then
    echo "📄 Creating .env file from template..."
    cp .env.example .env
    echo ""
    echo "⚠️  IMPORTANT: You need to set your Anthropic API key!"
    echo "   1. Get your API key from: https://console.anthropic.com/"
    echo "   2. Edit .env file and replace YOUR_ANTHROPIC_API_KEY_HERE with your actual key"
    echo "   3. Run this script again"
    echo ""
    echo "Example:"
    echo "   ANTHROPIC_API_KEY=sk-ant-api03-your-actual-key-here"
    echo ""
    exit 1
fi

# Check if API key is set
if grep -q "YOUR_ANTHROPIC_API_KEY_HERE" .env; then
    echo "⚠️  Please set your Anthropic API key in .env file"
    echo "   Edit .env and replace YOUR_ANTHROPIC_API_KEY_HERE with your actual key"
    echo "   Get your API key from: https://console.anthropic.com/"
    exit 1
fi

# Check if required services are running
echo "🔍 Checking local services..."

if ! pg_isready -h localhost -p 5432 > /dev/null 2>&1; then
    echo "❌ PostgreSQL is not running on localhost:5432"
    echo "💡 Start it with: brew services start postgresql@15"
    exit 1
fi

if ! redis-cli ping > /dev/null 2>&1; then
    echo "❌ Redis is not running on localhost:6379"
    echo "💡 Start it with: brew services start redis"
    exit 1
fi

echo "✅ PostgreSQL and Redis are running"

# Check if Node modules are installed
if [ ! -d "node_modules" ]; then
    echo "📦 Installing dependencies..."
    npm install
fi

# Run database migrations
echo "🗄️  Setting up database..."
npx drizzle-kit push

# Create a simple local development script
cat > .env.development << EOF
# Local Development Configuration
NODE_ENV=development
NEXT_TELEMETRY_DISABLED=1

# Database (using your existing local PostgreSQL)
DATABASE_URL=postgresql://hemanthirivichetty:@localhost:5432/adorable_db

# Redis (using your existing local Redis)
REDIS_URL=redis://localhost:6379

# Anthropic AI (using your subscription)
# Replace with your actual Anthropic API key
ANTHROPIC_API_KEY=sk-ant-api03-YOUR_ANTHROPIC_API_KEY_HERE

# AI Configuration
AI_PROVIDER=anthropic
AI_MODEL_CHAT=claude-3-5-sonnet-20241022
AI_MODEL_CODE=claude-3-5-sonnet-20241022
AI_MODEL_ASSISTANT=claude-3-haiku-20240307

# Freestyle (using your existing API key)
FREESTYLE_API_KEY=8S7aXu2LxtKCbqaM3MVJnu-Ez769PbNTRfpNxaF1gqi4n7qouyZscqiim1RpY14U8Sj

# Local URLs
NEXT_PUBLIC_APP_URL=http://localhost:3000
PREVIEW_DOMAIN=localhost:3000

# Authentication (simplified for local dev)
AUTH_DISABLED=true
NEXT_PUBLIC_AUTH_DISABLED=true

# Stack Auth placeholders (not needed for local dev)
NEXT_PUBLIC_STACK_PROJECT_ID=local-dev
NEXT_PUBLIC_STACK_PUBLISHABLE_CLIENT_KEY=local-dev
STACK_SECRET_SERVER_KEY=local-dev
EOF

# Copy to main .env file
cp .env.development .env

echo ""
echo "🎉 Quick setup complete!"
echo ""
echo "🚀 Starting the application..."
echo "   Using your Anthropic subscription for AI features"
echo "   Using your local PostgreSQL and Redis"
echo ""

# Start the application
npm run dev

echo ""
echo "📱 Your application should now be running at http://localhost:3000"
echo ""
echo "🔑 Configuration:"
echo "  • Database: PostgreSQL (localhost:5432)"
echo "  • Cache: Redis (localhost:6379)"
echo "  • AI: Anthropic Claude (your subscription)"
echo "  • Auth: Simplified for local development"
echo ""
echo "🛠️  To stop: Ctrl+C"
echo "🔄 To restart: npm run dev"
