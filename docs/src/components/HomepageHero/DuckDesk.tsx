import React from "react";
import Translate from "@docusaurus/Translate";
import { show, type Demo, type Request } from "./demo";
import { useStore } from "./useStore";
import styles from "./DuckDesk.module.css";

/** How demo.ts makes the two stores. This never changes; the objects below do. */
const DECLARATIONS = [
  'const pip = store({ mood: "happy", acorns: 2 });',
  'const duck = store({ hood: true, hoodie: "slate" });',
];

interface Props {
  demo: Demo;
  ask: (request: Request) => void;
  /** The line the duck types. */
  line: React.Ref<HTMLParagraphElement>;
}

/** What to ask for, the line the duck types, and the objects after it. */
export default function DuckDesk({ demo, ask, line }: Props): React.ReactElement {
  const pip = useStore(demo.pip);
  const duck = useStore(demo.duck);
  const { typed } = useStore(demo.screen);

  return (
    <div className={styles.desk}>
      <div className={styles.requests} role="group" aria-labelledby="ask-the-duck">
        <strong id="ask-the-duck">
          <Translate id="homepage.duck.ask" description="Label before the request buttons">
            Ask the duck:
          </Translate>
        </strong>
        <button type="button" data-early onClick={() => ask("feed")}>
          <Translate id="homepage.duck.feed" description="Request button: one more acorn for Pip the squirrel">
            Feed Pip
          </Translate>
        </button>
        <button type="button" data-early onClick={() => ask("nap")}>
          {pip.mood === "sleepy" ? (
            <Translate id="homepage.duck.wake" description="Request button: wake Pip the squirrel">
              Wake up
            </Translate>
          ) : (
            <Translate id="homepage.duck.nap" description="Request button: Pip the squirrel falls asleep">
              Nap time
            </Translate>
          )}
        </button>
        <button type="button" data-early onClick={() => ask("hood")}>
          {duck.hood ? (
            <Translate id="homepage.duck.hoodOff" description="Request button: the duck takes the hood off">
              Hood off
            </Translate>
          ) : (
            <Translate id="homepage.duck.hoodOn" description="Request button: the duck puts the hood on">
              Hood on
            </Translate>
          )}
        </button>
        <button type="button" data-early onClick={() => ask("hoodie")}>
          <Translate id="homepage.duck.hoodie" description="Request button: a hoodie in another color">
            New hoodie
          </Translate>
        </button>
      </div>
      <div className={styles.code}>
        {DECLARATIONS.map((code) => (
          <span key={code}>{code}</span>
        ))}
      </div>
      <p ref={line} className={styles.typed} data-testid="duck-line">
        <span aria-hidden="true">› </span>
        {typed}
        <i aria-hidden="true" />
      </p>
      <div className={styles.now} data-testid="duck-objects">
        <div>
          <b>pip</b> <span key={show(pip)}>{show(pip)}</span>
        </div>
        <div>
          <b>duck</b> <span key={show(duck)}>{show(duck)}</span>
        </div>
      </div>
      <p className={styles.note}>
        <Translate id="homepage.duck.note" description="Says honestly that the duck is scripted">
          The duck is scripted. The code and the stores are real.
        </Translate>
      </p>
    </div>
  );
}
