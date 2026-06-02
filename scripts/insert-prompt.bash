#!/bin/bash

# Seeds a model prompt from backend/prompts/ into DynamoDB.
# Usage: ./insert-prompt.bash <titan|haiku|haiku-3.5|llama|nova-micro>

set -euo pipefail

RED='\033[0;31m'
NC='\033[0m'

if [ -z "${1:-}" ]; then
  echo -e "\n${RED}[ERROR] Please provide a model name (titan, haiku, haiku-3.5, llama or nova-micro) as an argument.${NC}"
  exit 1
fi

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
BACKEND_DIR="$(cd "$SCRIPT_DIR/../backend" && pwd)"

cd "$BACKEND_DIR"
npm run seed:prompt -- "$1"
