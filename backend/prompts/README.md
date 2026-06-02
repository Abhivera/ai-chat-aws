# Prompts

Version-controlled prompts and model configuration for the chat backend.

## Layout

| Path | Purpose |
|------|---------|
| `system/` | System prompt text (Markdown). Edit `prof-morgan.md` to change persona and safety rules for all models. |
| `models/` | Per-model Bedrock settings (`modelId`, inference parameters, which system prompt file to use). |
| `manifest.json` | Index of supported model keys for seeding. |

## Seeding DynamoDB

After CDK deploy, register prompts from the repo (writes to `PromptStore` and updates `infrastructure/cdk-outputs.json`):

```bash
cd backend
npm run seed:prompt -- haiku
```

From the repo `scripts/` folder, `insert-prompt.bash` delegates to the same command.

Supported keys: `titan`, `haiku`, `haiku-3.5`, `llama`, `nova-micro`.

## Runtime

At runtime the message-processor Lambda loads the **active** prompt from DynamoDB using the UUID in SSM (`PromptSwitch` parameter). Switch models with `scripts/prompt-switch.bash`.
