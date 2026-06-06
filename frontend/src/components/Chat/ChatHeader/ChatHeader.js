import React from "react";
import PresenceIndicator from "../PresenceIndicator/PresenceIndicator";
import styles from "./ChatHeader.module.css";

function getInitials(name) {
  return (name || "?")
    .split(" ")
    .map((p) => p[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
}

function ChatHeader({ contact, presence }) {
  if (!contact) {
    return (
      <header className={styles.header}>
        <span className={styles.placeholder}>Select a conversation</span>
      </header>
    );
  }

  const isOnline = presence?.isOnline ?? contact.isOnline;
  const lastSeen = presence?.lastSeen ?? contact.lastSeen;

  return (
    <header className={styles.header}>
      <div
        className={styles.avatar}
        style={{ background: contact.avatarColor || "#00BFA5" }}
      >
        {getInitials(contact.displayName)}
      </div>
      <div>
        <h2 className={styles.name}>{contact.displayName}</h2>
        <PresenceIndicator isOnline={isOnline} lastSeen={lastSeen} />
      </div>
    </header>
  );
}

export default ChatHeader;
