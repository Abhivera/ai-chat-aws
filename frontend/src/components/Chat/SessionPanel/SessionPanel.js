import React, { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import styles from "./SessionPanel.module.css";

function SessionPanel({ userName, onUserNameChange, onClearHistory }) {
  const { t } = useTranslation();
  const [disclaimerOpen, setDisclaimerOpen] = useState(false);
  const [editingName, setEditingName] = useState(false);
  const [nameDraft, setNameDraft] = useState(userName);

  useEffect(() => {
    if (!editingName) {
      setNameDraft(userName);
    }
  }, [userName, editingName]);

  const saveName = () => {
    onUserNameChange(nameDraft);
    setEditingName(false);
  };

  return (
    <div className={styles.panel}>
      <div className={styles.sessionRow}>
        <label className={styles.nameLabel} htmlFor="displayName">
          {t("CHAT.SESSION.DISPLAY_NAME")}
        </label>
        {editingName ? (
          <div className={styles.nameEdit}>
            <input
              id="displayName"
              className={styles.nameInput}
              value={nameDraft}
              onChange={(e) => setNameDraft(e.target.value)}
              maxLength={32}
              onKeyDown={(e) => {
                if (e.key === "Enter") saveName();
                if (e.key === "Escape") {
                  setNameDraft(userName);
                  setEditingName(false);
                }
              }}
            />
            <button type="button" className={styles.smallButton} onClick={saveName}>
              {t("CHAT.SESSION.SAVE")}
            </button>
          </div>
        ) : (
          <div className={styles.nameDisplay}>
            <span>{userName}</span>
            <button
              type="button"
              className={styles.linkButton}
              onClick={() => {
                setNameDraft(userName);
                setEditingName(true);
              }}
            >
              {t("CHAT.SESSION.EDIT")}
            </button>
            <button type="button" className={styles.linkButton} onClick={onClearHistory}>
              {t("CHAT.SESSION.CLEAR")}
            </button>
          </div>
        )}
      </div>

      <button
        type="button"
        className={styles.guidelinesToggle}
        onClick={() => setDisclaimerOpen((open) => !open)}
        aria-expanded={disclaimerOpen}
      >
        {t("CHAT.DISCLAIMER.TITLE")}
        <span className={styles.guidelinesChevron}>{disclaimerOpen ? "−" : "+"}</span>
      </button>
      {disclaimerOpen && (
        <ul className={styles.guidelinesList}>
          {t("CHAT.DISCLAIMER.ITEMS", { returnObjects: true }).map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
      )}
    </div>
  );
}

export default SessionPanel;
