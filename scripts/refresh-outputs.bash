#!/bin/bash

# Refresh backend/infrastructure/cdk-outputs.json from live CloudFormation stack outputs.

CDK_OUTPUTS_FILE="../backend/infrastructure/cdk-outputs.json"
STACK_NAME="${1:-P2PChat}"

GREEN='\033[0;32m'
BLUE='\033[0;34m'
RED='\033[0;31m'
NC='\033[0m'

if ! command -v jq >/dev/null 2>&1; then
  echo -e "${RED}[ERROR] jq is required.${NC}"
  exit 1
fi

if [ ! -f "$CDK_OUTPUTS_FILE" ]; then
  echo -e "${RED}[ERROR] Missing $CDK_OUTPUTS_FILE${NC}"
  exit 1
fi

CF_OUTPUTS=$(aws cloudformation describe-stacks \
  --stack-name "$STACK_NAME" \
  --query "Stacks[0].Outputs" \
  --output json 2>/dev/null)

if [ $? -ne 0 ] || [ -z "$CF_OUTPUTS" ] || [ "$CF_OUTPUTS" = "null" ]; then
  echo -e "${RED}[ERROR] Could not read CloudFormation outputs for stack: $STACK_NAME${NC}"
  exit 1
fi

MERGED=$(jq -n --argjson cf "$CF_OUTPUTS" '
  ($cf | map({(.OutputKey): .OutputValue}) | add)
')

jq -n --arg s "$STACK_NAME" --argjson merged "$MERGED" '{($s): $merged}' > "$CDK_OUTPUTS_FILE"

echo -e "${GREEN}[SUCCESS] Refreshed $CDK_OUTPUTS_FILE from stack $STACK_NAME${NC}"
echo -e "${BLUE}[INFO] Auth API: $(jq -r --arg s "$STACK_NAME" '.[$s].AuthApiEndpoint' "$CDK_OUTPUTS_FILE")${NC}"
