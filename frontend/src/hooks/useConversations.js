import { useCallback, useEffect, useState } from "react";
import { graphqlClient } from "../lib/graphqlClient";

const GET_CONVERSATIONS = `
  query GetConversations {
    getConversations {
      conversationId
      lastMessageContent
      lastMessageAt
      unreadCount
      updatedAt
      participants {
        userId
        username
        displayName
        avatarColor
        isOnline
        lastSeen
      }
    }
  }
`;

const CREATE_CONVERSATION = `
  mutation CreateConversation($input: CreateConversationInput!) {
    createConversation(input: $input) {
      conversationId
      lastMessageContent
      lastMessageAt
      unreadCount
      updatedAt
      participants {
        userId
        username
        displayName
        avatarColor
        isOnline
        lastSeen
      }
    }
  }
`;

export function useConversations(currentUserId) {
  const [conversations, setConversations] = useState([]);
  const [isLoading, setIsLoading] = useState(false);

  const fetchConversations = useCallback(async () => {
    setIsLoading(true);
    try {
      const data = await graphqlClient(GET_CONVERSATIONS);
      const sorted = [...(data.getConversations ?? [])].sort(
        (a, b) => new Date(b.updatedAt) - new Date(a.updatedAt)
      );
      setConversations(sorted);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    if (currentUserId) {
      fetchConversations();
    }
  }, [currentUserId, fetchConversations]);

  const updateConversationLastMessage = useCallback((msg) => {
    setConversations((prev) => {
      const updated = prev.map((c) => {
        if (c.conversationId !== msg.conversationId) return c;
        const isIncoming = msg.senderId !== currentUserId;
        return {
          ...c,
          lastMessageContent: msg.content,
          lastMessageAt: msg.timestamp,
          updatedAt: msg.timestamp,
          unreadCount: isIncoming ? (c.unreadCount ?? 0) + 1 : c.unreadCount,
        };
      });
      return [...updated].sort(
        (a, b) => new Date(b.updatedAt) - new Date(a.updatedAt)
      );
    });
  }, [currentUserId]);

  const createConversation = useCallback(
    async (participantUserIds) => {
      const data = await graphqlClient(CREATE_CONVERSATION, {
        input: { participantUserIds },
      });
      const convo = data.createConversation;
      setConversations((prev) => {
        const exists = prev.some((c) => c.conversationId === convo.conversationId);
        if (exists) return prev;
        return [convo, ...prev];
      });
      return convo;
    },
    []
  );

  return {
    conversations,
    isLoading,
    fetchConversations,
    updateConversationLastMessage,
    createConversation,
  };
}
