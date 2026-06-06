import { ENV } from "../env";
import { log } from "../logger";
import type { Dict, P2PMessage } from "../types";
import { signedGraphQLRequest } from "./iam-sign";

const executeGraphQLOperation = async (
  operationType: string,
  variables: Dict,
  mutation: string
): Promise<unknown> => {
  try {
    const result = (await signedGraphQLRequest(ENV.graphqlApiEndpoint, {
      query: mutation,
      variables,
    })) as { errors?: unknown; data?: Record<string, unknown> };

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

export const deliverMessage = async (message: P2PMessage): Promise<unknown> => {
  const mutation = `
    mutation DeliverMessage($message: MessageInput!) {
      deliverMessage(message: $message) {
        messageId
        conversationId
        senderId
        senderName
        content
        type
        timestamp
        status
        readBy
      }
    }
  `;
  return executeGraphQLOperation("deliverMessage", { message }, mutation);
};

export const updateMessageStatus = async (
  messageId: string,
  conversationId: string,
  status: string,
  readBy?: string[]
): Promise<unknown> => {
  const mutation = `
    mutation UpdateMessageStatus($messageId: ID!, $conversationId: ID!, $status: String!) {
      updateMessageStatus(messageId: $messageId, conversationId: $conversationId, status: $status) {
        messageId
        conversationId
        senderId
        senderName
        content
        type
        timestamp
        status
        readBy
      }
    }
  `;
  const result = await executeGraphQLOperation(
    "updateMessageStatus",
    { messageId, conversationId, status },
    mutation
  );
  if (readBy && result && typeof result === "object") {
    (result as P2PMessage).readBy = readBy;
  }
  return result;
};
