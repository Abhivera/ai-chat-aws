import React from "react";
import styles from "./Navbar.module.css";

function Navbar({ displayName, onOpenProfile, onSignOut }) {
  return (
    <nav className={styles.nav}>
      <span className={styles.brand}>💬 P2P Chat</span>
      <div className={styles.actions}>
        <button type="button" className={styles.profileBtn} onClick={onOpenProfile}>
          👤 {displayName}
        </button>
        <button type="button" className={styles.signOut} onClick={onSignOut}>
          Sign Out
        </button>
      </div>
    </nav>
  );
}

export default Navbar;
