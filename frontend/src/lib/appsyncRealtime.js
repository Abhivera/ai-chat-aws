import {
  APPSYNC_API_KEY,
  APPSYNC_HOST,
  GRAPHQL_REAL_TIME_API_ENDPOINT,
} from "../config/config";

/** AppSync real-time uses the graphql-ws subprotocol (connection_init → start → data). */
export const APPSYNC_WS_PROTOCOL = "graphql-ws";

export const INSTRUCTOR_REPLY_SUBSCRIPTION = `
  subscription OnInstructorReply($userId: ID!) {
    onInstructorReply(userId: $userId) {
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

export const buildAppSyncWebSocketUrl = () => {
  const header = {
    host: APPSYNC_HOST,
    "x-api-key": APPSYNC_API_KEY,
  };
  const encodedHeader = btoa(JSON.stringify(header));
  return `${GRAPHQL_REAL_TIME_API_ENDPOINT}?header=${encodeURIComponent(
    encodedHeader
  )}&payload=e30=`;
};

export const buildSubscriptionStartMessage = (subscriptionId, userId) => ({
  id: subscriptionId,
  type: "start",
  payload: {
    data: JSON.stringify({
      query: INSTRUCTOR_REPLY_SUBSCRIPTION,
      variables: { userId },
    }),
    extensions: {
      authorization: {
        host: APPSYNC_HOST,
        "x-api-key": APPSYNC_API_KEY,
      },
    },
  },
});

export const parseAppSyncFrame = (raw) => {
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
};
