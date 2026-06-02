#!/bin/bash

# Refresh backend/infrastructure/cdk-outputs.json from live CloudFormation stack outputs.
# Preserves custom keys (e.g. HaikuModelUUID) that are not stack outputs.

CDK_OUTPUTS_FILE="../backend/infrastructure/cdk-outputs.json"
STACK_NAME="${1:-InstructorChat}"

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

PRESERVED_JSON=$(jq -c --arg s "$STACK_NAME" '
  (.[$s] // {})
  | {TitanModelUUID, HaikuModelUUID, Haiku35ModelUUID, LlamaModelUUID, NovaMicroModelUUID}
  | with_entries(select(.value != null))
' "$CDK_OUTPUTS_FILE" 2>/dev/null || echo "{}")

CF_OUTPUTS=$(aws cloudformation describe-stacks \
  --stack-name "$STACK_NAME" \
  --query "Stacks[0].Outputs" \
  --output json 2>/dev/null)

if [ $? -ne 0 ] || [ -z "$CF_OUTPUTS" ] || [ "$CF_OUTPUTS" = "null" ]; then
  echo -e "${RED}[ERROR] Could not read CloudFormation outputs for stack: $STACK_NAME${NC}"
  exit 1
fi

MERGED=$(jq -n \
  --argjson cf "$CF_OUTPUTS" \
  --argjson preserved "$PRESERVED_JSON" \
  '
    ($cf | map({(.OutputKey): .OutputValue}) | add) as $stack
    | $stack + $preserved
  ')

jq -n --arg s "$STACK_NAME" --argjson merged "$MERGED" '{($s): $merged}' > "$CDK_OUTPUTS_FILE"

echo -e "${GREEN}[SUCCESS] Refreshed $CDK_OUTPUTS_FILE from stack $STACK_NAME${NC}"
echo -e "${BLUE}[INFO] S3 bucket: $(jq -r --arg s "$STACK_NAME" '.[$s].S3BucketStaticAssetsName' "$CDK_OUTPUTS_FILE")${NC}"
