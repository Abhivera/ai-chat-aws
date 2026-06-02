import React from "react";
import { useTranslation } from "react-i18next";
import { CONNECTION } from "../../../hooks/useAppSyncInstructorSubscription";
import styles from "./ChatHeader.module.css";

function ChatHeader({ connectionStatus, onReconnect, reconnectAttempt }) {
  const { t } = useTranslation();

  const connectionLabel = {
    [CONNECTION.CONNECTING]: t("CHAT.STATUS.CONNECTING"),
    [CONNECTION.CONNECTED]: t("CHAT.STATUS.CONNECTED"),
    [CONNECTION.DISCONNECTED]: t("CHAT.STATUS.DISCONNECTED"),
    [CONNECTION.ERROR]: t("CHAT.STATUS.ERROR"),
  }[connectionStatus];

  const showReconnect =
    connectionStatus === CONNECTION.ERROR ||
    connectionStatus === CONNECTION.DISCONNECTED;

  return (
    <header className={styles.chatHeader}>
      <div className={styles.titleBlock}>
        <h2 className={styles.chatTitle}>{t("CHAT.TITLE")}</h2>
        <p className={styles.chatSubtitle}>{t("CHAT.SUBTITLE")}</p>
      </div>
      <div className={styles.statusActions}>
        <span
          className={`${styles.connectionBadge} ${styles[connectionStatus]}`}
          title={connectionLabel}
        >
          <span className={styles.connectionDot} aria-hidden />
          {connectionLabel}
        </span>
        {showReconnect && (
          <button
            type="button"
            className={styles.reconnectButton}
            onClick={onReconnect}
          >
            {reconnectAttempt > 0
              ? t("CHAT.ACTIONS.RECONNECTING", { attempt: reconnectAttempt })
              : t("CHAT.ACTIONS.RECONNECT")}
          </button>
        )}
      </div>
    </header>
  );
}

export default ChatHeader;
