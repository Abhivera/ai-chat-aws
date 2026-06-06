import type { AppSyncEvent, SendMessageInput } from "../../shared/types";
import {
  getMembership,
  resetUnreadCount,
  updateConversationOnMessage,
} from "../../shared/conversations";
import { createMessage, markMessageRead } from "../../shared/messages";
import { deliverMessage, updateMessageStatus } from "../../shared/appsync/client";
import { updateUserPresence } from "../../shared/users";
import { getResolverContext } from "../../shared/appsync/identity";
import { log } from "../../shared/logger";

export const handler = async (event: AppSyncEvent): Promise<unknown> => {
  const field = event.info.fieldName;
  const identity = getResolverContext(event);

  switch (field) {
    case "sendMessage":
      return handleSendMessage(identity, event.arguments.input as SendMessageInput);
    case "markAsRead":
      return handleMarkAsRead(
        identity.userId,
        String(event.arguments.conversationId),
        String(event.arguments.messageId)
      );
    case "updatePresence":
      return updateUserPresence(identity.userId, Boolean(event.arguments.isOnline));
    default:
      log("error", "Unknown field", { field });
      throw new Error(`Unknown field: ${field}`);
  }
};

const handleSendMessage = async (
  identity: AppSyncEvent["identity"],
  input: SendMessageInput
) => {
  const membership = await getMembership(input.conversationId, identity.userId);
  if (!membership) {
    throw new Error("Conversation not found");
  }

  const message = await createMessage(
    input.conversationId,
    identity.userId,
    identity.displayName,
    input.content.trim()
  );

  await updateConversationOnMessage(
    input.conversationId,
    membership.participantIds,
    identity.userId,
    message.content,
    message.timestamp
  );

  const delivered = { ...message, status: "delivered" as const };
  await deliverMessage(delivered);
  return message;
};

const handleMarkAsRead = async (
  userId: string,
  conversationId: string,
  messageId: string
) => {
  const membership = await getMembership(conversationId, userId);
  if (!membership) {
    throw new Error("Conversation not found");
  }

  const updated = await markMessageRead(conversationId, messageId, userId);
  if (!updated) {
    return false;
  }

  await resetUnreadCount(conversationId, membership.participantIds, userId);
  await updateMessageStatus(
    messageId,
    conversationId,
    "read",
    updated.readBy
  );
  return true;
};
