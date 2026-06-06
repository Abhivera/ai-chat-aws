import React from "react";
import moment from "moment";
import styles from "./ConversationList.module.css";

function getInitials(name) {
  return (name || "?")
    .split(" ")
    .map((p) => p[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
}

function formatRelativeTime(ts) {
  if (!ts) return "";
  const m = moment(ts);
  if (moment().diff(m, "minutes") < 1) return "just now";
  if (moment().diff(m, "hours") < 24) return m.fromNow();
  return m.format("ddd");
}

function ConversationItem({ conversation, isActive, currentUserId, onClick }) {
  const contact = conversation.participants?.find((p) => p.userId !== currentUserId);
  const displayName = contact?.displayName || "Unknown";
  const avatarColor = contact?.avatarColor || "#00BFA5";

  return (
    <button
      type="button"
      className={`${styles.item} ${isActive ? styles.itemActive : ""}`}
      onClick={() => onClick(conversation.conversationId)}
    >
      <div className={styles.avatar} style={{ background: avatarColor }}>
        {getInitials(displayName)}
      </div>
      <div className={styles.body}>
        <div className={styles.row}>
          <span className={styles.name}>{displayName}</span>
          <span className={styles.time}>
            {formatRelativeTime(conversation.lastMessageAt || conversation.updatedAt)}
          </span>
        </div>
        <div className={styles.row}>
          <span className={styles.preview}>
            {conversation.lastMessageContent || "No messages yet"}
          </span>
          {conversation.unreadCount > 0 && (
            <span className={styles.badge}>{conversation.unreadCount}</span>
          )}
        </div>
      </div>
    </button>
  );
}

export default ConversationItem;
