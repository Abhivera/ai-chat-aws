/// <reference types="node" />

/**
 * Seed DynamoDB users (and optionally a demo conversation) for local / dev testing.
 *
 * Usage:
 *   npx ts-node --project tsconfig.scripts.json scripts/seed-users.ts
 *   npx ts-node --project tsconfig.scripts.json scripts/seed-users.ts --with-chat
 *   npx ts-node --project tsconfig.scripts.json scripts/seed-users.ts --force
 *
 * Table names: USERS_TABLE / CONVERSATIONS_TABLE / MESSAGES_TABLE env vars,
 * or keys from infrastructure/cdk-outputs.json after deploy.
 */

import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import {
  DynamoDBDocument,
  GetCommand,
  PutCommand,
  QueryCommand,
} from "@aws-sdk/lib-dynamodb";
import * as bcrypt from "bcryptjs";
import { randomUUID } from "crypto";
import * as fs from "fs";
import * as path from "path";

const ddb = DynamoDBDocument.from(new DynamoDBClient({}));

const DEFAULT_PASSWORD = "pass123";

/** Stable IDs so re-seed with --force is predictable in docs and tests */
const SEED_USERS = [
  {
    userId: "a1000000-0000-4000-8000-000000000001",
    username: "alice",
    displayName: "Alice",
    avatarColor: "#00BFA5",
  },
  {
    userId: "a1000000-0000-4000-8000-000000000002",
    username: "bob",
    displayName: "Bob",
    avatarColor: "#5C6BC0",
  },
  {
    userId: "a1000000-0000-4000-8000-000000000003",
    username: "carol",
    displayName: "Carol",
    avatarColor: "#FF7043",
  },
] as const;

const DEMO_CONVERSATION_ID = "c2000000-0000-4000-8000-000000000001";

interface TableNames {
  users: string;
  conversations: string;
  messages: string;
}

const loadTableNames = (): TableNames => {
  const fromEnv: TableNames = {
    users: process.env.USERS_TABLE ?? "",
    conversations: process.env.CONVERSATIONS_TABLE ?? "",
    messages: process.env.MESSAGES_TABLE ?? "",
  };
  if (fromEnv.users && fromEnv.conversations && fromEnv.messages) {
    return fromEnv;
  }

  const outputsPath = path.join(
    __dirname,
    "..",
    "infrastructure",
    "cdk-outputs.json"
  );
  if (!fs.existsSync(outputsPath)) {
    return {
      users: fromEnv.users || "P2PChat-UsersTable",
      conversations: fromEnv.conversations || "P2PChat-ConversationsTable",
      messages: fromEnv.messages || "P2PChat-MessagesTable",
    };
  }

  const raw = JSON.parse(fs.readFileSync(outputsPath, "utf8")) as Record<
    string,
    Record<string, string>
  >;
  const stack = raw[Object.keys(raw)[0]] ?? {};

  const p2pDeployed = Boolean(stack.UsersTableName?.startsWith("P2PChat"));

  if (!p2pDeployed) {
    console.warn(
      "[seed] cdk-outputs.json has no P2PChat tables — using default names. Run CDK deploy or set USERS_TABLE env vars."
    );
    return {
      users: fromEnv.users || "P2PChat-UsersTable",
      conversations: fromEnv.conversations || "P2PChat-ConversationsTable",
      messages: fromEnv.messages || "P2PChat-MessagesTable",
    };
  }

  return {
    users: fromEnv.users || stack.UsersTableName,
    conversations: fromEnv.conversations || stack.ConversationsTableName,
    messages: fromEnv.messages || stack.MessagesTableName,
  };
};

const usernameExists = async (
  tableName: string,
  username: string
): Promise<boolean> => {
  const result = await ddb.send(
    new QueryCommand({
      TableName: tableName,
      IndexName: "ByUsername",
      KeyConditionExpression: "username = :u",
      ExpressionAttributeValues: { ":u": username },
      Limit: 1,
    })
  );
  return (result.Items?.length ?? 0) > 0;
};

const putUser = async (
  tableName: string,
  user: (typeof SEED_USERS)[number],
  passwordHash: string,
  force: boolean
): Promise<"created" | "skipped" | "updated"> => {
  const exists = await usernameExists(tableName, user.username);
  if (exists && !force) {
    return "skipped";
  }

  const now = new Date().toISOString();
  await ddb.send(
    new PutCommand({
      TableName: tableName,
      Item: {
        userId: user.userId,
        username: user.username,
        displayName: user.displayName,
        passwordHash,
        avatarColor: user.avatarColor,
        isOnline: false,
        lastSeen: now,
        createdAt: now,
      },
    })
  );
  return exists && force ? "updated" : "created";
};

const sortIds = (ids: string[]): string[] => [...ids].sort();

const seedConversation = async (
  tables: TableNames,
  aliceId: string,
  bobId: string
): Promise<void> => {
  const participantIds = sortIds([aliceId, bobId]);
  const now = new Date().toISOString();

  for (const participantUserId of participantIds) {
    await ddb.send(
      new PutCommand({
        TableName: tables.conversations,
        Item: {
          conversationId: DEMO_CONVERSATION_ID,
          participantUserId,
          participantIds,
          unreadCounts: { [aliceId]: 0, [bobId]: 1 },
          lastMessageContent: "Hey Bob, welcome to P2P Chat!",
          lastMessageSenderId: aliceId,
          lastMessageAt: now,
          createdAt: now,
          updatedAt: now,
        },
      })
    );
  }

  const messageId = randomUUID();
  const timestamp = now;
  const sortKey = `${timestamp}#${messageId}`;

  await ddb.send(
    new PutCommand({
      TableName: tables.messages,
      Item: {
        conversationId: DEMO_CONVERSATION_ID,
        sortKey,
        messageId,
        senderId: aliceId,
        senderName: "Alice",
        content: "Hey Bob, welcome to P2P Chat!",
        type: "text",
        timestamp,
        status: "delivered",
        readBy: [aliceId],
      },
    })
  );

  const replyId = randomUUID();
  const replyTs = new Date(Date.now() + 1000).toISOString();
  await ddb.send(
    new PutCommand({
      TableName: tables.messages,
      Item: {
        conversationId: DEMO_CONVERSATION_ID,
        sortKey: `${replyTs}#${replyId}`,
        messageId: replyId,
        senderId: bobId,
        senderName: "Bob",
        content: "Thanks Alice! Looks good.",
        type: "text",
        timestamp: replyTs,
        status: "sent",
        readBy: [bobId],
      },
    })
  );

  console.log(`  conversation ${DEMO_CONVERSATION_ID} (alice ↔ bob) + 2 messages`);
};

const verifyTable = async (tableName: string): Promise<void> => {
  try {
    await ddb.send(
      new GetCommand({
        TableName: tableName,
        Key: { userId: "__seed_probe__" },
      })
    );
  } catch (err) {
    const msg = (err as Error).message ?? "";
    if (msg.includes("ResourceNotFoundException")) {
      throw new Error(
        `Table not found: ${tableName}. Deploy CDK first or set USERS_TABLE.`
      );
    }
    if (!msg.includes("ValidationException")) {
      throw err;
    }
  }
};

const main = async (): Promise<void> => {
  const args = process.argv.slice(2);
  const withChat = args.includes("--with-chat");
  const force = args.includes("--force");

  const tables = loadTableNames();
  console.log("[seed] Tables:", tables);

  await verifyTable(tables.users);

  const passwordHash = await bcrypt.hash(DEFAULT_PASSWORD, 10);
  console.log(`[seed] Password for all users: ${DEFAULT_PASSWORD}\n`);

  for (const user of SEED_USERS) {
    const status = await putUser(tables.users, user, passwordHash, force);
    console.log(
      `  ${status.padEnd(7)} @${user.username} (${user.displayName}) userId=${user.userId}`
    );
  }

  if (withChat) {
    await seedConversation(
      tables,
      SEED_USERS[0].userId,
      SEED_USERS[1].userId
    );
  }

  console.log("\n[seed] Login via POST /auth/login:");
  console.log('  { "username": "alice", "password": "pass123" }');
};

main().catch((err) => {
  console.error("[seed] Failed:", (err as Error).message);
  process.exit(1);
});
