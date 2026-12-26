import React from "react";
import styles from "./PartyAccents.module.css";

/** Festive Mockup C stickers around the duck and squirrel stage. Pointer events stay off. */
export default function PartyAccents(): React.ReactElement {
  return (
    <div className={styles.party} aria-hidden="true">
      <svg className={styles.bunting} viewBox="0 0 320 48" focusable="false">
        <path
          d="M8 10 H312"
          fill="none"
          stroke="var(--outline)"
          strokeWidth="3"
          strokeLinecap="round"
        />
        <path d="M28 10 L44 34 L60 10 Z" className={styles.flagTeal} />
        <path d="M76 10 L92 36 L108 10 Z" className={styles.flagYellow} />
        <path d="M124 10 L140 34 L156 10 Z" className={styles.flagCoral} />
        <path d="M172 10 L188 36 L204 10 Z" className={styles.flagViolet} />
        <path d="M220 10 L236 34 L252 10 Z" className={styles.flagTeal} />
        <path d="M268 10 L284 36 L300 10 Z" className={styles.flagYellow} />
      </svg>

      <span className={`${styles.confetti} ${styles.c1}`} />
      <span className={`${styles.confetti} ${styles.c2}`} />
      <span className={`${styles.confetti} ${styles.c3}`} />
      <span className={`${styles.confetti} ${styles.c4}`} />
      <span className={`${styles.confetti} ${styles.c5}`} />
      <span className={`${styles.confetti} ${styles.c6}`} />
      <span className={`${styles.confetti} ${styles.c7}`} />
      <span className={`${styles.confetti} ${styles.c8}`} />

      <span className={`${styles.sparkle} ${styles.s1}`}>✦</span>
      <span className={`${styles.sparkle} ${styles.s2}`}>✧</span>
      <span className={`${styles.sparkle} ${styles.s3}`}>★</span>
      <span className={`${styles.sparkle} ${styles.s4}`}>✦</span>

      <span className={`${styles.hat} ${styles.hatLeft}`} />
      <span className={`${styles.hat} ${styles.hatRight}`} />
    </div>
  );
}
