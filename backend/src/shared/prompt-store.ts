import { GetParameterCommand } from "@aws-sdk/client-ssm";
import { CACHE_TTL_MS } from "./constants";
import { ENV } from "./env";
import { log } from "./logger";
import type { PromptItem } from "./types";
import { ddb, ssmClient } from "./aws/clients";

let modelUUIDCache: { value: string | null; timestamp: number } = { value: null, timestamp: 0 };
let promptCache: { value: PromptItem | null; timestamp: number } = { value: null, timestamp: 0 };

export const getModelUUID = async (): Promise<string | null> => {
  const now = Date.now();
  if (now - modelUUIDCache.timestamp < CACHE_TTL_MS) {
    return modelUUIDCache.value;
  }

  try {
    const response = await ssmClient.send(new GetParameterCommand({ Name: ENV.ssmParameterName }));
    const newValue = response.Parameter?.Value;
    if (!newValue) {
      throw new Error("Active model UUID parameter is empty");
    }
    const previousValue = modelUUIDCache.value;
    modelUUIDCache = { value: newValue, timestamp: now };

    if (newValue !== previousValue) {
      promptCache = { value: null, timestamp: 0 };
    }

    return newValue;
  } catch (error) {
    log("error", "Error fetching model UUID from SSM", { error: (error as Error)?.message });
    throw error;
  }
};

export const getPrompt = async (modelUUID: string): Promise<PromptItem | null> => {
  const now = Date.now();
  if (now - promptCache.timestamp < CACHE_TTL_MS && promptCache.value) {
    return promptCache.value;
  }

  try {
    const response = await ddb.get({
      TableName: ENV.promptTable,
      Key: { promptId: modelUUID },
    });
    const newPrompt = (response.Item as PromptItem | undefined) ?? null;
    promptCache = { value: newPrompt, timestamp: now };
    return newPrompt;
  } catch (error) {
    log("error", "Error fetching prompt from DynamoDB", { error: (error as Error)?.message });
    throw error;
  }
};
