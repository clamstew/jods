import React from "react";
import Link from "@docusaurus/Link";
import Translate from "@docusaurus/Translate";
import CodeBlock from "@theme/CodeBlock";
import styles from "./JodsElement.module.css";

const counterCode = `import { store } from "jods";
import { JodsElement, define } from "jods/element";

const counter = store({ count: 0 });

class XCounter extends JodsElement {
  store = counter;
  build(root) {
    const btn = document.createElement("button");
    btn.textContent = "+";
    btn.onclick = () => counter.count++;
    this.b = document.createElement("b");
    root.append(btn, this.b);
  }
  render() {
    this.b.textContent = counter.count;
  }
}
define("x-counter", XCounter);`;

const markupCode = `<x-counter></x-counter>`;

function ElementPoint({
  icon,
  titleId,
  titleDefault,
  children,
}: {
  icon: string;
  titleId: string;
  titleDefault: string;
  children: React.ReactNode;
}) {
  return (
    <li className={styles.point}>
      <span className={styles.pointIcon} aria-hidden="true">
        {icon}
      </span>
      <span>
        <strong>
          <Translate id={titleId} description={`Element feature: ${titleDefault}`}>
            {titleDefault}
          </Translate>
        </strong>
        <span>{children}</span>
      </span>
    </li>
  );
}

export default function JodsElement(): React.ReactElement {
  return (
    <section
      id="web-components"
      className={styles.section}
      aria-labelledby="element-title"
      data-testid="jods-element-section"
    >
      <div className="container">
        <div className={styles.panel}>
          <header className={styles.head}>
            <p className={styles.kicker}>
              <span className={styles.groupLabel}>
                <span aria-hidden="true">🧱</span>{" "}
                <Translate id="homepage.element.kicker" description="Web Components kicker label">
                  Web Components
                </Translate>
              </span>
              <span className={styles.chip}>
                <code>jods/element</code>
              </span>
            </p>
            <h2 id="element-title" className={styles.title}>
              <span aria-hidden="true">🧩</span>{" "}
              <Translate id="homepage.element.title.prefix" description="Jods Element title prefix">
                Jods Element: jods with
              </Translate>{" "}
              <span className={styles.titleAccent}>
                <Translate
                  id="homepage.element.title.accent"
                  description="Web Components accent in title"
                >
                  Web Components
                </Translate>
              </span>
            </h2>
            <p className={styles.lead}>
              <span className={styles.leadSentence}>
                <Translate
                  id="homepage.element.lead.sentence1"
                  description="Element section lead sentence 1"
                >
                  A jods store is a plain object you mutate.
                </Translate>
              </span>{" "}
              <span className={styles.leadSentence}>
                <Translate
                  id="homepage.element.lead.sentence2"
                  description="Element section lead sentence 2"
                >
                  A custom element is a plain class.
                </Translate>
              </span>{" "}
              <span className={styles.leadSentence}>
                <Translate
                  id="homepage.element.lead.sentence3.prefix"
                  description="Element section lead sentence 3 prefix"
                >
                  Connect them with
                </Translate>{" "}
                <code className={styles.inlineCode}>subscribe</code>{" "}
                <Translate
                  id="homepage.element.lead.sentence3.suffix"
                  description="Element section lead sentence 3 suffix"
                >
                  — no hooks, no compiler.
                </Translate>
              </span>
            </p>
          </header>

          <div className={styles.grid}>
            <div className={styles.side}>
              <ul className={styles.points}>
                <ElementPoint
                  icon="🏗️"
                  titleId="homepage.element.point.build.title"
                  titleDefault="Build once"
                >
                  <code>build(root)</code>{" "}
                  <Translate
                    id="homepage.element.point.build.description"
                    description="Build once feature description"
                  >
                    {"runs once per instance; moves and reconnects skip\u00A0it"}
                  </Translate>
                </ElementPoint>
                <ElementPoint
                  icon="🔌"
                  titleId="homepage.element.point.subscribe.title"
                  titleDefault="Subscribe and unsubscribe"
                >
                  <Translate
                    id="homepage.element.point.subscribe.description"
                    description="Subscribe feature description"
                  >
                    Subscribes when the element connects and unsubscribes when it
                    disconnects
                  </Translate>
                </ElementPoint>
                <ElementPoint
                  icon="⚡"
                  titleId="homepage.element.point.batched.title"
                  titleDefault="Batched renders"
                >
                  <Translate
                    id="homepage.element.point.batched.description"
                    description="Batched renders feature description"
                  >
                    Several sync mutations coalesce into one microtask render
                  </Translate>
                </ElementPoint>
                <ElementPoint
                  icon="🛡️"
                  titleId="homepage.element.point.shadow.title"
                  titleDefault="Optional Shadow DOM"
                >
                  <code>static shadow = true</code>{" "}
                  <Translate
                    id="homepage.element.point.shadow.description"
                    description="Shadow DOM feature description"
                  >
                    keeps styles and DOM encapsulated
                  </Translate>
                </ElementPoint>
              </ul>
              <div className={styles.usage}>
                <p className={styles.usageLabel}>
                  <Translate
                    id="homepage.element.usage.label"
                    description="Label above HTML usage snippet"
                  >
                    Then use it in your HTML:
                  </Translate>
                </p>
                <div className={styles.markup}>
                  <CodeBlock language="html">{markupCode}</CodeBlock>
                </div>
              </div>
            </div>

            <div className={styles.codePanel}>
              <div className={styles.codeBar}>
                <span aria-hidden="true">🧱</span>
                <code>counter.js</code>
                <span className={styles.codeBarTag}>jods/element</span>
              </div>
              <div className={styles.codeBody}>
                <div className={styles.codeScrollInner}>
                  <CodeBlock language="javascript">{counterCode}</CodeBlock>
                </div>
              </div>
            </div>
          </div>

          <div className={styles.cta}>
            <Link className={styles.ctaButton} to="/guides/web-components">
              <span aria-hidden="true">🧱</span>{" "}
              <Translate
                id="homepage.element.cta"
                description="CTA to web components guide"
              >
                Explore Web Components
              </Translate>
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}