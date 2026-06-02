import { ENV } from "../env";
import { log } from "../logger";
import type { Dict, InstructorReplyPayload } from "../types";
import { makeHttpRequest } from "./http";

const executeGraphQLOperation = async (
  operationType: string,
  variables: Dict,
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
        variables,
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

export const deliverInstructorReply = async (reply: InstructorReplyPayload): Promise<unknown> => {
  const mutation = `
    mutation InstructorReply($message: InstructorReplyInput!) {
      instructorReply(message: $message) {
        userId
        messageId
        userMessage
        assistantMessage
        timestamp
        modelId
        request {
          userName
          userMessage
          conversationHistory {
            role
            content
          }
        }
        response {
          assistantMessage
          generatedAt
          status
        }
      }
    }
  `;

  return executeGraphQLOperation("instructorReply", { message: reply }, mutation);
};
