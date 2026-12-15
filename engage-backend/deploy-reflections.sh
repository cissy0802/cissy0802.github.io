#!/usr/bin/env bash
# Deploy Owner-only Reflections backend changes:
#   1. Create private R2 bucket `bigcat-private` (if missing)
#   2. Apply updated D1 schema (`reflections`, `reflection_links`)
#   3. Deploy `bigcat-engage` Worker
set -euo pipefail

cd "$(dirname "$0")"
WRANGLER="${WRANGLER_BIN:-$HOME/.bigcat-hub/node_modules/.bin/wrangler}"
if [ ! -x "$WRANGLER" ]; then
  WRANGLER="npx wrangler"
fi

echo "==> Checking Wrangler OAuth login..."
if ! env -u CLOUDFLARE_API_TOKEN $WRANGLER whoami >/dev/null 2>&1; then
  echo "✗ Wrangler OAuth session expired or missing. Please run:"
  echo "    env -u CLOUDFLARE_API_TOKEN $WRANGLER login"
  exit 1
fi

echo "==> Ensuring private R2 bucket 'bigcat-private' exists..."
if env -u CLOUDFLARE_API_TOKEN $WRANGLER r2 bucket info bigcat-private >/dev/null 2>&1; then
  echo "  ✓ Bucket 'bigcat-private' already exists."
else
  env -u CLOUDFLARE_API_TOKEN $WRANGLER r2 bucket create bigcat-private
fi

echo "==> Applying D1 schema to 'bigcat-engage'..."
env -u CLOUDFLARE_API_TOKEN $WRANGLER d1 execute bigcat-engage --remote --file=schema.sql

echo "==> Deploying 'bigcat-engage' Worker..."
env -u CLOUDFLARE_API_TOKEN $WRANGLER deploy

# Restore git-tracked wrangler cache file if wrangler touched it
git checkout -- .wrangler/cache/wrangler-account.json 2>/dev/null || true
echo "✓ Reflections backend deployed cleanly."
