import { invokeModelWithRetry } from "../../shared/bedrock/converse";
import { normalizeHistory } from "../../shared/bedrock/messages";
import { ddb } from "../../shared/aws/clients";
import { deliverInstructorReply } from "../../shared/appsync/client";
import { FALLBACK_REPLY } from "../../shared/constants";
import { ENV } from "../../shared/env";
import { log } from "../../shared/logger";
import { getModelUUID, getPrompt } from "../../shared/prompt-store";
import type { InstructorReplyPayload, QueueEnvelope } from "../../shared/types";

export const processMessage = async (message: QueueEnvelope): Promise<void> => {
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

  let promptItem;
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
  const history = normalizeHistory(message.message.conversationHistory);

  const replyBase: InstructorReplyPayload = {
    messageId: message.message.messageId,
    timestamp: message.message.timestamp,
    userId: message.message.userId,
    userMessage: message.message.userMessage,
    assistantMessage: FALLBACK_REPLY,
    modelId,
  };

  let assistantMessage = FALLBACK_REPLY;
  let responseStatus: "success" | "fallback" = "success";

  try {
    assistantMessage = await invokeModelWithRetry(
      modelId,
      config,
      history,
      userMessage,
      message
    );
    log("info", "Received Bedrock instructor response");
  } catch (e) {
    responseStatus = "fallback";
    log("error", "Error invoking Bedrock model, sending fallback reply", {
      error: (e as Error)?.message,
    });
  }
  const generatedAt = new Date().toISOString();

  const messageData = {
    messageId: message.message.messageId,
    timestamp: message.message.timestamp,
    userId: message.message.userId,
    modelId,
    status: responseStatus,
    request: {
      userName: message.message.userName,
      userMessage: message.message.userMessage,
      conversationHistory: history,
    },
    response: {
      assistantMessage,
      generatedAt,
      status: responseStatus,
    },
    // Keep flattened fields for compatibility with any existing readers.
    userName: message.message.userName,
    userMessage: message.message.userMessage,
    assistantMessage,
  };

  try {
    await ddb.put({
      TableName: ENV.messagesTable,
      Item: messageData,
      ConditionExpression: "attribute_not_exists(#pk) AND attribute_not_exists(#sk)",
      ExpressionAttributeNames: {
        "#pk": "userId",
        "#sk": "timestamp",
      },
    });
  } catch (err) {
    log("warn", "Failed to persist conversation turn", { error: (err as Error)?.message });
  }

  const instructorReply: InstructorReplyPayload = {
    ...replyBase,
    assistantMessage,
    request: {
      userName: message.message.userName,
      userMessage: message.message.userMessage,
      conversationHistory: history,
    },
    response: {
      assistantMessage,
      generatedAt,
      status: responseStatus,
    },
  };

  try {
    await deliverInstructorReply(instructorReply);
    log("info", "Instructor reply delivered to user");
  } catch (err) {
    log("error", "Failed to deliver instructor reply", { error: (err as Error)?.message });
    throw err;
  }
};
