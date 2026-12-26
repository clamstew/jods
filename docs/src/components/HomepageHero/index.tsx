import React, { useState } from "react";
import HeroContent from "./HeroContent";
import DuckDemo from "./DuckDemo";
import Hills from "./Hills";
import PartyGlow from "../V5Celebration/PartyGlow";
import styles from "./index.module.css";

export default function HomepageHero(): React.ReactElement {
  const [status, setStatus] = useState("");
  return (
    <section
      className={styles.hero}
      aria-labelledby="hero-title"
      data-testid="jods-hero-section"
    >
      <PartyGlow />
      <Hills />
      <div className={`container ${styles.grid}`}>
        <HeroContent announce={setStatus} />
        <DuckDemo announce={setStatus} />
      </div>
      <p className={styles.status} role="status">
        {status}
      </p>
    </section>
  );
}
