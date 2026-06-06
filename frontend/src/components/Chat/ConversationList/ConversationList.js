import React from "react";
import ConversationItem from "./ConversationItem";
import styles from "./ConversationList.module.css";

function ConversationList({
  conversations,
  activeConvId,
  currentUserId,
  onSelect,
  isLoading,
}) {
  if (isLoading) {
    return <div className={styles.empty}>Loading conversations…</div>;
  }

  if (!conversations.length) {
    return (
      <p className={styles.empty}>
        No conversations yet — search for a user to start chatting
      </p>
    );
  }

  return (
    <div className={styles.list}>
      {conversations.map((c) => (
        <ConversationItem
          key={c.conversationId}
          conversation={c}
          isActive={c.conversationId === activeConvId}
          currentUserId={currentUserId}
          onClick={onSelect}
        />
      ))}
    </div>
  );
}

export default ConversationList;
