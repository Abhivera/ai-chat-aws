#!/bin/bash
# Bootstrap CDK in the single deployment region (CDK_DEFAULT_REGION / AWS_REGION).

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

if [ -f "$BACKEND_DIR/.env" ]; then
  set -a
  # shellcheck disable=SC1091
  source "$BACKEND_DIR/.env"
  set +a
fi

ACCOUNT="${CDK_DEFAULT_ACCOUNT:-}"
if [ -z "$ACCOUNT" ]; then
  ACCOUNT=$(aws sts get-caller-identity --query Account --output text)
fi

REGION="${CDK_DEFAULT_REGION:-${AWS_REGION:-ap-south-1}}"

echo -e "${BLUE}[INFO] CDK bootstrap aws://${ACCOUNT}/${REGION}${NC}"

cd "$BACKEND_DIR"
npm install --silent
npm run cdk -- bootstrap "aws://${ACCOUNT}/${REGION}"

echo -e "\n${GREEN}[SUCCESS] Bootstrap complete. Deploy: cd backend && npm run cdk:deploy${NC}"
