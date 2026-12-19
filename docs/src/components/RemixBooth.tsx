import React from "react";
import Translate from "@docusaurus/Translate";
import DJTurntable from "./DJTurntable";
import styles from "./RemixBooth.module.css";

export default function RemixBooth(): React.ReactElement {
  return (
    <div className={styles.booth}>
      <div className={styles.art} aria-hidden="true">
        <DJTurntable width={180} height={180} isSpinning={false} />
      </div>
      <div className={styles.body}>
        <h3 className={styles.title}>
          <span className={styles.badge}>
            <Translate id="homepage.features.badge.new" description="New badge">
              NEW
            </Translate>
          </span>{" "}
          <span className={styles.name}>
            <Translate
              id="homepage.features.remix_booth.title"
              description="Remix Booth card title"
            >
              Remix Booth
            </Translate>
          </span>{" "}
          <span aria-hidden="true">🎧</span>
        </h3>
        <p className={styles.sub}>
          <span aria-hidden="true">🎛️</span>{" "}
          <Translate
            id="homepage.features.remix_booth.subtitle"
            description="Remix Booth subtitle"
          >
            convention-driven reactive state studio
          </Translate>
        </p>
        <ul className={styles.lines}>
          <li>
            <Translate id="homepage.features.remix_booth.line1">
              Pro-grade state management. Zero compromises.
            </Translate>
          </li>
          <li>
            <Translate id="homepage.features.remix_booth.line2">
              Rails conventions meet DJ mixing. Unmatched flexibility.
            </Translate>
          </li>
          <li>
            <Translate id="homepage.features.remix_booth.line3">
              Master-level precision for your reactive state.
            </Translate>
          </li>
        </ul>
        <ul className={styles.chips}>
          <li>
            <code>useJods()</code>
          </li>
          <li>
            <code>defineStore()</code>
          </li>
          <li>
            <code>useJodsStore()</code>
          </li>
          <li>
            <code>useJodsForm()</code>
          </li>
        </ul>
        <p className={styles.foot}>
          <Translate id="homepage.features.remix_booth.footer">
            Mix reactive state with precision
          </Translate>{" "}
          <span aria-hidden="true">🎛️ 💿 🎧</span>
        </p>
      </div>
    </div>
  );
}
