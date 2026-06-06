#!/bin/bash
# Seed P2P Chat demo users in DynamoDB (requires AWS credentials + deployed tables).

set -euo pipefail

GREEN='\033[0;32m'
BLUE='\033[0;34m'
RED='\033[0;31m'
NC='\033[0m'

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
BACKEND_DIR="$SCRIPT_DIR/../backend"

if [ -f "$SCRIPT_DIR/../.env" ]; then
  set -a
  # shellcheck disable=SC1091
  source "$SCRIPT_DIR/../.env"
  set +a
fi

echo -e "${BLUE}[INFO] Refreshing cdk-outputs.json (optional)...${NC}"
bash "$SCRIPT_DIR/refresh-outputs.bash" "${STACK_NAME:-P2PChat}" 2>/dev/null || true

cd "$BACKEND_DIR"
npm install --silent

EXTRA_ARGS=()
for arg in "$@"; do
  EXTRA_ARGS+=("$arg")
done

echo -e "${BLUE}[INFO] Seeding users...${NC}"
npx ts-node --project tsconfig.scripts.json scripts/seed-users.ts "${EXTRA_ARGS[@]}"

echo -e "${GREEN}[SUCCESS] Seed complete.${NC}"
