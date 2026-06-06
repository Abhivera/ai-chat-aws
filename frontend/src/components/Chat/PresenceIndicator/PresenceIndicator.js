import React from "react";
import moment from "moment";
import styles from "./PresenceIndicator.module.css";

function PresenceIndicator({ isOnline, lastSeen }) {
  if (isOnline) {
    return <span className={styles.online}>🟢 Online</span>;
  }

  const label = lastSeen
    ? `last seen ${moment(lastSeen).fromNow()}`
    : "offline";

  return <span className={styles.offline}>⚫ {label}</span>;
}

export default PresenceIndicator;
