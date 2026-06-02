/**
 * Seeds a model prompt into DynamoDB from backend/prompts/.
 * Usage: npx ts-node --project tsconfig.scripts.json scripts/seed-prompt.ts <model-key>
 * Example: npx ts-node --project tsconfig.scripts.json scripts/seed-prompt.ts haiku
 */
import { randomUUID } from "crypto";
import { readFileSync, writeFileSync } from "fs";
import { join } from "path";
import { DynamoDBClient, PutItemCommand } from "@aws-sdk/client-dynamodb";

const BACKEND_ROOT = join(__dirname, "..");
const PROMPTS_ROOT = join(BACKEND_ROOT, "prompts");
const CDK_OUTPUTS_FILE = join(BACKEND_ROOT, "infrastructure", "cdk-outputs.json");

interface ModelManifest {
  key: string;
  modelId: string;
  displayName: string;
  outputKey: string;
  systemPromptFile: string;
  parameters: {
    maxTokens: number;
    temperature: number;
    topP: number;
  };
}

const VALID_KEYS = ["titan", "haiku", "haiku-3.5", "llama", "nova-micro"];

const loadModelManifest = (modelKey: string): ModelManifest => {
  const manifestPath = join(PROMPTS_ROOT, "models", `${modelKey}.json`);
  return JSON.parse(readFileSync(manifestPath, "utf-8")) as ModelManifest;
};

const loadSystemPrompt = (relativePath: string): string => {
  const promptPath = join(PROMPTS_ROOT, relativePath);
  return readFileSync(promptPath, "utf-8").trim();
};

const main = async (): Promise<void> => {
  const modelKey = process.argv[2];
  if (!modelKey || !VALID_KEYS.includes(modelKey)) {
    console.error(
      `[ERROR] Provide a model key: ${VALID_KEYS.join(", ")}`
    );
    process.exit(1);
  }

  const manifest = loadModelManifest(modelKey);
  const systemPrompt = loadSystemPrompt(manifest.systemPromptFile);
  const promptId = randomUUID();

  const outputs = JSON.parse(readFileSync(CDK_OUTPUTS_FILE, "utf-8")) as Record<
    string,
    Record<string, string>
  >;
  const stackName = Object.keys(outputs)[0];
  if (!stackName) {
    console.error("[ERROR] cdk-outputs.json has no stack outputs");
    process.exit(1);
  }

  const tableName = outputs[stackName].PromptStoreTableName;
  if (!tableName) {
    console.error("[ERROR] PromptStoreTableName missing in cdk-outputs.json");
    process.exit(1);
  }

  const client = new DynamoDBClient({});
  await client.send(
    new PutItemCommand({
      TableName: tableName,
      Item: {
        promptId: { S: promptId },
        modelId: { S: manifest.modelId },
        config: {
          M: {
            systemPrompt: { S: systemPrompt },
            parameters: {
              M: {
                maxTokens: { N: String(manifest.parameters.maxTokens) },
                temperature: { N: String(manifest.parameters.temperature) },
                topP: { N: String(manifest.parameters.topP) },
              },
            },
          },
        },
      },
    })
  );

  outputs[stackName][manifest.outputKey] = promptId;
  writeFileSync(CDK_OUTPUTS_FILE, `${JSON.stringify(outputs, null, 2)}\n`, "utf-8");

  console.log(`[SUCCESS] ${manifest.displayName} prompt seeded`);
  console.log(`  Prompt ID: ${promptId}`);
  console.log(`  Table:     ${tableName}`);
};

main().catch((err) => {
  console.error("[ERROR]", (err as Error).message);
  process.exit(1);
});
