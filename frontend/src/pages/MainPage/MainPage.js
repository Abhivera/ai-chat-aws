import React, { useCallback, useEffect, useMemo, useState } from "react";
import { ToastContainer, toast } from "react-toastify";
import "react-toastify/dist/ReactToastify.css";
import MessageInput from "../../components/Chat/MessageInput/MessageInput";
import MessageDisplay from "../../components/Chat/MessageDisplay/MessageDisplay";
import ChatHeader from "../../components/Chat/ChatHeader/ChatHeader";
import ConversationList from "../../components/Chat/ConversationList/ConversationList";
import ContactSearch from "../../components/Chat/ContactSearch/ContactSearch";
import Navbar from "../../components/Layout/Navbar/Navbar";
import UserProfile from "../../components/UserProfile/UserProfile";
import { useP2PSubscription } from "../../hooks/useP2PSubscription";
import { useAuthUser } from "../../hooks/useAuthUser";
import { useMessages } from "../../hooks/useMessages";
import { useConversations } from "../../hooks/useConversations";
import { usePresence } from "../../hooks/usePresence";
import { graphqlClient } from "../../lib/graphqlClient";
import styles from "./MainPage.module.css";

const MARK_AS_READ = `
  mutation MarkAsRead($conversationId: ID!, $messageId: ID!) {
    markAsRead(conversationId: $conversationId, messageId: $messageId)
  }
`;

function MainPage() {
  const { user, logout } = useAuthUser();
  const {
    conversations,
    isLoading: convosLoading,
    updateConversationLastMessage,
    createConversation,
    fetchConversations,
  } = useConversations(user?.userId);
  const [activeConvId, setActiveConvId] = useState(null);
  const [showSearch, setShowSearch] = useState(false);
  const [showProfile, setShowProfile] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [isMobile, setIsMobile] = useState(
    () => typeof window !== "undefined" && window.innerWidth <= 768
  );

  useEffect(() => {
    const onResize = () => setIsMobile(window.innerWidth <= 768);
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);

  const {
    messages,
    isLoading: messagesLoading,
    appendMessage,
    replaceMessage,
    handleIncomingMessage,
    updateMessageStatus,
  } = useMessages(activeConvId);

  const activeConversation = useMemo(
    () => conversations.find((c) => c.conversationId === activeConvId),
    [conversations, activeConvId]
  );

  const contact = useMemo(
    () =>
      activeConversation?.participants?.find((p) => p.userId !== user?.userId),
    [activeConversation, user?.userId]
  );

  const contactIds = useMemo(
    () =>
      conversations
        .flatMap((c) => c.participants?.map((p) => p.userId) ?? [])
        .filter((id) => id && id !== user?.userId),
    [conversations, user?.userId]
  );

  const { presenceMap } = usePresence(contactIds);

  const markLatestRead = useCallback(
    async (convoId, msgs) => {
      if (!user?.userId || !convoId) return;
      const lastIncoming = [...msgs]
        .reverse()
        .find((m) => m.senderId !== user.userId && m.status !== "read");
      if (!lastIncoming) return;
      try {
        await graphqlClient(MARK_AS_READ, {
          conversationId: convoId,
          messageId: lastIncoming.messageId,
        });
      } catch {
        /* non-fatal */
      }
    },
    [user?.userId]
  );

  const { isConnected } = useP2PSubscription({
    conversationId: activeConvId,
    enabled: Boolean(activeConvId),
    onNewMessage: (msg) => {
      handleIncomingMessage(msg);
      updateConversationLastMessage(msg);
      if (msg.senderId !== user?.userId && msg.conversationId === activeConvId) {
        markLatestRead(activeConvId, [msg]);
      }
    },
    onStatusUpdate: updateMessageStatus,
  });

  const handleSelectConversation = useCallback((convoId) => {
    setActiveConvId(convoId);
    if (isMobile) {
      setSidebarOpen(false);
    }
  }, [isMobile]);

  const handleNewMessage = useCallback(
    (msg) => {
      appendMessage(msg);
      updateConversationLastMessage(msg);
    },
    [appendMessage, updateConversationLastMessage]
  );

  const handleSelectUser = useCallback(
    async (contactUser) => {
      setShowSearch(false);
      try {
        const convo = await createConversation([contactUser.userId]);
        setActiveConvId(convo.conversationId);
        await fetchConversations();
      } catch (err) {
        toast.error(err.message || "Could not start chat");
      }
    },
    [createConversation, fetchConversations]
  );

  return (
    <div className={styles.app}>
      <Navbar
        displayName={user?.displayName}
        onOpenProfile={() => setShowProfile(true)}
        onSignOut={logout}
      />
      <div className={styles.layout}>
        <aside
          className={`${styles.sidebar} ${sidebarOpen ? styles.sidebarOpen : styles.sidebarClosed}`}
        >
          <div className={styles.sidebarHeader}>
            <button
              type="button"
              className={styles.newChatBtn}
              onClick={() => setShowSearch(true)}
            >
              + New Chat
            </button>
          </div>
          <ConversationList
            conversations={conversations}
            activeConvId={activeConvId}
            currentUserId={user?.userId}
            onSelect={handleSelectConversation}
            isLoading={convosLoading}
          />
          {showSearch && (
            <ContactSearch
              currentUserId={user?.userId}
              onSelectUser={handleSelectUser}
              onClose={() => setShowSearch(false)}
            />
          )}
        </aside>
        <main className={styles.chatArea}>
          {!activeConvId ? (
            <div className={styles.noChat}>
              <p>Select a conversation or start a new chat</p>
            </div>
          ) : (
            <>
              <ChatHeader
                contact={contact}
                presence={contact ? presenceMap[contact.userId] : null}
              />
              <MessageDisplay
                messages={messages}
                currentUserId={user?.userId}
                isLoading={messagesLoading}
              />
              <MessageInput
                conversationId={activeConvId}
                currentUser={user}
                isConnected={isConnected}
                onMessageSent={handleNewMessage}
                onMessageConfirmed={replaceMessage}
              />
            </>
          )}
        </main>
        {isMobile && activeConvId && (
          <button
            type="button"
            className={styles.backBtn}
            onClick={() => {
              setActiveConvId(null);
              setSidebarOpen(true);
            }}
          >
            ← Chats
          </button>
        )}
      </div>
      {showProfile && (
        <UserProfile user={user} onClose={() => setShowProfile(false)} onLogout={logout} />
      )}
      <ToastContainer position="top-right" autoClose={4000} theme="dark" />
    </div>
  );
}

export default MainPage;
