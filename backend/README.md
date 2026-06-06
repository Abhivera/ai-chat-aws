# P2P Chat — Backend

AWS CDK nested stacks and Node.js Lambda handlers.

## Layout

```
infrastructure/     CDK stacks + GraphQL schema
src/lambdas/        auth-handler, jwt-authorizer, p2p-user-manager, p2p-message-router
src/shared/         DynamoDB helpers, JWT, AppSync IAM client
```

## Commands

```bash
npm install
npm run typecheck:lambdas
npm run cdk:synth
npm run cdk:deploy
```

**When to run `cdk:deploy`:** infrastructure, GraphQL schema, Lambda, or shared backend code changes. Frontend-only UI work does not need a CDK deploy — use `../scripts/publish.bash` instead. After deploy, republish the frontend if stack outputs (API URLs) changed. See the root [README](../README.md#when-to-deploy-backend-vs-frontend).

**First-time setup:** bootstrap CDK once in your deployment region:

```bash
npm run cdk:bootstrap
```

All resources deploy to `CDK_DEFAULT_REGION` (default `ap-south-1`). API Gateway uses a **regional** WAF in the same region; CloudFront has no separate WAF stack.

## Lambdas

| Function | Role |
|----------|------|
| `P2PChat-AuthHandler` | Register / login (bcrypt + JWT) |
| `P2PChat-JwtAuthorizer` | AppSync Lambda authorizer |
| `P2PChat-UserManager` | Queries + `createConversation` |
| `P2PChat-MessageRouter` | `sendMessage`, `markAsRead`, `updatePresence` |

Internal subscription fan-out uses IAM-signed calls to `deliverMessage` and `updateMessageStatus` (None resolvers).

## JWT secret

Parameter: `/P2PChat/JwtSecret` (SSM String). Create or rotate:

```bash
../scripts/set-jwt-secret.bash "<secret>"
```

## DynamoDB schema & seed users

See [docs/DYNAMODB.md](docs/DYNAMODB.md) for table keys, GSIs, and item shapes.

After deploy, seed demo accounts (`alice`, `bob`, `carol` / password `pass123`):

```bash
npm run seed:users
npm run seed:users -- --with-chat   # alice↔bob conversation + sample messages
npm run seed:users -- --force       # overwrite existing seed users
```

Or from repo root: `./scripts/seed-users.bash --with-chat`
