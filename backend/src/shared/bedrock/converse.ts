import { BedrockRuntimeClient, ConverseCommand } from "@aws-sdk/client-bedrock-runtime";
import { BASE_DELAY_MS, MAX_RETRIES } from "../constants";
import type { Dict, ConversationTurn, PromptConfig } from "../types";
import { log } from "../logger";
import { sendToDLQ } from "../aws/dlq";
import { buildBedrockMessages } from "./messages";

const calculateBackoff = (attempt: number): number => {
  const jitter = Math.random() * 1000;
  return Math.min(2 ** attempt * BASE_DELAY_MS + jitter, 10000);
};

const createConverseCommand = (
  modelId: string,
  config: PromptConfig,
  history: ConversationTurn[],
  userMessage: string
): ConverseCommand => {
  const { systemPrompt, parameters } = config;
  const messages = buildBedrockMessages(modelId, systemPrompt, history, userMessage);

  const baseConfig: Dict = {
    modelId,
    messages,
    inferenceConfig: {
      maxTokens: parameters.maxTokens,
      temperature: parameters.temperature,
      topP: parameters.topP,
    },
  };

  if (!modelId.startsWith("amazon")) {
    baseConfig.system = [{ text: systemPrompt }];
  }

  return new ConverseCommand(baseConfig as never);
};

export const invokeModelWithRetry = async (
  modelId: string,
  config: PromptConfig,
  history: ConversationTurn[],
  userMessage: string,
  messageData: unknown
): Promise<string> => {
  const client = new BedrockRuntimeClient({});

  for (let attempt = 0; attempt < MAX_RETRIES; attempt++) {
    try {
      const command = createConverseCommand(modelId, config, history, userMessage);
      const response = await client.send(command);
      const text = response?.output?.message?.content?.[0]?.text?.trim();
      if (text) return text;
      throw new Error("Unexpected response format from Bedrock");
    } catch (error) {
      const err = error as Error & { name?: string };
      if (err.name === "ThrottlingException" && attempt < MAX_RETRIES - 1) {
        const delay = calculateBackoff(attempt);
        log("warn", "Bedrock throttled, retrying", {
          retryDelayMs: delay,
          attempt: attempt + 1,
          maxRetries: MAX_RETRIES,
        });
        await new Promise((resolve) => setTimeout(resolve, delay));
      } else {
        log("error", "Failed processing after max retries, sending to DLQ", {
          maxRetries: MAX_RETRIES,
          error: err?.message,
        });
        await sendToDLQ(messageData);
        throw error;
      }
    }
  }

  throw new Error("Failed to process message");
};
