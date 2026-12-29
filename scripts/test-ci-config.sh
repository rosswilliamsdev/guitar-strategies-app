#!/bin/bash

# Script to test CI Playwright configuration locally
# Usage: TEST_DATABASE_URL=postgresql://localhost:5432/my_test_db ./scripts/test-ci-config.sh
#
# This ERASES the database, so it only accepts one on this machine.

set -e  # Exit on error

echo "🧪 Testing CI Playwright Configuration Locally"
echo "================================================"

if ! node -e '
  const { hostname, searchParams } = new URL(process.env.TEST_DATABASE_URL);
  const local = ["localhost", "127.0.0.1"].includes(hostname);
  process.exit(local && !searchParams.has("host") ? 0 : 1);
' 2>/dev/null; then
  echo "❌ Set TEST_DATABASE_URL to a disposable database on localhost. It will be erased."
  exit 1
fi

# Set environment variables
export DATABASE_URL="$TEST_DATABASE_URL"
NEXTAUTH_SECRET="$(openssl rand -base64 32)"
export NEXTAUTH_SECRET
export NEXTAUTH_URL="http://localhost:3000"

echo "✅ Environment variables set"

# Setup database
echo ""
echo "🗄️  Setting up test database..."
npx prisma generate
npx prisma migrate reset --force
npm run seed

echo ""
echo "🎭 Running Playwright tests with CI config..."
echo ""

# Run tests
npx playwright test --config=playwright.config.ci.ts

echo ""
echo "✅ Test run complete!"
