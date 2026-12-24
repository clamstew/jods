import React from "react";
import CodeBlock from "@theme/CodeBlock";
import styles from "./CodeCard.module.css";

interface Props {
  file: string;
  language: string;
  code: string;
  /** Shown under the code, inside the card. */
  children?: React.ReactNode;
}

/** A file on a card with an ink outline, like the desk in the header. */
export default function CodeCard({ file, language, code, children }: Props): React.ReactElement {
  return (
    <div className={styles.card}>
      <p className={styles.file}>{file}</p>
      <CodeBlock language={language} className={styles.code}>
        {code}
      </CodeBlock>
      {children}
    </div>
  );
}
