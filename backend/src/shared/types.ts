export type LogLevel = "info" | "warn" | "error";
export type Dict = Record<string, unknown>;

export interface P2PUser {
  userId: string;
  username: string;
  displayName: string;
  avatarColor?: string;
  isOnline: boolean;
  lastSeen?: string;
}

export interface P2PMessage {
  messageId: string;
  conversationId: string;
  senderId: string;
  senderName: string;
  content: string;
  type: "text";
  timestamp: string;
  status: "sent" | "delivered" | "read";
  readBy?: string[];
}

export interface P2PConversation {
  conversationId: string;
  participants: P2PUser[];
  lastMessageContent?: string;
  lastMessageAt?: string;
  unreadCount: number;
  updatedAt: string;
}

export interface SendMessageInput {
  conversationId: string;
  content: string;
}

export interface CreateConversationInput {
  participantUserIds: string[];
}

export interface LambdaResolverContext {
  userId: string;
  username: string;
  displayName: string;
}

export interface AppSyncEvent {
  info: { fieldName: string };
  arguments: Record<string, unknown>;
  identity: LambdaResolverContext;
}

export interface AuthRegisterBody {
  username: string;
  displayName: string;
  password: string;
}

export interface AuthLoginBody {
  username: string;
  password: string;
}
