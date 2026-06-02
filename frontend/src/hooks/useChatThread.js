import { useCallback, useState } from "react";

const threadStorageKey = (userId) => `instructorThread_${userId}`;

const loadThread = (userId) => {
  try {
    const raw = localStorage.getItem(threadStorageKey(userId));
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
};

export function useChatThread(userId) {
  const [messages, setMessages] = useState([]);

  const hydrateFromStorage = useCallback((uid) => {
    setMessages(loadThread(uid));
  }, []);

  const persistThread = useCallback(
    (thread) => {
      if (userId) {
        localStorage.setItem(threadStorageKey(userId), JSON.stringify(thread));
      }
    },
    [userId]
  );

  const appendMessage = useCallback(
    (turn) => {
      setMessages((prev) => {
        const next = [...prev, turn];
        persistThread(next);
        return next;
      });
    },
    [persistThread]
  );

  const appendAssistantReply = useCallback(
    (assistantTurn) => {
      setMessages((prev) => {
        if (prev.some((m) => m.messageId === assistantTurn.messageId)) {
          return prev;
        }
        const next = [...prev, assistantTurn];
        persistThread(next);
        return next;
      });
    },
    [persistThread]
  );

  const clearThread = useCallback(() => {
    setMessages([]);
    if (userId) {
      localStorage.removeItem(threadStorageKey(userId));
    }
  }, [userId]);

  return {
    messages,
    hydrateFromStorage,
    appendMessage,
    appendAssistantReply,
    clearThread,
  };
}
