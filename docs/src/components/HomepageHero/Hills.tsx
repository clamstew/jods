import React from "react";
import styles from "./index.module.css";

/** Two rows of hills and the ground, behind the header. Low under the text, high behind Pip and Dewey. */
export default function Hills(): React.ReactElement {
  return (
    <svg
      className={styles.hills}
      viewBox="0 0 1440 400"
      preserveAspectRatio="none"
      aria-hidden="true"
      data-hills
    >
      <path
        className={styles.far}
        d="M-20 292C80 256 230 248 350 278S560 304 680 226 900 4 1070 4s290 60 410 130v290H-20Z"
      />
      <path
        className={styles.near}
        d="M-20 342C120 296 270 302 440 326S700 338 860 268s320-60 620 30v130H-20Z"
      />
      <path className={styles.ground} d="M-20 354h1500v70H-20Z" />
    </svg>
  );
}
