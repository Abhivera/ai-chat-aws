import { SSMClient, GetParameterCommand } from "@aws-sdk/client-ssm";
import { DynamoDBDocument } from "@aws-sdk/lib-dynamodb";
import { DynamoDB } from "@aws-sdk/client-dynamodb";
import { BedrockRuntimeClient, ConverseCommand } from "@aws-sdk/client-bedrock-runtime";
import { SQSClient, SendMessageCommand } from "@aws-sdk/client-sqs";
import https, { RequestOptions } from "https";
import { URL } from "url";

type LogLevel = "info" | "warn" | "error";
type Dict = Record<string, unknown>;

interface MessagePayload {
  messageId: string;
  userId: string;
  userName: string;
  userMessage: string;
  timestamp: string;
  bedrockResponse?: string;
  modelId?: string;
}

interface QueueEnvelope {
  message: MessagePayload;
}

interface PromptConfig {
  systemPrompt: string;
  parameters: {
    maxTokens: number;
    temperature: number;
    topP: number;
  };
}

interface PromptItem {
  modelId: string;
  config: PromptConfig;
}

const CACHE_TTL = 60000;

const requireEnv = (name: string): string => {
  const value = process.env[name];
  if (!value) {
    throw new Error(`Missing required environment variable: ${name}`);
  }
  return value;
};

const ENV = {
  ssmParameterName: requireEnv("SSM_PARAMETER_NAME"),
  approvedMessagesTable: requireEnv("APPROVED_MESSAGES_TABLE"),
  unapprovedMessagesTable: requireEnv("UNAPPROVED_MESSAGES_TABLE"),
  hallucinationsTable: requireEnv("HALLUCINATIONS_TABLE"),
  promptTable: requireEnv("PROMPT_TABLE"),
  guardrailIdentifier: requireEnv("GUARDRAIL_IDENTIFIER"),
  guardrailVersion: requireEnv("GUARDRAIL_VERSION"),
  dlqQueueUrl: requireEnv("DLQ_QUEUE_URL"),
  graphqlApiEndpoint: requireEnv("GRAPHQL_API_ENDPOINT"),
  appsyncApiKey: requireEnv("APPSYNC_API_KEY"),
};

const log = (level: LogLevel, message: string, meta: Dict = {}) => {
  const payload = {
    level,
    message,
    service: "message-processor",
    timestamp: new Date().toISOString(),
    ...meta,
  };
  const line = JSON.stringify(payload);
  if (level === "error" || level === "warn") {
    console.error(line);
    return;
  }
  console.log(line);
};

const ddb = DynamoDBDocument.from(new DynamoDB());
const sqsClient = new SQSClient();
const ssmClient = new SSMClient();

let modelUUIDCache: { value: string | null; timestamp: number } = { value: null, timestamp: 0 };
let promptCache: { value: PromptItem | null; timestamp: number } = { value: null, timestamp: 0 };

const MAX_RETRIES = 3;
const BASE_DELAY = 1000;

const calculateBackoff = (attempt: number): number => {
  const jitter = Math.random() * 1000;
  return Math.min(2 ** attempt * BASE_DELAY + jitter, 10000);
};

const getModelUUID = async (): Promise<string | null> => {
  const now = Date.now();
  if (now - modelUUIDCache.timestamp < CACHE_TTL) {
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

const getPrompt = async (modelUUID: string): Promise<PromptItem | null> => {
  const now = Date.now();
  if (now - promptCache.timestamp < CACHE_TTL && promptCache.value) {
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

const createConverseCommand = (
  modelId: string,
  config: PromptConfig,
  userMessage: string
): ConverseCommand => {
  const { systemPrompt, parameters } = config;

  const baseConfig: Dict = {
    modelId,
    messages: [
      {
        role: "user",
        content: [
          {
            text: modelId.startsWith("amazon") ? `${systemPrompt}\n\n${userMessage}` : userMessage,
          },
        ],
      },
    ],
    inferenceConfig: {
      maxTokens: parameters.maxTokens,
      temperature: parameters.temperature,
      topP: parameters.topP,
    },
    guardrailConfig: {
      guardrailIdentifier: ENV.guardrailIdentifier,
      guardrailVersion: ENV.guardrailVersion,
    },
  };

  if (!modelId.startsWith("amazon")) {
    (baseConfig as Dict).system = [{ text: systemPrompt }];
  }

  return new ConverseCommand(baseConfig as never);
};

const sendToDLQ = async (messageData: unknown): Promise<void> => {
  try {
    await sqsClient.send(
      new SendMessageCommand({
        QueueUrl: ENV.dlqQueueUrl,
        MessageBody: JSON.stringify(messageData),
        MessageGroupId: "default",
      })
    );
  } catch (error) {
    log("error", "Error sending message to DLQ", { error: (error as Error)?.message });
    throw error;
  }
};

const invokeModelWithRetry = async (
  modelId: string,
  config: PromptConfig,
  userMessage: string,
  messageData: unknown
): Promise<string> => {
  const client = new BedrockRuntimeClient({});

  for (let attempt = 0; attempt < MAX_RETRIES; attempt++) {
    try {
      const command = createConverseCommand(modelId, config, userMessage);
      const response = await client.send(command);
      const text = response?.output?.message?.content?.[0]?.text;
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

const createMessageInput = (message: MessagePayload): MessagePayload => ({
  messageId: message.messageId,
  userId: message.userId,
  userName: message.userName,
  userMessage: message.userMessage,
  timestamp: message.timestamp,
  bedrockResponse: message.bedrockResponse,
  modelId: message.modelId,
});

const executeGraphQLOperation = async (
  operationType: string,
  message: MessagePayload,
  mutation: string
): Promise<unknown> => {
  try {
    const result = (await makeHttpRequest(
      ENV.graphqlApiEndpoint,
      {
        method: "POST",
        headers: {
          "x-api-key": ENV.appsyncApiKey,
        },
      },
      {
        query: mutation,
        variables: { message: createMessageInput(message) },
      }
    )) as { errors?: unknown; data?: Record<string, unknown> };

    if (result.errors) {
      log("error", "GraphQL operation returned errors", {
        operationType,
        errors: result.errors,
      });
      throw new Error(`[ERROR] Failed to ${operationType}`);
    }

    return result.data?.[operationType];
  } catch (error) {
    log("error", "GraphQL operation failed", {
      operationType,
      error: (error as Error)?.message,
    });
    throw error;
  }
};

const broadcastMessage = async (message: MessagePayload): Promise<unknown> => {
  const mutation = `
    mutation BroadcastMessage($message: MessageInput!) {
      broadcastMessage(message: $message) {
        messageId
        userId
        userName
        userMessage
        timestamp
        modelId
      }
    }
  `;

  return executeGraphQLOperation("broadcastMessage", message, mutation);
};

const sendNotification = async (message: MessagePayload): Promise<unknown> => {
  const mutation = `
    mutation SendNotification($message: MessageInput!) {
      sendNotification(message: $message) {
        userId
        userMessage
      }
    }
  `;

  return executeGraphQLOperation("sendNotification", message, mutation);
};

const handleBroadcastMessage = async (message: MessagePayload): Promise<MessagePayload> => {
  const requiredFields: (keyof MessagePayload)[] = [
    "messageId",
    "userId",
    "userName",
    "userMessage",
    "timestamp",
  ];
  for (const field of requiredFields) {
    if (!message[field]) {
      log("error", "Missing required field", { field, action: "broadcastMessage" });
      throw new Error(`Missing required field: ${field}`);
    }
  }

  return message;
};

const handleSendNotification = async (
  message: MessagePayload
): Promise<Pick<MessagePayload, "userId" | "userMessage">> => {
  const requiredFields: (keyof MessagePayload)[] = [
    "messageId",
    "userId",
    "userName",
    "userMessage",
    "timestamp",
    "bedrockResponse",
    "modelId",
  ];
  for (const field of requiredFields) {
    if (!message[field]) {
      log("error", "Missing required field", { field, action: "sendNotification" });
      throw new Error(`[ERROR] Missing required field: ${field}`);
    }
  }

  return {
    userId: message.userId,
    userMessage: message.userMessage,
  };
};

const processMessage = async (message: QueueEnvelope): Promise<void> => {
  let activeModel: string | null;
  try {
    activeModel = await getModelUUID();
  } catch (err) {
    log("error", "Error fetching active model UUID from SSM", { error: (err as Error)?.message });
    throw err;
  }

  if (!activeModel) {
    throw new Error("Active model UUID is empty");
  }

  let promptItem: PromptItem | null;
  try {
    promptItem = await getPrompt(activeModel);
  } catch (err) {
    log("error", "Error fetching prompt from DynamoDB", { error: (err as Error)?.message });
    throw err;
  }

  if (!promptItem) {
    log("error", "Prompt not found in DynamoDB");
    throw new Error("[ERROR] Prompt not found");
  }

  const { modelId, config } = promptItem;
  const userMessage = message.message.userMessage;

  try {
    const bedrockResponse = await invokeModelWithRetry(modelId, config, userMessage, message);
    log("info", "Received Bedrock moderation response");

    const messageData: MessagePayload = {
      messageId: message.message.messageId,
      timestamp: message.message.timestamp,
      userId: message.message.userId,
      userName: message.message.userName,
      userMessage: message.message.userMessage,
      bedrockResponse: bedrockResponse.trim(),
      modelId: modelId,
    };
    if (bedrockResponse.trim() === "y") {
      await ddb.put({
        TableName: ENV.approvedMessagesTable,
        Item: messageData,
      });
      log("info", "Message approved, broadcasting");
      await broadcastMessage(messageData);
    } else if (bedrockResponse.trim() === "n") {
      await ddb.put({
        TableName: ENV.unapprovedMessagesTable,
        Item: messageData,
      });
      log("info", "Message blocked, sending notification");
      await sendNotification(messageData);
    } else {
      await ddb.put({
        TableName: ENV.hallucinationsTable,
        Item: messageData,
      });
      log("warn", "Unexpected Bedrock response, storing as hallucination");
    }
  } catch (e) {
    log("error", "Error invoking Bedrock model", { error: (e as Error)?.message });
    throw e;
  }
};

const makeHttpRequest = (
  url: string,
  options: { method: string; headers?: Record<string, string> },
  body?: unknown
): Promise<unknown> => {
  return new Promise((resolve, reject) => {
    const urlObj = new URL(url);
    const requestOptions: RequestOptions = {
      ...options,
      hostname: urlObj.hostname,
      path: urlObj.pathname,
      port: 443,
      headers: {
        "Content-Type": "application/json",
        ...(options.headers || {}),
      },
    };

    const req = https.request(requestOptions, (res) => {
      let data = "";
      res.on("data", (chunk) => (data += chunk));
      res.on("end", () => {
        if (res.statusCode !== undefined && res.statusCode >= 200 && res.statusCode < 300) {
          try {
            resolve(JSON.parse(data));
          } catch {
            reject(new Error("Failed to parse response"));
          }
        } else {
          reject(new Error(`Request failed with status ${res.statusCode}`));
        }
      });
    });

    req.on("error", reject);

    if (body) {
      req.write(JSON.stringify(body));
    }
    req.end();
  });
};

interface SqsRecord {
  body: string;
}
interface LambdaEvent {
  Records?: SqsRecord[];
  info?: { fieldName?: string };
  arguments?: { message?: MessagePayload };
  message?: MessagePayload;
}

export const handler = async (event: LambdaEvent): Promise<{ statusCode: number } | unknown> => {
  let messages: QueueEnvelope[] = [];
  if (Array.isArray(event.Records)) {
    messages = event.Records.map((record) => JSON.parse(record.body) as QueueEnvelope);
  } else if (event.info && event.info.fieldName === "broadcastMessage") {
    if (!event.arguments?.message) {
      throw new Error("Missing message argument for broadcastMessage");
    }
    return await handleBroadcastMessage(event.arguments.message);
  } else if (event.info && event.info.fieldName === "sendNotification") {
    if (!event.arguments?.message) {
      throw new Error("Missing message argument for sendNotification");
    }
    return await handleSendNotification(event.arguments.message);
  } else {
    if (!event.message) {
      throw new Error("Missing message payload in event");
    }
    messages = [event as QueueEnvelope];
  }

  try {
    await Promise.all(
      messages.map(async (message) => {
        try {
          await processMessage(message);
        } catch (error) {
          log("error", "Error processing message", { error: (error as Error)?.message });
          await sendToDLQ(message);
        }
      })
    );
  } catch (error) {
    log("error", "Error processing batch", { error: (error as Error)?.message });
  }

  return { statusCode: 200 };
};

