import React, { useEffect, useState } from "react";
import { graphqlClient } from "../../../lib/graphqlClient";
import styles from "./ContactSearch.module.css";

const SEARCH_USERS = `
  query SearchUsers($query: String!) {
    searchUsers(query: $query) {
      userId
      username
      displayName
      avatarColor
      isOnline
    }
  }
`;

function getInitials(name) {
  return (name || "?")
    .split(" ")
    .map((p) => p[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
}

function ContactSearch({ currentUserId, onSelectUser, onClose }) {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!query.trim()) {
      setResults([]);
      return undefined;
    }

    const timer = setTimeout(async () => {
      setLoading(true);
      try {
        const data = await graphqlClient(SEARCH_USERS, { query: query.trim() });
        setResults(
          (data.searchUsers ?? []).filter((u) => u.userId !== currentUserId)
        );
      } catch {
        setResults([]);
      } finally {
        setLoading(false);
      }
    }, 300);

    return () => clearTimeout(timer);
  }, [query, currentUserId]);

  return (
    <div className={styles.overlay}>
      <div className={styles.panel}>
        <div className={styles.header}>
          <input
            className={styles.input}
            placeholder="Search users…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            autoFocus
          />
          <button type="button" className={styles.close} onClick={onClose}>
            ✕
          </button>
        </div>
        <div className={styles.results}>
          {loading && <p className={styles.hint}>Searching…</p>}
          {!loading && query && results.length === 0 && (
            <p className={styles.hint}>No users found</p>
          )}
          {results.map((user) => (
            <button
              key={user.userId}
              type="button"
              className={styles.resultItem}
              onClick={() => onSelectUser(user)}
            >
              <span
                className={styles.avatar}
                style={{ background: user.avatarColor || "#00BFA5" }}
              >
                {getInitials(user.displayName)}
              </span>
              <span>
                <strong>{user.displayName}</strong>
                <small>@{user.username}</small>
              </span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

export default ContactSearch;
