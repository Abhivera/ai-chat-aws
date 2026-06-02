import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "react-toastify";
import { useTranslation } from "react-i18next";
import {
  APPSYNC_WS_PROTOCOL,
  buildAppSyncWebSocketUrl,
  buildSubscriptionStartMessage,
  parseAppSyncFrame,
} from "../lib/appsyncRealtime";

export const CONNECTION = {
  CONNECTING: "connecting",
  CONNECTED: "connected",
  DISCONNECTED: "disconnected",
  ERROR: "error",
};

const SUBSCRIPTION_ID = "instructorReplySub";
const MAX_RECONNECT_ATTEMPTS = 8;
const BASE_RECONNECT_MS = 1500;

/**
 * Maintains one AppSync GraphQL subscription over WebSocket for instructor replies.
 * See frontend/README.md for how this fits the end-to-end flow.
 */
export function useAppSyncInstructorSubscription(userId, onInstructorReply) {
  const { t } = useTranslation();
  const [connectionStatus, setConnectionStatus] = useState(CONNECTION.CONNECTING);
  const [reconnectAttempt, setReconnectAttempt] = useState(0);

  const socketRef = useRef(null);
  const subscriptionActiveRef = useRef(false);
  const reconnectTimerRef = useRef(null);
  const unmountedRef = useRef(false);
  const onReplyRef = useRef(onInstructorReply);
  const userIdRef = useRef(userId);

  onReplyRef.current = onInstructorReply;
  userIdRef.current = userId;

  const clearReconnectTimer = useCallback(() => {
    if (reconnectTimerRef.current) {
      clearTimeout(reconnectTimerRef.current);
      reconnectTimerRef.current = null;
    }
  }, []);

  const startSubscription = useCallback(() => {
    const socket = socketRef.current;
    const uid = userIdRef.current;
    if (!socket || socket.readyState !== WebSocket.OPEN || !uid || subscriptionActiveRef.current) {
      return;
    }
    subscriptionActiveRef.current = true;
    socket.send(JSON.stringify(buildSubscriptionStartMessage(SUBSCRIPTION_ID, uid)));
  }, []);

  const connect = useCallback(() => {
    clearReconnectTimer();
    subscriptionActiveRef.current = false;

    if (socketRef.current) {
      socketRef.current.close();
      socketRef.current = null;
    }

    if (!userIdRef.current) {
      return;
    }

    setConnectionStatus(CONNECTION.CONNECTING);

    const socket = new WebSocket(buildAppSyncWebSocketUrl(), [APPSYNC_WS_PROTOCOL]);
    socketRef.current = socket;

    socket.onopen = () => {
      socket.send(JSON.stringify({ type: "connection_init" }));
    };

    socket.onmessage = (event) => {
      const frame = parseAppSyncFrame(event.data);
      if (!frame) return;

      switch (frame.type) {
        case "ka":
          return;
        case "connection_ack":
          setConnectionStatus(CONNECTION.CONNECTED);
          setReconnectAttempt(0);
          startSubscription();
          return;
        case "start_ack":
          return;
        case "error":
        case "connection_error":
          console.error("[AppSync]", frame);
          setConnectionStatus(CONNECTION.ERROR);
          toast.error(t("CHAT.ERRORS.SUBSCRIPTION_FAILED"));
          return;
        case "data":
          if (frame.id !== SUBSCRIPTION_ID) return;
          {
            const reply = frame.payload?.data?.onInstructorReply;
            if (reply && reply.userId === userIdRef.current) {
              onReplyRef.current(reply);
            }
          }
          return;
        default:
          return;
      }
    };

    socket.onclose = () => {
      subscriptionActiveRef.current = false;
      if (unmountedRef.current) return;

      setConnectionStatus(CONNECTION.DISCONNECTED);

      setReconnectAttempt((attempt) => {
        const next = attempt + 1;
        if (next <= MAX_RECONNECT_ATTEMPTS) {
          const delay = Math.min(BASE_RECONNECT_MS * 2 ** (next - 1), 30000);
          reconnectTimerRef.current = setTimeout(() => {
            if (!unmountedRef.current) connect();
          }, delay);
        } else {
          setConnectionStatus(CONNECTION.ERROR);
          toast.error(t("CHAT.ERRORS.SUBSCRIPTION_FAILED"));
        }
        return next;
      });
    };

    socket.onerror = () => {
      setConnectionStatus(CONNECTION.ERROR);
    };
  }, [clearReconnectTimer, startSubscription, t]);

  const reconnect = useCallback(() => {
    setReconnectAttempt(0);
    connect();
  }, [connect]);

  useEffect(() => {
    if (!userId) return undefined;

    unmountedRef.current = false;
    connect();

    return () => {
      unmountedRef.current = true;
      clearReconnectTimer();
      subscriptionActiveRef.current = false;
      if (socketRef.current) {
        socketRef.current.close();
        socketRef.current = null;
      }
    };
  }, [userId, connect, clearReconnectTimer]);

  const isConnected = connectionStatus === CONNECTION.CONNECTED;

  return {
    connectionStatus,
    isConnected,
    reconnect,
    reconnectAttempt,
  };
}
