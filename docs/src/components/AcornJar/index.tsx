import React, { createElement, useEffect } from "react";
import styles from "./AcornJar.module.css";

/** The quickstart's own files, running. Custom elements exist only in browsers, so they load there. */
export default function AcornJar(): React.ReactElement {
  useEffect(() => {
    import(/* webpackChunkName: "running" */ "./components/acorn-counter");
  }, []);

  return (
    <div className={styles.box} data-testid="acorn-jar">
      {createElement("acorn-counter")}
    </div>
  );
}
