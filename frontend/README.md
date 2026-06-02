# Frontend — AI Instructor Chat

React SPA served from S3/CloudFront. It sends chat messages over **REST** and receives instructor replies over **AppSync GraphQL subscriptions** via **WebSocket**.

## End-to-end flow

```
Browser                         AWS
───────                         ───
POST /messages  ──────────────► API Gateway → SQS FIFO
                                      │
                                      ▼
                               Lambda (message processor)
                                      │
                               Bedrock Converse (model)
                                      │
                               AppSync mutation instructorReply
                                      │
WebSocket subscription ◄──────── AppSync publishes onInstructorReply(userId)
```

1. **Send**: `MessageInput` POSTs JSON to `REACT_APP_REST_API_ENDPOINT` (API Gateway → SQS).
2. **Process**: Lambda reads the queue, calls Bedrock, then invokes the `instructorReply` mutation on AppSync (HTTPS + API key).
3. **Receive**: The browser holds a WebSocket to AppSync Realtime (`wss://…appsync-realtime-api…`) subscribed to `onInstructorReply(userId: …)`. When the mutation runs, AppSync pushes the payload to that subscriber.

## API contract

### 1) REST request (frontend -> API Gateway)

`POST /messages`

```json
{
  "message": {
    "messageId": "01JZ...",
    "userId": "user-123",
    "userName": "Abhijit",
    "userMessage": "How do I prepare for my exam?",
    "timestamp": "2026-06-02T06:30:00.000Z",
    "conversationHistory": [
      { "role": "user", "content": "Hi" },
      { "role": "assistant", "content": "Hello! How can I help?" }
    ]
  }
}
```

### 2) REST response (API Gateway -> frontend)

```json
{
  "status": "accepted",
  "message": "Message queued for processing",
  "messageId": "01JZ...",
  "requestId": "api-gw-request-id"
}
```

### 3) AppSync subscription payload (backend -> frontend)

`subscription onInstructorReply(userId: ID!)`

```json
{
  "userId": "user-123",
  "messageId": "01JZ...",
  "userMessage": "How do I prepare for my exam?",
  "assistantMessage": "Let's break exam prep into a weekly plan...",
  "timestamp": "2026-06-02T06:30:00.000Z",
  "modelId": "anthropic.claude-3-haiku-20240307-v1:0",
  "request": {
    "userName": "Abhijit",
    "userMessage": "How do I prepare for my exam?",
    "conversationHistory": [
      { "role": "user", "content": "Hi" },
      { "role": "assistant", "content": "Hello! How can I help?" }
    ]
  },
  "response": {
    "assistantMessage": "Let's break exam prep into a weekly plan...",
    "generatedAt": "2026-06-02T06:30:02.100Z",
    "status": "success"
  }
}
```

`response.status` is `"fallback"` when Bedrock invocation fails and the fallback safety message is returned.

## AppSync & WebSocket (how it works)

AppSync exposes two endpoints:

| Endpoint | Protocol | Used for |
|----------|----------|----------|
| `https://…appsync-api…/graphql` | HTTP POST | Mutations/queries (Lambda uses this) |
| `wss://…appsync-realtime-api…/graphql` | WebSocket (`graphql-ws`) | Subscriptions |

The client (`useAppSyncInstructorSubscription` + `lib/appsyncRealtime.js`) implements the **graphql-ws** handshake:

1. Open WebSocket with base64-encoded API key in the query string.
2. Send `connection_init` → receive `connection_ack`.
3. Send `start` with the subscription document and `userId` variable.
4. Receive `data` frames when Lambda calls `instructorReply`.
5. Ignore `ka` (keep-alive) frames.

Authorization uses the **API key** in subscription `extensions.authorization` (same key as in `.env.production` from CDK outputs).

## Scalability

| Layer | Behavior |
|-------|----------|
| **CloudFront + S3** | Static assets scale globally; invalidation after deploy. |
| **API Gateway + WAF** | Rate limit per IP (e.g. 100 req / 5 min); horizontal scaling. |
| **SQS FIFO** | Buffers spikes; Lambda concurrency scales with queue depth; message group id orders per conversation chunk. |
| **Lambda** | Stateless workers; default account concurrency limits apply. |
| **Bedrock** | Model quotas and throttling per model/region. |
| **AppSync** | Managed WebSocket fan-out; subscription filtered by `userId` so each client only receives its own replies. Service quotas apply (concurrent connections, API requests). |

**Practical limits for this demo**

- One WebSocket per browser tab.
- API key embedded in the frontend is fine for demos; production should use **Amazon Cognito** (or IAM) instead of exposing keys.
- Very high concurrent users require quota increases for AppSync, Lambda, and Bedrock.

## Project layout

```
src/
├── hooks/
│   useAppSyncInstructorSubscription.js # WebSocket + reconnect
│   useChatThread.js                    # localStorage thread
│   useChatIdentity.js                  # userId / display name
├── lib/appsyncRealtime.js              # AppSync WS protocol helpers
├── components/Chat/                    # UI
└── pages/MainPage/
```

## Commands

```bash
npm install
npm start          # local dev (needs .env with API endpoints)
npm run build      # production build
```

Deploy to AWS from the repo root:

```bash
cd scripts
./publish.bash
```

This refreshes `cdk-outputs.json`, writes `frontend/.env.production`, builds, syncs to S3, and invalidates CloudFront.
