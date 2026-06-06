import { PutCommand, QueryCommand, UpdateCommand } from "@aws-sdk/lib-dynamodb";
import { randomUUID } from "crypto";
import { ddb } from "./aws/clients";
import { ENV } from "./env";
import type { P2PMessage } from "./types";

export const buildSortKey = (timestamp: string, messageId: string): string =>
  `${timestamp}#${messageId}`;

export const toMessage = (item: Record<string, unknown>): P2PMessage => ({
  messageId: item.messageId as string,
  conversationId: item.conversationId as string,
  senderId: item.senderId as string,
  senderName: item.senderName as string,
  content: item.content as string,
  type: "text",
  timestamp: item.timestamp as string,
  status: item.status as P2PMessage["status"],
  readBy: item.readBy as string[] | undefined,
});

export const createMessage = async (
  conversationId: string,
  senderId: string,
  senderName: string,
  content: string
): Promise<P2PMessage> => {
  const messageId = randomUUID();
  const timestamp = new Date().toISOString();
  const sortKey = buildSortKey(timestamp, messageId);

  const message: P2PMessage = {
    messageId,
    conversationId,
    senderId,
    senderName,
    content,
    type: "text",
    timestamp,
    status: "sent",
    readBy: [senderId],
  };

  await ddb.send(
    new PutCommand({
      TableName: ENV.messagesTable,
      Item: {
        sortKey,
        ...message,
      },
    })
  );

  return message;
};

export const queryMessages = async (
  conversationId: string,
  limit = 50,
  nextToken?: string
): Promise<{ items: P2PMessage[]; nextToken?: string }> => {
  const result = await ddb.send(
    new QueryCommand({
      TableName: ENV.messagesTable,
      KeyConditionExpression: "conversationId = :cid",
      ExpressionAttributeValues: { ":cid": conversationId },
      ScanIndexForward: false,
      Limit: limit,
      ExclusiveStartKey: nextToken
        ? JSON.parse(Buffer.from(nextToken, "base64").toString("utf8"))
        : undefined,
    })
  );

  const items = (result.Items ?? []).map(toMessage).reverse();
  const encodedNext = result.LastEvaluatedKey
    ? Buffer.from(JSON.stringify(result.LastEvaluatedKey)).toString("base64")
    : undefined;

  return { items, nextToken: encodedNext };
};

export const markMessageRead = async (
  conversationId: string,
  messageId: string,
  readerId: string
): Promise<P2PMessage | null> => {
  const queryResult = await ddb.send(
    new QueryCommand({
      TableName: ENV.messagesTable,
      KeyConditionExpression: "conversationId = :cid",
      FilterExpression: "messageId = :mid",
      ExpressionAttributeValues: {
        ":cid": conversationId,
        ":mid": messageId,
      },
      Limit: 1,
    })
  );

  const item = queryResult.Items?.[0];
  if (!item) return null;

  const readBy = Array.from(
    new Set([...((item.readBy as string[]) ?? []), readerId])
  );

  const updated = await ddb.send(
    new UpdateCommand({
      TableName: ENV.messagesTable,
      Key: {
        conversationId: item.conversationId,
        sortKey: item.sortKey,
      },
      UpdateExpression: "SET #status = :status, readBy = :readBy",
      ExpressionAttributeNames: { "#status": "status" },
      ExpressionAttributeValues: {
        ":status": "read",
        ":readBy": readBy,
      },
      ReturnValues: "ALL_NEW",
    })
  );

  return updated.Attributes ? toMessage(updated.Attributes) : null;
};
