import React from "react";
import { useAnimationState } from "../AnimationPauseControl";
import { translate } from "@docusaurus/Translate";
import styles from "./FooterBackground.module.css";

/** Atmospheric footer sky: Joshua Tree at golden hour, aurora at night. */
export function FooterBackground(): React.ReactElement {
  const { isPaused, toggleAnimation } = useAnimationState();

  const playLabel = translate({
    id: "footer.animation.play",
    message: "Play animations",
    description: "Accessible label for the play button",
  });

  const pauseLabel = translate({
    id: "footer.animation.pause",
    message: "Pause animations",
    description: "Accessible label for the pause button",
  });

  return (
    <div className={styles.background}>
      <div className={styles.sky} aria-hidden="true" />
      <div className={styles.glow} aria-hidden="true" />
      <div className={styles.aurora} aria-hidden="true">
        <span className={`${styles.ribbon} ${styles.ribbonEmerald}`} />
        <span className={`${styles.ribbon} ${styles.ribbonTeal}`} />
        <span className={`${styles.ribbon} ${styles.ribbonCyan}`} />
        <span className={`${styles.ribbon} ${styles.ribbonViolet}`} />
      </div>
      <div className={styles.stars} aria-hidden="true">
        {Array.from({ length: 28 }, (_, i) => (
          <span key={i} className={styles.star} style={{ "--i": i } as React.CSSProperties} />
        ))}
      </div>
      <svg
        className={`${styles.horizon} ${styles.horizonLight}`}
        viewBox="0 0 1440 220"
        preserveAspectRatio="none"
        focusable="false"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id="mesaWarm" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#c45c3a" />
            <stop offset="55%" stopColor="#8a3b24" />
            <stop offset="100%" stopColor="#3a2116" />
          </linearGradient>
        </defs>
        <path
          className={styles.ridgeFar}
          d="M0 148 C120 132 220 118 340 128 C480 142 560 108 700 118 C860 130 980 96 1120 112 C1240 124 1340 118 1440 128 L1440 220 L0 220 Z"
        />
        <path
          className={styles.ridgeNear}
          d="M0 168 C160 156 280 148 420 158 C580 172 700 148 860 156 C1020 166 1160 150 1280 160 C1360 166 1400 168 1440 172 L1440 220 L0 220 Z"
        />
        <g className={styles.joshua} stroke="#1f1916" strokeWidth="3" strokeLinejoin="round" strokeLinecap="round">
          <g transform="translate(180 88)">
            <path
              fill="#2b2118"
              d="M18 120 V42 C18 28 28 22 36 28 L52 48 C56 52 52 58 46 54 L36 44 V78 L58 62 C64 58 70 64 66 70 L42 90 V120 Z"
            />
            <path fill="#2b2118" d="M18 70 L-6 52 C-12 48 -18 54 -14 60 L10 78" />
          </g>
          <g transform="translate(1080 96) scale(0.82)">
            <path
              fill="#2b2118"
              d="M18 120 V48 C18 34 26 28 34 32 L54 52 C58 56 54 62 48 58 L34 46 V82 L60 64 C66 60 72 66 68 72 L40 94 V120 Z"
            />
            <path fill="#2b2118" d="M18 78 L-10 56 C-16 52 -22 58 -18 64 L8 86" />
          </g>
          <g transform="translate(720 112) scale(0.55)">
            <path
              fill="#2b2118"
              d="M16 110 V40 C16 28 24 24 30 28 L46 46 C50 50 46 56 40 52 L30 42 V70 L52 54 C58 50 62 56 58 60 L34 82 V110 Z"
            />
          </g>
        </g>
      </svg>
      <svg
        className={`${styles.horizon} ${styles.horizonDark}`}
        viewBox="0 0 1440 200"
        preserveAspectRatio="none"
        focusable="false"
        aria-hidden="true"
      >
        <path
          className={styles.nightRidge}
          d="M0 126 C140 110 260 98 400 112 C560 128 680 96 820 108 C980 122 1120 94 1260 110 C1340 118 1400 120 1440 124 L1440 200 L0 200 Z"
        />
        <path
          className={styles.nightFloor}
          d="M0 150 C180 138 320 132 480 142 C660 154 800 136 960 144 C1120 152 1260 140 1440 152 L1440 200 L0 200 Z"
        />
      </svg>
      <button
        type="button"
        onClick={toggleAnimation}
        className={styles.animationControl}
        aria-label={isPaused ? playLabel : pauseLabel}
        title={isPaused ? playLabel : pauseLabel}
      >
        {isPaused ? (
          <svg
            xmlns="http://www.w3.org/2000/svg"
            width="14"
            height="14"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <polygon points="5 3 19 12 5 21 5 3"></polygon>
          </svg>
        ) : (
          <svg
            xmlns="http://www.w3.org/2000/svg"
            width="14"
            height="14"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <rect x="6" y="4" width="4" height="16"></rect>
            <rect x="14" y="4" width="4" height="16"></rect>
          </svg>
        )}
      </button>
    </div>
  );
}
