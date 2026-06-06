import { GetCommand, PutCommand, QueryCommand, ScanCommand, UpdateCommand } from "@aws-sdk/lib-dynamodb";
import { ddb } from "./aws/clients";
import { ENV } from "./env";
import type { P2PUser } from "./types";

const AVATAR_COLORS = [
  "#00BFA5",
  "#00897B",
  "#26A69A",
  "#5C6BC0",
  "#7E57C2",
  "#EF5350",
  "#FF7043",
  "#FFA726",
];

export const randomAvatarColor = (): string =>
  AVATAR_COLORS[Math.floor(Math.random() * AVATAR_COLORS.length)];

export const toPublicUser = (item: Record<string, unknown>): P2PUser => ({
  userId: item.userId as string,
  username: item.username as string,
  displayName: item.displayName as string,
  avatarColor: item.avatarColor as string | undefined,
  isOnline: Boolean(item.isOnline),
  lastSeen: item.lastSeen as string | undefined,
});

export const getUserById = async (userId: string): Promise<P2PUser | null> => {
  const result = await ddb.send(
    new GetCommand({
      TableName: ENV.usersTable,
      Key: { userId },
    })
  );
  return result.Item ? toPublicUser(result.Item) : null;
};

export const getUserByUsername = async (
  username: string
): Promise<Record<string, unknown> | null> => {
  const result = await ddb.send(
    new QueryCommand({
      TableName: ENV.usersTable,
      IndexName: "ByUsername",
      KeyConditionExpression: "username = :username",
      ExpressionAttributeValues: { ":username": username.toLowerCase() },
      Limit: 1,
    })
  );
  return result.Items?.[0] ?? null;
};

export const searchUsersByPrefix = async (
  query: string,
  excludeUserId: string
): Promise<P2PUser[]> => {
  const normalized = query.trim().toLowerCase();
  if (!normalized) return [];

  const result = await ddb.send(
    new ScanCommand({
      TableName: ENV.usersTable,
      FilterExpression:
        "begins_with(username, :q) AND userId <> :exclude",
      ExpressionAttributeValues: {
        ":q": normalized,
        ":exclude": excludeUserId,
      },
      Limit: 25,
    })
  );

  return (result.Items ?? []).map(toPublicUser);
};

export const createUser = async (item: Record<string, unknown>): Promise<void> => {
  await ddb.send(
    new PutCommand({
      TableName: ENV.usersTable,
      Item: item,
      ConditionExpression: "attribute_not_exists(userId)",
    })
  );
};

export const updateUserPresence = async (
  userId: string,
  isOnline: boolean
): Promise<P2PUser> => {
  const lastSeen = new Date().toISOString();
  const result = await ddb.send(
    new UpdateCommand({
      TableName: ENV.usersTable,
      Key: { userId },
      UpdateExpression: "SET isOnline = :isOnline, lastSeen = :lastSeen",
      ExpressionAttributeValues: {
        ":isOnline": isOnline,
        ":lastSeen": lastSeen,
      },
      ReturnValues: "ALL_NEW",
    })
  );
  return toPublicUser(result.Attributes ?? {});
};
