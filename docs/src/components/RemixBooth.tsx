import React from "react";
import Translate from "@docusaurus/Translate";
import DJTurntable from "./DJTurntable";
import styles from "./RemixBooth.module.css";

/** Compact flat mixer strip shown under the circular vinyl frame */
function MixerStrip() {
  return (
    <svg
      viewBox="0 0 110 28"
      width="100%"
      height="28"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      <rect x="0" y="0" width="110" height="28" rx="6" fill="#2b2118" />
      <rect x="5" y="5" width="100" height="18" rx="4" fill="#3d3228" />
      <rect x="12" y="8" width="4" height="12" rx="2" fill="#c2410c" />
      <rect x="22" y="10" width="4" height="10" rx="2" fill="#0f5f73" />
      <rect x="32" y="7" width="4" height="14" rx="2" fill="#c2410c" />
      <rect x="42" y="10" width="4" height="10" rx="2" fill="#0f5f73" />
      <circle cx="55" cy="14" r="3" fill="#ffd166" />
      <rect x="64" y="7" width="4" height="14" rx="2" fill="#0f5f73" />
      <rect x="74" y="10" width="4" height="10" rx="2" fill="#c2410c" />
      <rect x="84" y="7" width="4" height="14" rx="2" fill="#0f5f73" />
      <rect x="94" y="10" width="4" height="10" rx="2" fill="#c2410c" />
    </svg>
  );
}

export default function RemixBooth(): React.ReactElement {
  return (
    <div className={styles.booth}>
      <div className={styles.art} aria-hidden="true">
        <div className={styles.artCircle}>
          <DJTurntable
            width="100%"
            height="100%"
            isSpinning={true}
            vinylOnly={true}
          />
        </div>
        <MixerStrip />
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
