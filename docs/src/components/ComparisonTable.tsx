import React from "react";
import Link from "@docusaurus/Link";
import Translate, { translate } from "@docusaurus/Translate";
import { sizes, useFormatSize } from "../sizes";
import styles from "./ComparisonTable.module.css";

/** Something the library has. */
const Yes = ({ children }: React.PropsWithChildren) => (
  <span className={styles.greenCheck}>{children}</span>
);

/** Something you add or write yourself. */
const Other = ({ children }: React.PropsWithChildren) => (
  <span className={styles.featureMissing}>{children}</span>
);

const NotIncluded = () => (
  <Other>
    <Translate
      id="homepage.comparison.not_included"
      description="Value in the comparison table when a library does not have a feature"
    >
      Not included
    </Translate>
  </Other>
);

export default function ComparisonTable(): React.ReactElement {
  const formatSize = useFormatSize();
  const { others } = sizes;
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
            The same job in four libraries: how you write it, and what it weighs.
          </Translate>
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
          aria-label={translate({
            id: "homepage.comparison.aria_label",
            message: "Comparison table, scroll sideways to see all libraries",
            description: "Name of the comparison table for screen readers",
          })}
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
                    href="https://github.com/reduxjs/redux-toolkit"
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    Redux Toolkit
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
                      description="Size row in the comparison table"
                    >
                      📦 Size (gzip)
                    </Translate>
                  ),
                  jods: formatSize(sizes.store),
                  zustand: formatSize(others.zustand.size),
                  redux: formatSize(others["@reduxjs/toolkit"].size),
                  signals: formatSize(others["@preact/signals-core"].size),
                },
                {
                  feature: (
                    <Translate
                      id="homepage.comparison.feature.framework_dependency"
                      description="Framework row in the comparison table"
                    >
                      🔗 Framework
                    </Translate>
                  ),
                  jods: (
                    <Translate
                      id="homepage.comparison.jods.framework"
                      description="Framework value for jods"
                    >
                      None needed. Hooks for React and Preact.
                    </Translate>
                  ),
                  zustand: (
                    <Translate
                      id="homepage.comparison.zustand.framework"
                      description="Framework value for Zustand"
                    >
                      None needed. Hook for React.
                    </Translate>
                  ),
                  redux: (
                    <Translate
                      id="homepage.comparison.redux.framework"
                      description="Framework value for Redux Toolkit"
                    >
                      None needed. Hooks for React in react-redux.
                    </Translate>
                  ),
                  signals: (
                    <Translate
                      id="homepage.comparison.signals.framework"
                      description="Framework value for Preact Signals"
                    >
                      None needed. Packages for Preact and React.
                    </Translate>
                  ),
                },
                {
                  feature: (
                    <Translate
                      id="homepage.comparison.feature.state_access"
                      description="Reading state row in the comparison table"
                    >
                      🔑 Read state
                    </Translate>
                  ),
                  jods: <code>store.count</code>,
                  zustand: (
                    <Translate
                      id="homepage.comparison.zustand.state_access"
                      description="How to read state in Zustand"
                    >
                      getState(), or a hook with a selector
                    </Translate>
                  ),
                  redux: (
                    <Translate
                      id="homepage.comparison.redux.state_access"
                      description="How to read state in Redux Toolkit"
                    >
                      getState(), or a hook with a selector
                    </Translate>
                  ),
                  signals: <code>count.value</code>,
                },
                {
                  feature: (
                    <Translate
                      id="homepage.comparison.feature.direct_mutations"
                      description="Changing state row in the comparison table"
                    >
                      ✏️ Change state
                    </Translate>
                  ),
                  jods: <code>store.count++</code>,
                  zustand: <code>{"set({ count: 1 })"}</code>,
                  redux: (
                    <Translate
                      id="homepage.comparison.redux.direct_mutations"
                      description="How to change state in Redux Toolkit"
                    >
                      state.count++ in a reducer, run by dispatch()
                    </Translate>
                  ),
                  signals: <code>count.value++</code>,
                },
                {
                  feature: (
                    <Translate
                      id="homepage.comparison.feature.computed_values"
                      description="Computed values row in the comparison table"
                    >
                      🧮 Computed values
                    </Translate>
                  ),
                  jods: <Yes>✅ computed()</Yes>,
                  zustand: (
                    <Other>
                      <Translate
                        id="homepage.comparison.zustand.computed"
                        description="Computed values in Zustand"
                      >
                        With a selector you write
                      </Translate>
                    </Other>
                  ),
                  redux: <Yes>✅ createSelector()</Yes>,
                  signals: <Yes>✅ computed()</Yes>,
                },
                {
                  feature: (
                    <Translate
                      id="homepage.comparison.feature.json_snapshots"
                      description="Snapshot row in the comparison table"
                    >
                      📸 Plain data
                    </Translate>
                  ),
                  jods: <Yes>✅ json(store)</Yes>,
                  zustand: <Yes>✅ getState()</Yes>,
                  redux: <Yes>✅ getState()</Yes>,
                  signals: (
                    <Translate
                      id="homepage.comparison.signals.snapshot"
                      description="Plain state in Preact Signals"
                    >
                      Per signal: toJSON()
                    </Translate>
                  ),
                },
                {
                  feature: (
                    <Translate
                      id="homepage.comparison.feature.built_in_diff"
                      description="Diff row in the comparison table"
                    >
                      🔄 Diff of two copies
                    </Translate>
                  ),
                  jods: <Yes>✅ diff()</Yes>,
                  zustand: <NotIncluded />,
                  redux: <NotIncluded />,
                  signals: <NotIncluded />,
                },
                {
                  feature: (
                    <Translate
                      id="homepage.comparison.feature.time_travel_debugging"
                      description="Time travel row in the comparison table"
                    >
                      ⏮️ Time travel
                    </Translate>
                  ),
                  jods: <Yes>✅ jods/history</Yes>,
                  zustand: (
                    <Yes>
                      <Translate
                        id="homepage.comparison.zustand.time_travel"
                        description="Time travel in Zustand"
                      >
                        ✅ With devtools and the Redux DevTools extension
                      </Translate>
                    </Yes>
                  ),
                  redux: (
                    <Yes>
                      <Translate
                        id="homepage.comparison.redux.time_travel"
                        description="Time travel in Redux Toolkit"
                      >
                        ✅ With the Redux DevTools extension
                      </Translate>
                    </Yes>
                  ),
                  signals: <NotIncluded />,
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

        <p className={styles.note}>
          <Translate
            id="homepage.comparison.note"
            description="Under the comparison table: why jods is bigger or smaller, and the versions measured"
            values={{
              configureStore: formatSize(others["@reduxjs/toolkit"].alone),
              jods: sizes.version,
              zustand: others.zustand.version,
              redux: others["@reduxjs/toolkit"].version,
              signals: others["@preact/signals-core"].version,
            }}
          >
            {
              "jods is bigger than Zustand and Preact Signals, and smaller than Redux Toolkit as it is usually used. Its store follows every change inside nested objects and arrays, and that takes code. Sizes are for what you import to make a store the usual way, without React or Preact. For Redux Toolkit that is configureStore + createSlice; configureStore alone is {configureStore}, smaller than jods. Measured: jods {jods}, Zustand {zustand}, Redux Toolkit {redux}, Preact Signals {signals}."
            }
          </Translate>
        </p>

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
