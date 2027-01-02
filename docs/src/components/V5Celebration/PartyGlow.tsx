import React from "react";
import styles from "./PartyGlow.module.css";

/**
 * Diffused celebratory ambience behind the homepage hero.
 * CSS-only, GPU-friendly (transform / opacity). Softness comes from gradient
 * falloff so WebKit cannot clip a blur to a moving layer. Pointer events stay off.
 */
export default function PartyGlow(): React.ReactElement {
  return (
    <div className={styles.glow} aria-hidden="true">
      <span className={`${styles.wave} ${styles.waveA}`} />
      <span className={`${styles.wave} ${styles.waveB}`} />
      <span className={`${styles.wave} ${styles.waveC}`} />

      <span className={`${styles.orb} ${styles.orb1}`} />
      <span className={`${styles.orb} ${styles.orb2}`} />
      <span className={`${styles.orb} ${styles.orb3}`} />
      <span className={`${styles.orb} ${styles.orb4}`} />
      <span className={`${styles.orb} ${styles.orb5}`} />
      <span className={`${styles.orb} ${styles.orb6}`} />

      <span className={styles.shimmer} />
      <span className={`${styles.glint} ${styles.glintA}`} />
      <span className={`${styles.glint} ${styles.glintB}`} />

      <span className={`${styles.spark} ${styles.spark1}`} />
      <span className={`${styles.spark} ${styles.spark2}`} />
      <span className={`${styles.spark} ${styles.spark3}`} />
      <span className={`${styles.spark} ${styles.spark4}`} />
      <span className={`${styles.spark} ${styles.spark5}`} />
    </div>
  );
}
