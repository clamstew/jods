import React from "react";
import Link from "@docusaurus/Link";
import Translate from "@docusaurus/Translate";
import CodeCard from "../CodeCard";
import { example } from "./example";
import styles from "./LiveList.module.css";
import LiveTodos from "./LiveTodos";

const SOURCE = "https://github.com/clamstew/jods/blob/main/docs/src/components/LiveList/todo-list.js";

/** A list to use, the object it lives in, and undo. */
export default function LiveList(): React.ReactElement {
  return (
    <section id="try-jods-live" className={styles.section} aria-labelledby="live-title" data-testid="jods-live-section">
      <div className="container">
        <h2 id="live-title" className={styles.title}>
          <Translate id="homepage.live.title" description="Title of the live list section">
            A list you can undo
          </Translate>
        </h2>
        <p className={styles.lead}>
          <Translate id="homepage.live.lead" description="Line under the title of the live list section">
            Each row shows its part of the store. What you change lights up.
          </Translate>
        </p>
        <div className={styles.list} data-testid="live-list">
          <LiveTodos />
        </div>
        <div className={styles.state}>
          <CodeCard file="list.js" language="javascript" code={example} />
          <div>
            <p>
              <Translate
                id="homepage.live.state"
                description="Beside the code of the live list. {history} and {back} are code"
                values={{ history: <samp>history()</samp>, back: <samp>listHistory.undo()</samp> }}
              >
                {"This file is all of its state. {history} records each change, and Undo calls {back}."}
              </Translate>
            </p>
            <Link className={styles.button} to="/tutorials/quickstart">
              <Translate id="homepage.live.cta" description="Button from the live list to the quickstart">
                Try it in your project
              </Translate>
            </Link>
            <Link className={styles.more} to={SOURCE}>
              <Translate id="homepage.live.source" description="Link to the source file of the live list on GitHub">
                See the list's code
              </Translate>
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}
