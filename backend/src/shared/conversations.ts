import {
  GetCommand,
  PutCommand,
  QueryCommand,
  UpdateCommand,
} from "@aws-sdk/lib-dynamodb";
import { ddb } from "./aws/clients";
import { ENV } from "./env";
import { getUserById } from "./users";
import type { P2PConversation, P2PUser } from "./types";

export interface ConversationRecord {
  conversationId: string;
  participantUserId: string;
  participantIds: string[];
  lastMessageContent?: string;
  lastMessageSenderId?: string;
  lastMessageAt?: string;
  unreadCounts?: Record<string, number>;
  createdAt: string;
  updatedAt: string;
}

export const sortParticipantIds = (ids: string[]): string[] =>
  [...ids].sort();

export const conversationKey = (participantIds: string[]): string =>
  sortParticipantIds(participantIds).join("#");

export const getMembership = async (
  conversationId: string,
  participantUserId: string
): Promise<ConversationRecord | null> => {
  const result = await ddb.send(
    new GetCommand({
      TableName: ENV.conversationsTable,
      Key: { conversationId, participantUserId },
    })
  );
  return (result.Item as ConversationRecord) ?? null;
};

export const queryConversationsForUser = async (
  userId: string
): Promise<ConversationRecord[]> => {
  const result = await ddb.send(
    new QueryCommand({
      TableName: ENV.conversationsTable,
      IndexName: "ByParticipant",
      KeyConditionExpression: "participantUserId = :uid",
      ExpressionAttributeValues: { ":uid": userId },
      ScanIndexForward: false,
    })
  );
  return (result.Items as ConversationRecord[]) ?? [];
};

export const findExistingConversation = async (
  userId: string,
  otherUserIds: string[]
): Promise<string | null> => {
  const allIds = sortParticipantIds([userId, ...otherUserIds]);
  const memberships = await queryConversationsForUser(userId);

  for (const row of memberships) {
    const sorted = sortParticipantIds(row.participantIds);
    if (
      sorted.length === allIds.length &&
      sorted.every((id, i) => id === allIds[i])
    ) {
      return row.conversationId;
    }
  }
  return null;
};

export const enrichConversation = async (
  record: ConversationRecord,
  currentUserId: string
): Promise<P2PConversation> => {
  const participants: P2PUser[] = [];
  for (const pid of record.participantIds) {
    const user = await getUserById(pid);
    if (user) participants.push(user);
  }

  const unreadCount = record.unreadCounts?.[currentUserId] ?? 0;

  return {
    conversationId: record.conversationId,
    participants,
    lastMessageContent: record.lastMessageContent,
    lastMessageAt: record.lastMessageAt,
    unreadCount,
    updatedAt: record.updatedAt,
  };
};

export const createConversationRecords = async (
  conversationId: string,
  participantIds: string[]
): Promise<void> => {
  const now = new Date().toISOString();
  const sorted = sortParticipantIds(participantIds);

  await Promise.all(
    sorted.map((participantUserId) =>
      ddb.send(
        new PutCommand({
          TableName: ENV.conversationsTable,
          Item: {
            conversationId,
            participantUserId,
            participantIds: sorted,
            unreadCounts: Object.fromEntries(sorted.map((id) => [id, 0])),
            createdAt: now,
            updatedAt: now,
          },
        })
      )
    )
  );
};

export const updateConversationOnMessage = async (
  conversationId: string,
  participantIds: string[],
  senderId: string,
  content: string,
  timestamp: string
): Promise<void> => {
  const updatedAt = timestamp;

  await Promise.all(
    participantIds.map(async (participantUserId) => {
      const isRecipient = participantUserId !== senderId;
      let updateExpression =
        "SET lastMessageContent = :content, lastMessageSenderId = :senderId, lastMessageAt = :at, updatedAt = :updatedAt";
      const values: Record<string, unknown> = {
        ":content": content,
        ":senderId": senderId,
        ":at": timestamp,
        ":updatedAt": updatedAt,
      };

      if (isRecipient) {
        updateExpression +=
          ", unreadCounts.#uid = if_not_exists(unreadCounts.#uid, :zero) + :inc";
        values[":zero"] = 0;
        values[":inc"] = 1;
      }

      await ddb.send(
        new UpdateCommand({
          TableName: ENV.conversationsTable,
          Key: { conversationId, participantUserId },
          UpdateExpression: updateExpression,
          ExpressionAttributeNames: isRecipient
            ? { "#uid": participantUserId }
            : undefined,
          ExpressionAttributeValues: values,
        })
      );
    })
  );
};

export const resetUnreadCount = async (
  conversationId: string,
  participantIds: string[],
  userId: string
): Promise<void> => {
  await Promise.all(
    participantIds.map((participantUserId) =>
      ddb.send(
        new UpdateCommand({
          TableName: ENV.conversationsTable,
          Key: { conversationId, participantUserId },
          UpdateExpression: "SET unreadCounts.#uid = :zero",
          ExpressionAttributeNames: { "#uid": userId },
          ExpressionAttributeValues: { ":zero": 0 },
        })
      )
    )
  );
};
