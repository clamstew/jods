import React from "react";
import Link from "@docusaurus/Link";
import Translate from "@docusaurus/Translate";
import CodeCard from "../CodeCard";
import { example } from "./example";
import { sizes, useFormatSize } from "../../sizes";
import styles from "./JodsElement.module.css";
import TwoCounters from "./TwoCounters";

export default function JodsElement(): React.ReactElement {
  const formatSize = useFormatSize();
  return (
    <section
      id="web-components"
      className={styles.section}
      aria-labelledby="element-title"
      data-testid="jods-element-section"
    >
      <div className={`container ${styles.grid}`}>
        <div>
          <h2 id="element-title" className={styles.title}>
            <Translate id="homepage.element.title" description="Title of the Web Components section">
              Web Components that follow a store.
            </Translate>
          </h2>
          <p className={styles.lead}>
            <Translate id="homepage.element.lead" description="Line under the Web Components title">
              Write render(), read a shared store, and define the tag. That is the whole component.
            </Translate>
          </p>
          <ul className={styles.points}>
            <li>
              <strong>
                <Translate id="homepage.element.updates.title" description="Web Components point 1">
                  Updates by itself
                </Translate>
              </strong>
              <Translate id="homepage.element.updates.text" description="Web Components point 1, text">
                Change the store, and every element that reads it follows.
              </Translate>
            </li>
            <li>
              <strong>
                <Translate id="homepage.element.focus.title" description="Web Components point 2">
                  Keeps focus and typed text
                </Translate>
              </strong>
              <Translate id="homepage.element.focus.text" description="Web Components point 2, text">
                While it updates, only what changed on the page is touched.
              </Translate>
            </li>
            <li>
              <strong>
                <Translate id="homepage.element.anywhere.title" description="Web Components point 3">
                  Works where HTML works
                </Translate>
              </strong>
              <Translate id="homepage.element.anywhere.text" description="Web Components point 3, text">
                In a plain page, and inside React, Vue or Svelte.
              </Translate>
            </li>
            <li>
              <strong>
                <Translate id="homepage.element.code.title" description="Web Components point 4: less code than by hand">
                  Less than half the code
                </Translate>
              </strong>
              <Link to="/guides/web-components#by-hand">
                <Translate id="homepage.element.code.text" description="Web Components point 4, link to the comparison with code written by hand">
                  For the same three components. See both ways.
                </Translate>
              </Link>
            </li>
          </ul>
          <div className={styles.links}>
            <Link className={styles.button} to="/guides/web-components">
              <Translate id="homepage.element.cta" description="Button to the Web Components guide">
                Build a component
              </Translate>
            </Link>
            <Link className={styles.more} to="/guides/web-components#when-to-use-which">
              <Translate id="homepage.element.smaller" description="Link to the comparison of jods/html, jods/h and plain JodsElement">
                Need it smaller? Two other ways
              </Translate>
            </Link>
          </div>
          <p className={styles.facts}>
            <Translate id="homepage.element.size" description="Gzipped size, under the Web Components buttons" values={{ size: formatSize(sizes.apps["store + jods/element + jods/html"]) }}>
              {"{size} gzipped, with the store."}
            </Translate>
          </p>
        </div>
        <CodeCard file="my-counter.js" language="javascript" code={example}>
          <TwoCounters />
        </CodeCard>
      </div>
    </section>
  );
}
