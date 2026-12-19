import React, { useState } from "react";
import CodeBlock from "@theme/CodeBlock";
import Translate from "@docusaurus/Translate";
import styles from "./FrameworkShowcase.module.css";
import featureStyles from "./FeatureHighlights.module.css";
import useIsBrowser from "@docusaurus/useIsBrowser";
import { translate } from "@docusaurus/Translate";
import {
  preactCodeSample,
  reactCodeSample,
  remixCodeSample,
} from "./FrameworkShowcaseCodeSamples";
import { ReactLogo, PreactLogo, RemixLogo } from "./FrameworkLogos";

export default function FrameworkShowcase(): React.ReactElement {
  const [activeFramework, setActiveFramework] = useState("react");
  const isBrowser = useIsBrowser();

  const frameworkLogos = {
    react: ReactLogo,
    preact: PreactLogo,
    remix: RemixLogo,
  };

  // Get translations for code examples
  const counterReact = translate({
    id: "homepage.frameworks.react.code.counter",
    message: "counter",
    description: "French translation for counter in React example",
  });

  const countReact = translate({
    id: "homepage.frameworks.react.code.count",
    message: "Count",
    description: "French translation for Count in React example",
  });

  const counterPreact = translate({
    id: "homepage.frameworks.preact.code.counter",
    message: "counter",
    description: "French translation for counter in Preact example",
  });

  const countPreact = translate({
    id: "homepage.frameworks.preact.code.count",
    message: "Count",
    description: "French translation for Count in Preact example",
  });

  // Get translation for property name
  const countProperty = translate({
    id: "homepage.frameworks.code.property.count",
    message: "count",
    description: "Translation for the count property name in the store object",
  });

  const frameworks = {
    react: {
      title: (
        <Translate
          id="homepage.frameworks.react.title"
          description="React framework title"
        >
          React
        </Translate>
      ),
      description: (
        <Translate
          id="homepage.frameworks.react.description"
          description="React framework description"
        >
          Seamless integration with React's component lifecycle
        </Translate>
      ),
      code: reactCodeSample(counterReact, countProperty, countReact),
    },
    preact: {
      title: (
        <Translate
          id="homepage.frameworks.preact.title"
          description="Preact framework title"
        >
          Preact
        </Translate>
      ),
      description: (
        <Translate
          id="homepage.frameworks.preact.description"
          description="Preact framework description"
        >
          Lightweight integration for Preact applications
        </Translate>
      ),
      code: preactCodeSample(counterPreact, countProperty, countPreact),
    },
    remix: {
      title: (
        <Translate
          id="homepage.frameworks.remix.title"
          description="Remix framework title"
        >
          Remix
        </Translate>
      ),
      description: (
        <Translate
          id="homepage.frameworks.remix.description"
          description="Remix framework description"
        >
          Specialized integration for Remix applications
        </Translate>
      ),
      code: remixCodeSample(counterPreact, countProperty),
    },
  };

  return (
    <>
      <section
        className={`${featureStyles.featuresContainer} ${styles.frameworkSection}`}
        id="framework-showcase"
        data-testid="jods-framework-section"
      >
        <div className="container">
          <h2 className="section-title">
            <span aria-hidden="true">🔌</span>{" "}
            <Translate id="homepage.frameworks.title.prefix">
              {"Works with your "}
            </Translate>
            <span className={featureStyles.accentText}>
              <Translate id="homepage.frameworks.title.gradient">
                {"favorite frameworks 🧩"}
              </Translate>
            </span>
          </h2>
          <p className={styles.sectionLead}>
            <Translate
              id="homepage.frameworks.description"
              description="Framework showcase section description"
            >
              Seamlessly integrate jods with React, Preact, and Remix using
              dedicated adapters
            </Translate>
          </p>

          <div className={styles.frameworkTabsContainer}>
            <div
              className={styles.frameworkTabs}
              role="tablist"
              aria-label="Frameworks"
            >
              {Object.entries(frameworks).map(([key, framework]) => {
                const isActive = activeFramework === key;
                const Logo = frameworkLogos[key as keyof typeof frameworkLogos];

                return (
                  <button
                    key={key}
                    type="button"
                    role="tab"
                    id={`fwtab-${key}`}
                    aria-controls={`fwpanel-${key}`}
                    aria-selected={isActive}
                    tabIndex={isActive ? 0 : -1}
                    className={`${styles.frameworkTab} ${
                      isActive ? styles.frameworkTabActive : ""
                    }`}
                    onClick={() => setActiveFramework(key)}
                  >
                    <span className={styles.frameworkTabLogo} aria-hidden="true">
                      <Logo />
                    </span>
                    <span className={styles.frameworkTitle}>
                      {framework.title}
                    </span>
                    <span className={styles.frameworkDescription}>
                      {framework.description}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <div
            className={styles.codeContainerWrapper}
            role="tabpanel"
            id={`fwpanel-${activeFramework}`}
            aria-labelledby={`fwtab-${activeFramework}`}
          >
            <div className={styles.codeContainer}>
              {isBrowser && (
                <span className={styles.frameworkBadge}>
                  {frameworks[activeFramework].title}
                </span>
              )}
              <CodeBlock language="jsx" className="w-100">
                {frameworks[activeFramework].code}
              </CodeBlock>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}