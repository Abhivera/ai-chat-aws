import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "react-toastify";
import {
  APPSYNC_WS_PROTOCOL,
  ON_MESSAGE_STATUS_SUBSCRIPTION,
  ON_NEW_MESSAGE_SUBSCRIPTION,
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

const MESSAGE_SUB_ID = "onNewMessageSub";
const STATUS_SUB_ID = "onMessageStatusSub";
const MAX_RECONNECT_ATTEMPTS = 8;
const BASE_RECONNECT_MS = 1500;

export function useP2PSubscription({
  conversationId,
  onNewMessage,
  onStatusUpdate,
  enabled = true,
}) {
  const [connectionStatus, setConnectionStatus] = useState(CONNECTION.DISCONNECTED);
  const [reconnectAttempt, setReconnectAttempt] = useState(0);

  const socketRef = useRef(null);
  const activeSubsRef = useRef(new Set());
  const reconnectTimerRef = useRef(null);
  const unmountedRef = useRef(false);
  const conversationIdRef = useRef(conversationId);
  const onNewMessageRef = useRef(onNewMessage);
  const onStatusUpdateRef = useRef(onStatusUpdate);

  conversationIdRef.current = conversationId;
  onNewMessageRef.current = onNewMessage;
  onStatusUpdateRef.current = onStatusUpdate;

  const clearReconnectTimer = useCallback(() => {
    if (reconnectTimerRef.current) {
      clearTimeout(reconnectTimerRef.current);
      reconnectTimerRef.current = null;
    }
  }, []);

  const startSubscriptions = useCallback(() => {
    const socket = socketRef.current;
    const cid = conversationIdRef.current;
    if (!socket || socket.readyState !== WebSocket.OPEN || !cid) return;

    if (!activeSubsRef.current.has(MESSAGE_SUB_ID)) {
      activeSubsRef.current.add(MESSAGE_SUB_ID);
      socket.send(
        JSON.stringify(
          buildSubscriptionStartMessage(
            MESSAGE_SUB_ID,
            ON_NEW_MESSAGE_SUBSCRIPTION,
            { conversationId: cid }
          )
        )
      );
    }

    if (!activeSubsRef.current.has(STATUS_SUB_ID)) {
      activeSubsRef.current.add(STATUS_SUB_ID);
      socket.send(
        JSON.stringify(
          buildSubscriptionStartMessage(
            STATUS_SUB_ID,
            ON_MESSAGE_STATUS_SUBSCRIPTION,
            { conversationId: cid }
          )
        )
      );
    }
  }, []);

  const connect = useCallback(() => {
    clearReconnectTimer();
    activeSubsRef.current.clear();

    if (socketRef.current) {
      socketRef.current.close();
      socketRef.current = null;
    }

    if (!enabled || !conversationIdRef.current) {
      setConnectionStatus(CONNECTION.DISCONNECTED);
      return;
    }

    setConnectionStatus(CONNECTION.CONNECTING);

    let socket;
    try {
      socket = new WebSocket(buildAppSyncWebSocketUrl(), [APPSYNC_WS_PROTOCOL]);
    } catch {
      setConnectionStatus(CONNECTION.ERROR);
      return;
    }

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
          startSubscriptions();
          return;
        case "start_ack":
          return;
        case "error":
        case "connection_error":
          console.error("[AppSync]", frame);
          setConnectionStatus(CONNECTION.ERROR);
          toast.error("Realtime connection failed");
          return;
        case "data": {
          if (frame.id === MESSAGE_SUB_ID) {
            const msg = frame.payload?.data?.onNewMessage;
            if (msg) onNewMessageRef.current?.(msg);
          }
          if (frame.id === STATUS_SUB_ID) {
            const update = frame.payload?.data?.onMessageStatusUpdate;
            if (update) onStatusUpdateRef.current?.(update);
          }
          return;
        }
        default:
          return;
      }
    };

    socket.onclose = () => {
      activeSubsRef.current.clear();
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
        }
        return next;
      });
    };

    socket.onerror = () => {
      setConnectionStatus(CONNECTION.ERROR);
    };
  }, [clearReconnectTimer, enabled, startSubscriptions]);

  const reconnect = useCallback(() => {
    setReconnectAttempt(0);
    connect();
  }, [connect]);

  useEffect(() => {
    if (!enabled) return undefined;

    unmountedRef.current = false;
    connect();

    return () => {
      unmountedRef.current = true;
      clearReconnectTimer();
      activeSubsRef.current.clear();
      if (socketRef.current) {
        socketRef.current.close();
        socketRef.current = null;
      }
    };
  }, [conversationId, enabled, connect, clearReconnectTimer]);

  const isConnected = connectionStatus === CONNECTION.CONNECTED;

  return { connectionStatus, isConnected, reconnect, reconnectAttempt };
}
