import React, { useState } from "react";
import { translate } from "@docusaurus/Translate";
import { useAnimationState } from "../AnimationPauseControl";
import styles from "./FooterMascots.module.css";

/** Pip and Dewey. A tap, a click or a key makes one of them jump and turn. */
export function FooterMascots(): React.ReactElement {
  const { isPaused } = useAnimationState();
  return (
    <div className={`${styles.mascots} ${isPaused ? styles.paused : ""}`}>
      <Mascot
        label={translate({
          id: "footer.mascots.squirrel.title",
          message: "Say hi to Pip the squirrel",
          description: "Label of the squirrel button in the footer",
        })}
      >
        🐿️
      </Mascot>
      <Mascot
        label={translate({
          id: "footer.mascots.duck.title",
          message: "Say hi to Dewey the duck",
          description: "Label of the duck button in the footer",
        })}
      >
        🦆
      </Mascot>
    </div>
  );
}

function Mascot({ label, children }: { label: string; children: string }) {
  // Each hello has its own number, so a quick second tap starts the jump again.
  const [hello, setHello] = useState(0);
  return (
    <button type="button" className={styles.mascot} aria-label={label} onClick={() => setHello((n) => n + 1)}>
      <span className={styles.float}>
        <span key={hello} className={hello ? styles.jump : undefined}>
          {children}
        </span>
      </span>
      {hello > 0 && (
        <span key={`sparkle-${hello}`} className={styles.sparkle} aria-hidden="true">
          ✨
        </span>
      )}
    </button>
  );
}
