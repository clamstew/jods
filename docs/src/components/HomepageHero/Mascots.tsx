import React from "react";
import Translate from "@docusaurus/Translate";
import styles from "./Mascots.module.css";

export default function Mascots(): React.ReactElement {
  return (
    <figure className={styles.heroMascots}>
      <figcaption className={styles.bubbles}>
        <span className={`${styles.bubble} ${styles.bubbleSquirrel}`}>
          <Translate
            id="homepage.mascots.squirrel.default"
            description="Squirrel speech bubble"
          >
            I love storing reactive state! 🌰
          </Translate>
        </span>
        <span className={`${styles.bubble} ${styles.bubbleDuck}`}>
          <Translate
            id="homepage.mascots.duck.default"
            description="Duck speech bubble"
          >
            Quack! JSON on demand! 📦
          </Translate>
        </span>
      </figcaption>
      <img
        className={styles.mascotImage}
        src="/img/simple-jods-mascots-logo.png"
        width={800}
        height={430}
        alt="Jods mascots: an orange squirrel holding a curly-brace block beside a duck in a hoodie at a JODS laptop"
      />
    </figure>
  );
}