import React, { createElement, useEffect } from "react";
import Link from "@docusaurus/Link";
import Translate from "@docusaurus/Translate";
import styles from "./JodsElement.module.css";

/** The code above, running. Custom elements exist only in browsers, so it loads there. */
export default function TwoCounters(): React.ReactElement {
  useEffect(() => {
    import(/* webpackChunkName: "running" */ "./my-counter.js");
  }, []);

  return (
    <div className={styles.result} data-testid="two-counters">
      <p className={styles.usage}>{"<my-counter></my-counter>\n<my-counter></my-counter>"}</p>
      <div className={styles.counters}>
        {createElement("my-counter")}
        {createElement("my-counter")}
        <p>
          <Translate id="homepage.element.live" description="Beside two running counters that read the same store">
            Two of them, one store. Press either one.
          </Translate>{" "}
          <Link to="/guides/web-components#state-for-one-component-or-for-many">
            <Translate id="homepage.element.own" description="After the two counters: how to give each its own count">
              To count separately, move the store into the class.
            </Translate>
          </Link>
        </p>
      </div>
    </div>
  );
}
