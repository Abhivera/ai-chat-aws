import { useCallback, useEffect, useState } from "react";
import { graphqlClient } from "../lib/graphqlClient";

const STATUS_RANK = { sending: 0, sent: 1, delivered: 2, read: 3 };
const rank = (status) => STATUS_RANK[status] ?? 0;

const GET_MESSAGES = `
  query GetMessages($conversationId: ID!, $limit: Int, $nextToken: String) {
    getMessages(conversationId: $conversationId, limit: $limit, nextToken: $nextToken) {
      items {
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
      nextToken
    }
  }
`;

export function useMessages(conversationId) {
  const [messages, setMessages] = useState([]);
  const [nextToken, setNextToken] = useState(null);
  const [isLoading, setIsLoading] = useState(false);

  const fetchMessages = useCallback(async (cid) => {
    if (!cid) {
      setMessages([]);
      setNextToken(null);
      return;
    }
    setIsLoading(true);
    try {
      const data = await graphqlClient(GET_MESSAGES, {
        conversationId: cid,
        limit: 50,
      });
      setMessages(data.getMessages.items ?? []);
      setNextToken(data.getMessages.nextToken ?? null);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchMessages(conversationId);
  }, [conversationId, fetchMessages]);

  const appendMessage = useCallback((msg) => {
    setMessages((prev) => {
      if (prev.some((m) => m.messageId === msg.messageId)) return prev;
      return [...prev, msg];
    });
  }, []);

  const replaceMessage = useCallback((tempId, serverMsg) => {
    setMessages((prev) => {
      const without = prev.filter((m) => m.messageId !== tempId);
      if (without.some((m) => m.messageId === serverMsg.messageId)) return without;
      return [...without, serverMsg];
    });
  }, []);

  const handleIncomingMessage = useCallback((msg) => {
    setMessages((prev) => {
      const idx = prev.findIndex((m) => m.messageId === msg.messageId);
      if (idx === -1) return [...prev, msg];

      const existing = prev[idx];
      if (rank(msg.status) <= rank(existing.status)) return prev;

      const next = [...prev];
      next[idx] = {
        ...existing,
        ...msg,
        status: msg.status,
        readBy: msg.readBy ?? existing.readBy,
      };
      return next;
    });
  }, []);

  const updateMessageStatus = useCallback((update) => {
    setMessages((prev) =>
      prev.map((m) => {
        if (m.messageId !== update.messageId) return m;
        if (rank(update.status) < rank(m.status)) return m;
        return { ...m, status: update.status, readBy: update.readBy ?? m.readBy };
      })
    );
  }, []);

  const loadOlderMessages = useCallback(async () => {
    if (!conversationId || !nextToken) return;
    const data = await graphqlClient(GET_MESSAGES, {
      conversationId,
      limit: 50,
      nextToken,
    });
    const older = data.getMessages.items ?? [];
    setMessages((prev) => [...older, ...prev]);
    setNextToken(data.getMessages.nextToken ?? null);
  }, [conversationId, nextToken]);

  return {
    messages,
    isLoading,
    fetchMessages,
    appendMessage,
    replaceMessage,
    handleIncomingMessage,
    updateMessageStatus,
    loadOlderMessages,
  };
}
