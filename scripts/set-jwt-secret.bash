#!/bin/bash
# Set JWT secret in SSM (Git Bash on Windows mangles paths like /P2PChat/... without this).

export MSYS2_ARG_CONV_EXCL="*"

SECRET="${1:-}"
if [ -z "$SECRET" ]; then
  echo "Usage: ./set-jwt-secret.bash <your-secret>"
  exit 1
fi

PARAM_NAME="/P2PChat/JwtSecret"

aws ssm put-parameter \
  --name "$PARAM_NAME" \
  --value "$SECRET" \
  --type String \
  --overwrite

echo "Updated $PARAM_NAME"
