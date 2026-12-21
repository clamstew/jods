import React from "react";
import Link from "@docusaurus/Link";
import Translate from "@docusaurus/Translate";
import styles from "./ComparisonTable.module.css";

export default function ComparisonTable(): React.ReactElement {
  return (
    <section
      id="compare"
      className={styles.section}
      data-testid="jods-compare-section"
    >
      <div className="container">
        <h2 className={styles.title}>
          <Translate id="homepage.comparison.title.prefix">
            {"How jods "}
          </Translate>
          <span className={styles.accent}>
            <Translate id="homepage.comparison.title.gradient">
              {"compares"}
            </Translate>
          </span>
          <Translate id="homepage.comparison.title.suffix">{" 📊"}</Translate>
        </h2>
        <p className={styles.lead}>
          <Translate
            id="homepage.comparison.tagline"
            description="Tagline for the comparison table section"
          >
            Byte-sized brilliance - compact code wielding cosmic-scale
            capabilities
          </Translate>{" "}
          <span aria-hidden="true">💠</span>
        </p>
        <p className={styles.scrollHint} aria-hidden="true">
          <Translate
            id="homepage.comparison.scroll_hint"
            description="Horizontal scroll hint on mobile"
          >
            Swipe to compare all four libraries →
          </Translate>
        </p>

        <div
          className={styles.wrap}
          tabIndex={0}
          role="region"
          aria-label="Comparison table, scroll horizontally to see all libraries"
        >
          <table className={styles.table}>
            <thead>
              <tr>
                <th scope="col">
                  <Translate
                    id="homepage.comparison.header.feature"
                    description="Feature header in comparison table"
                  >
                    Feature
                  </Translate>
                </th>
                <th scope="col">
                  <a
                    href="https://github.com/clamstew/jods"
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    jods
                  </a>
                </th>
                <th scope="col">
                  <a
                    href="https://github.com/pmndrs/zustand"
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    Zustand
                  </a>
                </th>
                <th scope="col">
                  <a
                    href="https://github.com/reduxjs/redux"
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    Redux
                  </a>
                </th>
                <th scope="col">
                  <a
                    href="https://github.com/preactjs/signals"
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    Preact Signals
                  </a>
                </th>
              </tr>
            </thead>
            <tbody>
              {[
                {
                  feature: (
                    <Translate
                      id="homepage.comparison.feature.bundle_size"
                      description="Bundle size feature in comparison table"
                    >
                      📦 Bundle Size
                    </Translate>
                  ),
                  jods: "4.58 kB gzipped core ({ store })",
                  zustand: "3.4 KB",
                  redux: "16.4 KB + Redux Toolkit",
                  signals: "4.2 KB",
                },
                {
                  feature: (
                    <Translate
                      id="homepage.comparison.feature.framework_dependency"
                      description="Framework dependency feature in comparison table"
                    >
                      🔗 Framework Dependency
                    </Translate>
                  ),
                  jods: <span className={styles.greenCheck}>🌱 None</span>,
                  zustand: (
                    <span className={styles.featureMissing}>⚛️ React-only</span>
                  ),
                  redux: (
                    <span className={styles.featureMissing}>
                      🔌 Framework-agnostic
                    </span>
                  ),
                  signals: (
                    <span className={styles.featureMissing}>
                      ⚡ Preact-only
                    </span>
                  ),
                },
                {
                  feature: (
                    <Translate
                      id="homepage.comparison.feature.state_access"
                      description="State access feature in comparison table"
                    >
                      🔑 State Access
                    </Translate>
                  ),
                  jods: (
                    <Translate
                      id="homepage.comparison.jods.state_access"
                      description="State access value for jods"
                    >
                      Proxied object (store.foo)
                    </Translate>
                  ),
                  zustand: (
                    <Translate
                      id="homepage.comparison.zustand.state_access"
                      description="State access value for Zustand"
                    >
                      Hook (useStore)
                    </Translate>
                  ),
                  redux: (
                    <Translate
                      id="homepage.comparison.redux.state_access"
                      description="State access value for Redux"
                    >
                      Via selectors
                    </Translate>
                  ),
                  signals: (
                    <Translate
                      id="homepage.comparison.signals.state_access"
                      description="State access value for Preact Signals"
                    >
                      Signal.value or JSX unwrap
                    </Translate>
                  ),
                },
                {
                  feature: (
                    <Translate
                      id="homepage.comparison.feature.direct_mutations"
                      description="Direct mutations feature in comparison table"
                    >
                      ✏️ Direct Mutations
                    </Translate>
                  ),
                  jods: <span className={styles.greenCheck}>✅</span>,
                  zustand: <span className={styles.greenCheck}>✅</span>,
                  redux: (
                    <span className={styles.featureMissing}>
                      <Translate
                        id="homepage.comparison.redux.direct_mutations"
                        description="Direct mutations value for Redux"
                      >
                        👨‍💻 (requires action creators)
                      </Translate>
                    </span>
                  ),
                  signals: (
                    <Translate
                      id="homepage.comparison.signals.direct_mutations"
                      description="Direct mutations value for Preact Signals"
                    >
                      signal.value = x
                    </Translate>
                  ),
                },
                {
                  feature: (
                    <Translate
                      id="homepage.comparison.feature.computed_values"
                      description="Computed values feature in comparison table"
                    >
                      🧮 Computed Values
                    </Translate>
                  ),
                  jods: (
                    <span className={styles.greenCheck}>🧠 via computed()</span>
                  ),
                  zustand: (
                    <span className={styles.featureMissing}>
                      🔧 with selector functions
                    </span>
                  ),
                  redux: (
                    <span className={styles.featureMissing}>
                      🔧 (requires selectors)
                    </span>
                  ),
                  signals: (
                    <span className={styles.greenCheck}>✨ via computed()</span>
                  ),
                },
                {
                  feature: (
                    <Translate
                      id="homepage.comparison.feature.json_snapshots"
                      description="JSON snapshots feature in comparison table"
                    >
                      📸 JSON Snapshots
                    </Translate>
                  ),
                  jods: (
                    <span className={styles.greenCheck}>✅ (built-in)</span>
                  ),
                  zustand: (
                    <span className={styles.featureMissing}>📝 (manual)</span>
                  ),
                  redux: <span className={styles.greenCheck}>✅ (manual)</span>,
                  signals: (
                    <span className={styles.featureMissing}>📝 (manual)</span>
                  ),
                },
                {
                  feature: (
                    <Translate
                      id="homepage.comparison.feature.built_in_diff"
                      description="Built-in diff feature in comparison table"
                    >
                      🔄 Built-in diff
                    </Translate>
                  ),
                  jods: <span className={styles.greenCheck}>✅</span>,
                  zustand: <span className={styles.featureMissing}>🤷</span>,
                  redux: <span className={styles.featureMissing}>🤷</span>,
                  signals: <span className={styles.featureMissing}>🤷</span>,
                },
                {
                  feature: (
                    <Translate
                      id="homepage.comparison.feature.time_travel_debugging"
                      description="Time-travel debugging feature in comparison table"
                    >
                      ⏮️ Time-travel Debugging
                    </Translate>
                  ),
                  jods: <span className={styles.greenCheck}>✅</span>,
                  zustand: <span className={styles.greenCheck}>✅</span>,
                  redux: <span className={styles.greenCheck}>✅</span>,
                  signals: <span className={styles.featureMissing}>⏱️</span>,
                },
                {
                  feature: (
                    <Translate
                      id="homepage.comparison.feature.conceptual_simplicity"
                      description="Conceptual simplicity feature in comparison table"
                    >
                      🧠 Conceptual Simplicity
                    </Translate>
                  ),
                  jods: (
                    <span className={styles.greenCheck}>
                      ✅ small mental model
                    </span>
                  ),
                  zustand: (
                    <span className={styles.greenCheck}>
                      ✅ (no actions/selectors)
                    </span>
                  ),
                  redux: (
                    <span className={styles.featureMissing}>
                      🧠 (complex patterns)
                    </span>
                  ),
                  signals: (
                    <span className={styles.featureMissing}>
                      🎓 (steep learning curve)
                    </span>
                  ),
                },
              ].map((row, i) => (
                <tr key={i}>
                  <th scope="row">{row.feature}</th>
                  <td className={styles.jodsCol}>{row.jods}</td>
                  <td>{row.zustand}</td>
                  <td>{row.redux}</td>
                  <td>{row.signals}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className={styles.ctaBlock}>
          <p className={styles.ctaLead}>
            <Translate
              id="homepage.comparison.cta.lead"
              description="Short lead-in under the comparison table"
            >
              Dig into how they stack up:
            </Translate>
          </p>
          <div className={styles.ctaButtons}>
            <Link
              to="/bundle-size"
              className={`${styles.ctaBtn} ${styles.ctaBtnPrimary}`}
            >
              <Translate
                id="homepage.comparison.cta.bundle_size"
                description="Button linking to the bundle size guide"
              >
                Bundle Size
              </Translate>
            </Link>
            <Link
              to="/benchmarks"
              className={`${styles.ctaBtn} ${styles.ctaBtnSecondary}`}
            >
              <Translate
                id="homepage.comparison.cta.benchmarks"
                description="Button linking to the benchmarks page"
              >
                Benchmarks
              </Translate>
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}