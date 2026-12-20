import React, { useCallback, useId, useRef, useState } from "react";
import Link from "@docusaurus/Link";
import Translate from "@docusaurus/Translate";
import CodeBlock from "@theme/CodeBlock";
import styles from "./JodsElement.module.css";

type TabId = "h" | "html" | "element";

const TABS: readonly {
  id: TabId;
  label: string;
  shortLabel: string;
  code: string;
}[] = [
  {
    id: "html",
    label: "jods/html",
    shortLabel: "jods/html",
    // Matches docs/guides/web-components.md + examples/web-components-html.ts
    code: `// counter-card.ts
import { store } from "jods";
import { JodsElement } from "jods/element";
import { html } from "jods/html";

const counter = store({ count: 0 });

class XCounter extends JodsElement {
  render() {
    return html\`
      <button @click=\${() => counter.count--}>-</button>
      <b>\${counter.count}</b>
      <button @click=\${() => counter.count++}>+</button>
    \`;
  }
}
XCounter.define("x-counter");`,
  },
  {
    id: "h",
    label: "jods/h",
    shortLabel: "jods/h",
    // Matches docs/guides/web-components.md + examples/web-components-h.ts
    code: `// counter-card.ts
import { store } from "jods";
import { JodsElement } from "jods/element";
import { h } from "jods/h";

const counter = store({ count: 0 });

class XCounter extends JodsElement {
  build(root) {
    this.b = h("b");
    root.append(
      h("button", { onclick: () => counter.count-- }, "-"),
      this.b,
      h("button", { onclick: () => counter.count++ }, "+")
    );
  }
  render() {
    this.b.textContent = String(counter.count);
  }
}
XCounter.define("x-counter");`,
  },
  {
    id: "element",
    label: "jods/element",
    shortLabel: "element",
    // Matches docs/guides/web-components.md (plain JodsElement, no helper)
    code: `// counter-card.ts
import { store } from "jods";
import { JodsElement } from "jods/element";

const counter = store({ count: 0 });

class XCounter extends JodsElement {
  build(root) {
    const dec = document.createElement("button");
    const inc = document.createElement("button");
    dec.textContent = "-";
    inc.textContent = "+";
    dec.onclick = () => counter.count--;
    inc.onclick = () => counter.count++;
    this.b = document.createElement("b");
    root.append(dec, this.b, inc);
  }
  render() {
    this.b.textContent = counter.count;
  }
}
XCounter.define("x-counter");`,
  },
];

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
  const [activeTab, setActiveTab] = useState<TabId>("html");
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const baseId = useId();
  const active = TABS.find((t) => t.id === activeTab) ?? TABS[0];

  const focusTab = useCallback((index: number) => {
    const next = TABS[index];
    if (!next) return;
    setActiveTab(next.id);
    tabRefs.current[index]?.focus();
  }, []);

  const onTabKeyDown = useCallback(
    (event: React.KeyboardEvent<HTMLButtonElement>, index: number) => {
      const last = TABS.length - 1;
      switch (event.key) {
        case "ArrowRight":
          event.preventDefault();
          focusTab(index === last ? 0 : index + 1);
          break;
        case "ArrowLeft":
          event.preventDefault();
          focusTab(index === 0 ? last : index - 1);
          break;
        case "Home":
          event.preventDefault();
          focusTab(0);
          break;
        case "End":
          event.preventDefault();
          focusTab(last);
          break;
        default:
          break;
      }
    },
    [focusTab]
  );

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
              <span className={styles.chip}>
                <code>jods/list</code>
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
                <code className={styles.inlineCode}>subscribe</code>
                <Translate
                  id="homepage.element.lead.sentence3.suffix"
                  description="Element section lead sentence 3 suffix"
                >
                  . No hooks, no compiler.
                </Translate>
              </span>{" "}
              <span className={styles.leadSentence}>
                <Translate
                  id="homepage.element.lead.sentence4.prefix"
                  description="Element section lead sentence 4 about keyed lists"
                >
                  Keyed lists use optional
                </Translate>{" "}
                <code className={styles.inlineCode}>jods/list</code>{" "}
                <Translate
                  id="homepage.element.lead.sentence4.suffix"
                  description="Element section lead sentence 4 size note"
                >
                  (522 B gzip).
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
                  icon="🔄"
                  titleId="homepage.element.point.autotrack.title"
                  titleDefault="Auto-track store reads"
                >
                  <Translate
                    id="homepage.element.point.autotrack.description"
                    description="Auto-track store reads feature description"
                  >
                    render() records jods store reads and repaints on change. No
                    store / stores declaration is required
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
                    Explicit store / stores remain supported. Unsubscribes when
                    the element disconnects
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
                <ElementPoint
                  icon="📎"
                  titleId="homepage.element.point.props.title"
                  titleDefault="Reactive static props"
                >
                  <code>static props = {"{ count: 0 }"}</code>{" "}
                  <Translate
                    id="homepage.element.point.props.description"
                    description="Static props feature description"
                  >
                    passes parent fields and observes primitive attributes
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

            <div className={styles.codePanel} data-testid="jods-element-code-panel">
              <div className={styles.codeBar}>
                <span aria-hidden="true">🧱</span>
                <code>counter-card.ts</code>
                <span className={styles.codeBarTag}>{active.label}</span>
              </div>

              <span id={`${baseId}-tabs-label`} className={styles.visuallyHidden}>
                <Translate
                  id="homepage.element.tabs.label"
                  description="Accessible label for counter example syntax tabs"
                >
                  Counter example syntax
                </Translate>
              </span>
              <div
                className={styles.tabList}
                role="tablist"
                aria-labelledby={`${baseId}-tabs-label`}
                data-testid="jods-element-tabs"
              >
                {TABS.map((tab, index) => {
                  const isActive = activeTab === tab.id;
                  const tabId = `${baseId}-tab-${tab.id}`;
                  const panelId = `${baseId}-panel-${tab.id}`;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      role="tab"
                      id={tabId}
                      aria-controls={panelId}
                      aria-selected={isActive}
                      aria-label={tab.label}
                      tabIndex={isActive ? 0 : -1}
                      ref={(el) => {
                        tabRefs.current[index] = el;
                      }}
                      className={`${styles.tab} ${isActive ? styles.tabActive : ""}`}
                      data-testid={`jods-element-tab-${tab.id}`}
                      onClick={() => setActiveTab(tab.id)}
                      onKeyDown={(event) => onTabKeyDown(event, index)}
                    >
                      <code className={styles.tabLabelDesktop}>{tab.label}</code>
                      <code className={styles.tabLabelMobile}>{tab.shortLabel}</code>
                      {tab.id === "html" ? (
                        <span className={styles.tabHint}>
                          <Translate
                            id="homepage.element.tabs.html.hint"
                            description="Hint that jods/html is the recommended syntax for humans"
                          >
                            recommended
                          </Translate>
                        </span>
                      ) : null}
                    </button>
                  );
                })}
              </div>

              {TABS.map((tab) => {
                const isActive = activeTab === tab.id;
                const tabId = `${baseId}-tab-${tab.id}`;
                const panelId = `${baseId}-panel-${tab.id}`;
                return (
                  <div
                    key={tab.id}
                    role="tabpanel"
                    id={panelId}
                    aria-labelledby={tabId}
                    hidden={!isActive}
                    className={styles.codeBody}
                    data-testid={`jods-element-panel-${tab.id}`}
                  >
                    {isActive ? (
                      <div className={styles.codeScrollInner}>
                        <CodeBlock language="javascript">{tab.code}</CodeBlock>
                      </div>
                    ) : null}
                  </div>
                );
              })}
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
