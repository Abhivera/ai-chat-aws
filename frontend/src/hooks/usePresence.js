import { useCallback, useEffect, useRef, useState } from "react";
import { graphqlClient } from "../lib/graphqlClient";
import {
  APPSYNC_WS_PROTOCOL,
  ON_PRESENCE_UPDATE_SUBSCRIPTION,
  buildAppSyncWebSocketUrl,
  buildSubscriptionStartMessage,
  parseAppSyncFrame,
} from "../lib/appsyncRealtime";

const UPDATE_PRESENCE = `
  mutation UpdatePresence($isOnline: Boolean!) {
    updatePresence(isOnline: $isOnline) {
      userId
      isOnline
      lastSeen
    }
  }
`;

export function usePresence(contactUserIds = []) {
  const [presenceMap, setPresenceMap] = useState({});
  const socketsRef = useRef({});

  const updateMyPresence = useCallback(async (isOnline) => {
    try {
      await graphqlClient(UPDATE_PRESENCE, { isOnline });
    } catch (err) {
      console.warn("[presence]", err);
    }
  }, []);

  useEffect(() => {
    updateMyPresence(true);
    const onUnload = () => {
      updateMyPresence(false);
    };
    window.addEventListener("beforeunload", onUnload);
    return () => {
      window.removeEventListener("beforeunload", onUnload);
      updateMyPresence(false);
    };
  }, [updateMyPresence]);

  useEffect(() => {
    const ids = contactUserIds.filter(Boolean);
    ids.forEach((userId) => {
      if (socketsRef.current[userId]) return;

      const subId = `presence-${userId}`;
      let socket;
      try {
        socket = new WebSocket(buildAppSyncWebSocketUrl(), [APPSYNC_WS_PROTOCOL]);
      } catch {
        return;
      }

      socketsRef.current[userId] = socket;

      socket.onopen = () => {
        socket.send(JSON.stringify({ type: "connection_init" }));
      };

      socket.onmessage = (event) => {
        const frame = parseAppSyncFrame(event.data);
        if (!frame) return;
        if (frame.type === "connection_ack") {
          socket.send(
            JSON.stringify(
              buildSubscriptionStartMessage(
                subId,
                ON_PRESENCE_UPDATE_SUBSCRIPTION,
                { userId }
              )
            )
          );
        }
        if (frame.type === "data" && frame.id === subId) {
          const user = frame.payload?.data?.onPresenceUpdate;
          if (user) {
            setPresenceMap((prev) => ({
              ...prev,
              [user.userId]: {
                isOnline: user.isOnline,
                lastSeen: user.lastSeen,
              },
            }));
          }
        }
      };
    });

    return () => {
      Object.values(socketsRef.current).forEach((s) => s.close());
      socketsRef.current = {};
    };
  }, [contactUserIds.join(",")]);

  return { presenceMap, updateMyPresence };
}
