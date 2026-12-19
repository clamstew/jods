import React from "react";
import HeroContent from "./HeroContent";
import Mascots from "./Mascots";
import FloatingJson from "./FloatingJson";
import styles from "./index.module.css";

export default function HomepageHero(): React.ReactElement {
  return (
    <section
      className={styles.hero}
      aria-labelledby="hero-title"
      data-testid="jods-hero-section"
    >
      <FloatingJson />
      <div className={`container ${styles.heroGrid}`}>
        <HeroContent />
        <Mascots />
      </div>
    </section>
  );
}