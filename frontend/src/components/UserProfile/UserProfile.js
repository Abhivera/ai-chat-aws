import React from "react";
import styles from "./UserProfile.module.css";

function getInitials(name) {
  return (name || "?")
    .split(" ")
    .map((p) => p[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
}

function UserProfile({ user, onClose, onLogout }) {
  if (!user) return null;

  return (
    <div className={styles.overlay} onClick={onClose} role="presentation">
      <div className={styles.modal} onClick={(e) => e.stopPropagation()}>
        <button type="button" className={styles.close} onClick={onClose}>
          ✕
        </button>
        <div
          className={styles.avatar}
          style={{ background: user.avatarColor || "#00BFA5" }}
        >
          {getInitials(user.displayName)}
        </div>
        <h2>{user.displayName}</h2>
        <p className={styles.username}>@{user.username}</p>
        <button type="button" className={styles.signOut} onClick={onLogout}>
          Sign Out
        </button>
      </div>
    </div>
  );
}

export default UserProfile;
