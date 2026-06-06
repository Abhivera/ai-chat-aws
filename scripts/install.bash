#!/bin/bash

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

# Load optional root .env for deploy defaults
if [ -f ../.env ]; then
    set -a
    # shellcheck disable=SC1091
    source ../.env
    set +a
fi

# Color variables
GREEN='\033[0;32m'
BLUE='\033[0;34m'
YELLOW='\033[0;33m'
RED='\033[0;31m'
NC='\033[0m' # No Color

NODE_VERSION_REQ="20.0.0"
NPM_VERSION_REQ="10.8.2"

version_compare() {
    if [[ $1 == $2 ]]; then
        return 0
    fi
    local IFS=.
    local i ver1=($1) ver2=($2)
    for ((i=${#ver1[@]}; i<${#ver2[@]}; i++)); do ver1[i]=0; done
    for ((i=0; i<${#ver1[@]}; i++)); do
        if [[ -z ${ver2[i]} ]]; then ver2[i]=0; fi
        if ((10#${ver1[i]} > 10#${ver2[i]})); then return 1; fi
        if ((10#${ver1[i]} < 10#${ver2[i]})); then return 2; fi
    done
    return 0
}

check_version() {
    local command=$1
    local version_req=$2
    local version_current

    if ! command -v "$command" &> /dev/null; then
        echo -e "\n${RED}[ERROR] $command is not installed.${NC}"
        exit 1
    fi

    if [[ $command == "node" ]]; then
        version_current=$(node -v | cut -d 'v' -f 2)
    elif [[ $command == "npm" ]]; then
        version_current=$(npm -v)
    fi

    version_compare "$version_current" "$version_req"
    case $? in
        0|1) echo -e "\n${GREEN}[SUCCESS] $command $version_current OK${NC}" ;;
        2) echo -e "\n${RED}[ERROR] $command $version_current < required $version_req${NC}"; exit 1 ;;
    esac
}

check_dependencies() {
    echo -e "\n${BLUE}[INFO] Checking dependencies...${NC}"
    check_version "node" "$NODE_VERSION_REQ"
    check_version "npm" "$NPM_VERSION_REQ"
    command -v aws &> /dev/null || { echo -e "${RED}[ERROR] AWS CLI required${NC}"; exit 1; }
    command -v jq &> /dev/null || { echo -e "${RED}[ERROR] jq required${NC}"; exit 1; }
}

deploy_cdk_stack() {
    echo -e "\n${BLUE}[INFO] Deploying CDK stack...${NC}"
    cd "../backend" || exit 1
    npm install || exit 1
    npm run cdk:deploy || exit 1
    cd - > /dev/null || exit 1
}

main() {
    echo -e "\n${BLUE}[INFO] P2P Chat deployment${NC}"
    check_dependencies
    bash "$SCRIPT_DIR/bootstrap-cdk.bash"
    deploy_cdk_stack
    ./publish.bash
    echo -e "\n${GREEN}[SUCCESS] Deployment complete.${NC}"
    echo -e "${YELLOW}[NOTE] Set JWT secret: ./scripts/set-jwt-secret.bash \"<secret>\"${NC}"
}

main
