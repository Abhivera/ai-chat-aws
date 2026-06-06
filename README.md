# P2P Chat (AWS)

Real-time user-to-user chat on AWS: custom JWT auth, AppSync GraphQL subscriptions, DynamoDB, API Gateway, Lambda, CDK, React frontend on S3/CloudFront.

## Prerequisites

- Node.js 20+, npm 10.8+, AWS CLI, `jq`
- AWS credentials with permission to deploy CDK resources
- Copy `backend/.env.example` → `backend/.env` and set `AWS_PROFILE`, `CDK_DEFAULT_ACCOUNT`, `CDK_DEFAULT_REGION`

## First-time setup (full stack)

Run once per AWS account/region (or when standing up a new environment):

```bash
# 1. Bootstrap CDK (once per account/region)
cd backend && npm run cdk:bootstrap

# 2. Deploy backend + publish frontend (or use the all-in-one script)
cd ../scripts && ./install.bash

# 3. Set JWT signing secret (required before login works)
./set-jwt-secret.bash "your-strong-secret"

# 4. Optional: seed demo users
cd ../backend && npm run seed:users -- --with-chat
```

Open the CloudFront URL from the deploy output. Demo login: `alice` / `pass123`.

On **Git Bash (Windows)**, do not pass bare paths like `/P2PChat/...` to scripts — MSYS may rewrite them. Use the provided scripts instead.

---

## When to deploy backend vs frontend

| What changed | Deploy backend | Deploy frontend |
|--------------|:--------------:|:---------------:|
| CDK stacks (`backend/infrastructure/`) | Yes | No* |
| Lambda handlers (`backend/src/lambdas/`) | Yes | No |
| Shared Lambda code (`backend/src/shared/`) | Yes | No |
| GraphQL schema (`schema.graphql`) | Yes | No* |
| DynamoDB access patterns / table config | Yes | No |
| JWT secret rotation | SSM only† | No |
| React UI, styles, hooks (`frontend/src/`) | No | Yes |
| Frontend dependencies only (`frontend/package.json`) | No | Yes |

\* **Republish the frontend** after a backend deploy if API endpoints or stack outputs changed (new stack, region, or recreated API Gateway/AppSync). The UI bakes endpoints into the production build.

† Use `./scripts/set-jwt-secret.bash` — no CDK redeploy required.

### Deploy backend (CDK)

Use when anything under `backend/` that affects AWS infrastructure or Lambdas changes.

```bash
cd backend
npm install
npm run cdk:deploy
```

This updates CloudFormation, Lambdas, AppSync, DynamoDB, API Gateway, S3 bucket, and CloudFront distribution config. It writes `backend/infrastructure/cdk-outputs.json`.

After backend deploy, **either**:

- **Production:** republish the frontend so `.env.production` picks up new endpoints (see below), or  
- **Local dev:** refresh `frontend/.env.local` from stack outputs (see [Local frontend development](#local-frontend-development)).

### Deploy frontend only

Use when you only changed the React app and the live stack’s API URLs are unchanged.

```bash
cd scripts
./publish.bash
```

This script:

1. Refreshes `cdk-outputs.json` from the live CloudFormation stack  
2. Writes `frontend/.env.production` with `AuthApiEndpoint`, GraphQL HTTP, and realtime `wss://` URLs  
3. Builds the React app and syncs `build/` to the S3 static bucket  
4. Invalidates the CloudFront cache

Override stack name: `STACK_NAME=YourStack ./publish.bash`

### Deploy both (backend + frontend)

Use when:

- First deploy to an environment  
- You changed backend **and** frontend in the same session  
- API endpoints or stack outputs may have changed  

```bash
cd scripts
./install.bash          # cdk:deploy + publish.bash
```

Or manually: `cd backend && npm run cdk:deploy`, then `cd ../scripts && ./publish.bash`.

---

## Architecture

- **REST** `POST /auth/register`, `POST /auth/login` → JWT  
- **AppSync** queries/mutations (JWT authorizer) + WebSocket subscriptions  
- **DynamoDB** users, conversations, messages  
- **No** Cognito, Firebase, or SQS  

## Local frontend development

No S3/CloudFront publish needed. Point the dev server at the **already deployed** stack:

1. Ensure the backend stack is deployed (`npm run cdk:deploy` in `backend/`).  
2. Copy `frontend/.env.example` → `frontend/.env.local`.  
3. Fill values from `backend/infrastructure/cdk-outputs.json` (or run `cd scripts && ./refresh-outputs.bash` first):

   | `.env.local` variable | Stack output / rule |
   |-----------------------|---------------------|
   | `REACT_APP_AUTH_API_ENDPOINT` | `AuthApiEndpoint` |
   | `REACT_APP_GRAPHQL_API_ENDPOINT` | `GraphQlApiEndpoint` |
   | `REACT_APP_GRAPHQL_REAL_TIME_API_ENDPOINT` | Same host as GraphQL, replace `appsync-api` → `appsync-realtime-api`, `https://` → `wss://` |

```bash
cd frontend && npm install && npm start
```

Redeploy **backend** when APIs or auth behavior change; redeploy **frontend to S3** only when you want production users to see UI changes.

## Scripts

| Script | Purpose |
|--------|---------|
| `scripts/install.bash` | Bootstrap (if needed) + CDK deploy + frontend publish |
| `scripts/publish.bash` | Build and sync frontend to S3 (no CDK) |
| `scripts/refresh-outputs.bash` | Refresh `cdk-outputs.json` from CloudFormation |
| `scripts/set-jwt-secret.bash` | Create/update SSM JWT secret |
| `scripts/seed-users.bash` | Seed DynamoDB demo users |

Default stack name: `P2PChat`. See `backend/README.md` and `frontend/README.md` for component details.

## Tear down

```bash
cd backend && npm run cdk -- destroy
```
