import React from "react";
import { useAnimationState } from "../AnimationPauseControl";
import { translate } from "@docusaurus/Translate";
import styles from "./FooterBackground.module.css";

/** The color behind the footer, and the button that pauses all animations of the site. */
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
      <button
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
          >
            <rect x="6" y="4" width="4" height="16"></rect>
            <rect x="14" y="4" width="4" height="16"></rect>
          </svg>
        )}
      </button>
    </div>
  );
}
