import React, { useCallback, useEffect, useRef, useState } from "react";
import { ToastContainer, toast } from "react-toastify";
import { useTranslation } from "react-i18next";
import "react-toastify/dist/ReactToastify.css";
import MessageInput from "../../components/Chat/MessageInput/MessageInput";
import MessageDisplay from "../../components/Chat/MessageDisplay/MessageDisplay";
import ChatHeader from "../../components/Chat/ChatHeader/ChatHeader";
import SessionPanel from "../../components/Chat/SessionPanel/SessionPanel";
import Navbar from "../../components/Layout/Navbar/Navbar";
import { useAppSyncInstructorSubscription } from "../../hooks/useAppSyncInstructorSubscription";
import { useChatIdentity } from "../../hooks/useChatIdentity";
import { useChatThread } from "../../hooks/useChatThread";
import styles from "./MainPage.module.css";

function MainPage() {
  const { t } = useTranslation();
  const { userId, userName, updateUserName } = useChatIdentity();
  const {
    messages,
    hydrateFromStorage,
    appendMessage,
    appendAssistantReply,
    clearThread,
  } = useChatThread(userId);
  const [isAwaitingReply, setIsAwaitingReply] = useState(false);
  const pendingMessageIdsRef = useRef(new Set());

  const handleInstructorReply = useCallback(
    (reply) => {
      const userMessageFromReply = reply?.request?.userMessage ?? reply?.userMessage ?? "";
      const assistantMessageFromReply =
        reply?.response?.assistantMessage ?? reply?.assistantMessage ?? "";
      const timestampFromReply = reply?.response?.generatedAt ?? reply?.timestamp;

      if (
        userMessageFromReply &&
        !messages.some((m) => m.messageId === reply.messageId && m.role === "user")
      ) {
        appendMessage({
          messageId: reply.messageId,
          role: "user",
          content: userMessageFromReply,
          userName: reply?.request?.userName || userName || "You",
          timestamp: timestampFromReply || new Date().toISOString(),
        });
      }

      const assistantTurn = {
        messageId: `${reply.messageId}-assistant`,
        role: "assistant",
        content: assistantMessageFromReply,
        timestamp: timestampFromReply || new Date().toISOString(),
        modelId: reply.modelId,
      };

      setIsAwaitingReply(false);
      pendingMessageIdsRef.current.delete(reply.messageId);
      if (assistantTurn.content.trim().length > 0) {
        appendAssistantReply(assistantTurn);
      }
    },
    [appendAssistantReply, appendMessage, messages, userName]
  );

  const { connectionStatus, isConnected, reconnect, reconnectAttempt } =
    useAppSyncInstructorSubscription(userId, handleInstructorReply);

  useEffect(() => {
    if (userId) {
      hydrateFromStorage(userId);
    }
  }, [userId, hydrateFromStorage]);

  const handleMessageSent = useCallback(
    (userTurn) => {
      pendingMessageIdsRef.current.add(userTurn.messageId);
      appendMessage(userTurn);
    },
    [appendMessage]
  );

  const handleClearHistory = useCallback(() => {
    if (window.confirm(t("CHAT.SESSION.CLEAR_CONFIRM"))) {
      clearThread();
      pendingMessageIdsRef.current.clear();
      setIsAwaitingReply(false);
      toast.info(t("CHAT.SESSION.CLEARED"));
    }
  }, [clearThread, t]);

  return (
    <div className={styles.app}>
      <Navbar />
      <div className={styles.contentWrapper}>
        <section className={styles.chatWrapper}>
          <ChatHeader
            connectionStatus={connectionStatus}
            onReconnect={reconnect}
            reconnectAttempt={reconnectAttempt}
          />
          <SessionPanel
            userName={userName}
            onUserNameChange={updateUserName}
            onClearHistory={handleClearHistory}
          />
          <MessageDisplay
            messages={messages}
            isConnected={isConnected}
            isAwaitingReply={isAwaitingReply}
          />
          <MessageInput
            userId={userId}
            userName={userName}
            isConnected={isConnected}
            messages={messages}
            onMessageSent={handleMessageSent}
            onAwaitingReply={setIsAwaitingReply}
          />
        </section>
      </div>
      <ToastContainer
        position="top-right"
        autoClose={5000}
        hideProgressBar={false}
        newestOnTop={false}
        closeOnClick
        rtl={false}
        pauseOnFocusLoss
        draggable
        pauseOnHover
      />
    </div>
  );
}

export default MainPage;
