import React from "react";
import { useTranslation } from "react-i18next";
import styles from "./Navbar.module.css";

function Navbar() {
  const { t } = useTranslation();

  return (
    <nav
      className={`navbar navbar-light ${styles.customPadding} ${styles.navBarColor}`}
    >
      <div className={`container-fluid ${styles.navbarContainer}`}>
        <div className={styles.navbarTitleContainer}>
          <div>
            <span className={styles.navbarTitle}>
              <strong>{t("NAVBAR.TEXT.TITLE")}</strong>
            </span>
            <p className={styles.navbarSubtitle}>{t("NAVBAR.TEXT.SUBTITLE")}</p>
          </div>
        </div>
      </div>
    </nav>
  );
}

export default Navbar;
