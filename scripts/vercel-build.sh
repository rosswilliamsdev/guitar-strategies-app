#!/usr/bin/env bash
# Vercel runs this as `npm run vercel-build`. Any failing step stops the
# deployment, so the live site never runs without the tables it needs.
set -euo pipefail

prisma generate
next build

# Only production migrates. A preview may share the production database, and an
# unmerged branch must not change it.
if [ "${VERCEL_ENV:-}" != "production" ]; then
  echo "Skipping migrations: not a production deployment"
  exit 0
fi

# Migrations take a lock that times out through a connection pooler, so use the
# direct connection when there is one.
DATABASE_URL="${POSTGRES_URL_NON_POOLING:-${DATABASE_URL_UNPOOLED:-${DATABASE_URL:-}}}" \
  prisma migrate deploy
