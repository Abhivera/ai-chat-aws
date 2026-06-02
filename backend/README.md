# Backend

AWS CDK infrastructure and Lambda handlers for the AI instructor chat backend.

## Layout

```
backend/
├── infrastructure/     # CDK stacks (API, DB, WAF, etc.)
├── prompts/            # Version-controlled system prompts + model configs
├── scripts/            # Operational scripts (seed prompts)
├── src/
│   ├── lambdas/        # Lambda entrypoints (one folder per function)
│   └── shared/         # Reusable runtime code (Bedrock, AppSync, DynamoDB)
├── package.json
└── tsconfig*.json
```

## Commands

| Command | Description |
|---------|-------------|
| `npm run build` | Compile CDK TypeScript |
| `npm run cdk deploy` | Deploy stacks (from `backend/`) |
| `npm run typecheck:lambdas` | Type-check Lambda/shared code |
| `npm run seed:prompt -- <key>` | Seed one model prompt into DynamoDB |

## Deploy flow

1. `npm install` in `backend/`
2. `npm run cdk deploy` (or use repo `scripts/install.bash`)
3. Seed all models: run `insert-prompt.bash` for each key, or `npm run seed:prompt -- <key>`
4. `scripts/prompt-switch.bash <key>` to set the active model via SSM

See the root [README.md](../README.md) for full environment and operations guidance.

## Chat API structure

The chat pipeline has two API contracts:

1. **REST ingestion** (`POST /messages`) for user message enqueue.
2. **AppSync subscription event** (`onInstructorReply`) for async instructor response.

### REST request body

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

### REST success response

```json
{
  "status": "accepted",
  "message": "Message queued for processing",
  "messageId": "01JZ...",
  "requestId": "api-gw-request-id"
}
```

### AppSync `InstructorReply` payload

`request` and `response` are the canonical nested structures.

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
