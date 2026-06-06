# P2P Chat — Frontend

React SPA: JWT auth, GraphQL over HTTPS, AppSync realtime over WebSocket (`graphql-ws`).

## Environment

| Variable | Purpose |
|----------|---------|
| `REACT_APP_AUTH_API_ENDPOINT` | REST base for `/register` and `/login` |
| `REACT_APP_GRAPHQL_API_ENDPOINT` | AppSync HTTPS endpoint |
| `REACT_APP_GRAPHQL_REAL_TIME_API_ENDPOINT` | AppSync realtime `wss://` URL |

Token storage key: `p2p_token` in `localStorage`.

## Development

Local dev uses `frontend/.env.local` (see repo root [README](../README.md#local-frontend-development)). No S3 publish required.

```bash
npm install
npm start
```

## Production publish

When only React code changed and API endpoints are unchanged:

```bash
cd ../scripts && ./publish.bash
```

Run this after a backend CDK deploy if `AuthApiEndpoint` or AppSync URLs changed. See [When to deploy backend vs frontend](../README.md#when-to-deploy-backend-vs-frontend).

## Key modules

- `hooks/useAuthUser.js` — login, register, session
- `lib/graphqlClient.js` — authenticated GraphQL HTTP
- `lib/appsyncRealtime.js` — subscription protocol + JWT headers
- `hooks/useP2PSubscription.js` — message + status subscriptions per conversation
