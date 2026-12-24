import React, { createElement, useEffect, useState } from "react";
import styles from "./AcornJar.module.css";

/** The quickstart's own files, running. Custom elements exist only in browsers, so they load there. */
export default function AcornJar(): React.ReactElement {
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    import(/* webpackChunkName: "running" */ "./components/acorn-counter").catch(() => setFailed(true));
  }, []);

  return (
    <div className={styles.box} data-testid="acorn-jar" role="group" aria-label="Acorn counter" lang="en">
      {failed ? <a href="https://github.com/clamstew/jods/tree/main/examples/tutorials/acorn-counter">Acorn counter</a> : createElement("acorn-counter")}
    </div>
  );
}
