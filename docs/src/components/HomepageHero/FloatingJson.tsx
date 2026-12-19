import React from "react";
import Translate from "@docusaurus/Translate";
import styles from "./FloatingJson.module.css";

const SNIPPETS = [
  {
    id: "homepage.hero.background.json2",
    message: '{ "reactive": true }',
    className: styles.fj1,
  },
  {
    id: "homepage.hero.background.jsonHistory",
    message: '{ "history": ["past", "present", "future"] }',
    className: styles.fj2,
  },
  {
    id: "homepage.hero.background.json6",
    message:
      '{ "frameworks": ["web-components", "react", "preact", "remix"] }',
    className: styles.fj3,
  },
  {
    id: "homepage.hero.background.json7",
    message: '{ "🐿️": "🦆" }',
    className: styles.fj4,
  },
  {
    id: "homepage.hero.background.jsonState",
    message: '{ "state": "reactive", "mood": "happy" }',
    className: styles.fj5,
  },
] as const;

export default function FloatingJson(): React.ReactElement {
  return (
    <div className={styles.heroBg} aria-hidden="true">
      {SNIPPETS.map((snippet) => (
        <span key={snippet.id} className={`${styles.fj} ${snippet.className}`}>
          <Translate id={snippet.id} description="Floating JSON snippet in hero background">
            {snippet.message}
          </Translate>
        </span>
      ))}
    </div>
  );
}