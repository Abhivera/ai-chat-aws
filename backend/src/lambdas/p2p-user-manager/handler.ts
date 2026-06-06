import { randomUUID } from "crypto";
import type { AppSyncEvent, CreateConversationInput } from "../../shared/types";
import {
  createConversationRecords,
  enrichConversation,
  findExistingConversation,
  getMembership,
  queryConversationsForUser,
} from "../../shared/conversations";
import { queryMessages } from "../../shared/messages";
import { getUserById, searchUsersByPrefix } from "../../shared/users";
import { getResolverContext } from "../../shared/appsync/identity";
import { log } from "../../shared/logger";

export const handler = async (event: AppSyncEvent): Promise<unknown> => {
  const field = event.info.fieldName;
  const userId = getResolverContext(event).userId;

  switch (field) {
    case "getMe":
      return getUserById(userId);
    case "searchUsers": {
      const query = String(event.arguments.query ?? "");
      return searchUsersByPrefix(query, userId);
    }
    case "getConversations": {
      const rows = await queryConversationsForUser(userId);
      return Promise.all(rows.map((r) => enrichConversation(r, userId)));
    }
    case "getMessages": {
      const conversationId = String(event.arguments.conversationId);
      const limit = (event.arguments.limit as number) ?? 50;
      const nextToken = event.arguments.nextToken as string | undefined;
      const membership = await getMembership(conversationId, userId);
      if (!membership) {
        throw new Error("Conversation not found");
      }
      return queryMessages(conversationId, limit, nextToken);
    }
    case "createConversation": {
      const input = event.arguments.input as CreateConversationInput;
      const others = (input?.participantUserIds ?? []).filter((id) => id !== userId);
      if (others.length === 0) {
        throw new Error("At least one other participant is required");
      }

      const existingId = await findExistingConversation(userId, others);
      if (existingId) {
        const row = await getMembership(existingId, userId);
        if (row) return enrichConversation(row, userId);
      }

      const conversationId = randomUUID();
      const participantIds = [userId, ...others];
      await createConversationRecords(conversationId, participantIds);
      const row = await getMembership(conversationId, userId);
      if (!row) throw new Error("Failed to create conversation");
      return enrichConversation(row, userId);
    }
    default:
      log("error", "Unknown field", { field });
      throw new Error(`Unknown field: ${field}`);
  }
};
