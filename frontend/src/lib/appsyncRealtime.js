import {
  APPSYNC_HOST,
  GRAPHQL_REAL_TIME_API_ENDPOINT,
  TOKEN_STORAGE_KEY,
} from "../config/config";

export const APPSYNC_WS_PROTOCOL = "graphql-ws";

export const ON_NEW_MESSAGE_SUBSCRIPTION = `
  subscription OnNewMessage($conversationId: ID!) {
    onNewMessage(conversationId: $conversationId) {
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

export const ON_MESSAGE_STATUS_SUBSCRIPTION = `
  subscription OnMessageStatusUpdate($conversationId: ID!) {
    onMessageStatusUpdate(conversationId: $conversationId) {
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

export const ON_PRESENCE_UPDATE_SUBSCRIPTION = `
  subscription OnPresenceUpdate($userId: ID!) {
    onPresenceUpdate(userId: $userId) {
      userId
      username
      displayName
      avatarColor
      isOnline
      lastSeen
    }
  }
`;

const getAuthHeader = () => {
  const token = localStorage.getItem(TOKEN_STORAGE_KEY);
  if (!token) return null;
  return {
    host: APPSYNC_HOST,
    Authorization: `Bearer ${token}`,
  };
};

export const buildAppSyncWebSocketUrl = () => {
  const header = getAuthHeader();
  if (!header) {
    throw new Error("Not authenticated");
  }
  const encodedHeader = btoa(JSON.stringify(header));
  return `${GRAPHQL_REAL_TIME_API_ENDPOINT}?header=${encodeURIComponent(
    encodedHeader
  )}&payload=e30=`;
};

export const buildSubscriptionStartMessage = (subscriptionId, query, variables) => {
  const auth = getAuthHeader();
  return {
    id: subscriptionId,
    type: "start",
    payload: {
      data: JSON.stringify({ query, variables }),
      extensions: {
        authorization: auth,
      },
    },
  };
};

export const parseAppSyncFrame = (raw) => {
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
};
