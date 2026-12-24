import React, { useRef, useState } from "react";
import Link from "@docusaurus/Link";
import Translate, { translate } from "@docusaurus/Translate";
import CodeCard from "./CodeCard";
import { PreactLogo, ReactLogo, ReactRouterLogo, RemixLogo } from "./FrameworkLogos";
import { oneByOne, samples } from "./FrameworkShowcaseCodeSamples";
import styles from "./FrameworkShowcase.module.css";

const FRAMEWORKS = [
  { id: "react", name: "React", Logo: ReactLogo, guide: "/guides/framework-integrations#react-integration" },
  { id: "preact", name: "Preact", Logo: PreactLogo, guide: "/guides/framework-integrations#preact-integration" },
  { id: "remix", name: "Remix", Logo: RemixLogo, guide: "/remix" },
  { id: "reactRouter", name: "React Router", Logo: ReactRouterLogo, guide: "/react-router" },
] as const;

export default function FrameworkShowcase(): React.ReactElement {
  const [active, setActive] = useState(0);
  const tabs = useRef<Array<HTMLButtonElement | null>>([]);
  const { id, name, guide } = FRAMEWORKS[active];

  function onKeyDown(event: React.KeyboardEvent) {
    const last = FRAMEWORKS.length - 1;
    const next = {
      ArrowRight: active === last ? 0 : active + 1,
      ArrowLeft: active === 0 ? last : active - 1,
      Home: 0,
      End: last,
    }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    setActive(next);
    tabs.current[next]?.focus();
  }

  return (
    <section
      id="framework-showcase"
      className={styles.section}
      aria-labelledby="framework-title"
      data-testid="jods-framework-section"
    >
      <div className="container">
        <h2 id="framework-title" className={styles.title}>
          <Translate id="homepage.frameworks.title" description="Title of the frameworks section">
            Already have an app?
          </Translate>
        </h2>
        <p className={styles.lead}>
          <Translate id="homepage.frameworks.lead" description="Line under the frameworks title">
            Use only the store, and move over step by step.
          </Translate>
        </p>

        <div className={styles.steps}>
          <div className={styles.step}>
            <h3>
              <span className={styles.number}>1</span>
              <Translate id="homepage.frameworks.store.title" description="Step 1 of moving an app to jods">
                Put your state in a store
              </Translate>
            </h3>
            <p>
              <Translate id="homepage.frameworks.store.text" description="Step 1, text">
                Your components stay as they are, and read it with one hook.
              </Translate>
            </p>
            <div
              className={styles.tabs}
              role="tablist"
              aria-label={translate({ id: "homepage.frameworks.tabs", message: "Framework", description: "Name of the framework tabs, for screen readers" })}
              onKeyDown={onKeyDown}
            >
              {FRAMEWORKS.map((framework, index) => (
                <button
                  key={framework.id}
                  type="button"
                  role="tab"
                  id={`fwtab-${framework.id}`}
                  aria-controls="fwpanel"
                  aria-selected={index === active}
                  tabIndex={index === active ? 0 : -1}
                  ref={(button) => {
                    tabs.current[index] = button;
                  }}
                  onClick={() => setActive(index)}
                >
                  <span className={styles.logo} aria-hidden="true">
                    <framework.Logo />
                  </span>
                  {framework.name}
                </button>
              ))}
            </div>
            <div role="tabpanel" id="fwpanel" aria-labelledby={`fwtab-${id}`}>
              <CodeCard {...samples[id]} language="jsx" />
              <Link className={styles.guide} to={guide}>
                <Translate id="homepage.frameworks.guide" description="Link to the guide of the chosen framework" values={{ name }}>
                  {"{name} guide"}
                </Translate>
              </Link>
            </div>
          </div>

          <div className={styles.step}>
            <h3>
              <span className={styles.number}>2</span>
              <Translate id="homepage.frameworks.element.title" description="Step 2 of moving an app to jods">
                Replace one component at a time
              </Translate>
            </h3>
            <p>
              <Translate id="homepage.frameworks.element.text" description="Step 2, text">
                A custom element is a normal tag in your framework. Let it import the same store, and old and new stay in step.
              </Translate>
            </p>
            <CodeCard file="sidebar.jsx" language="jsx" code={oneByOne} />
            <p className={styles.note}>
              <Translate id="homepage.frameworks.element.here" description="Under the step 2 example. This page is a React app with two counters">
                This page is a React app, and the two counters above run in it.
              </Translate>{" "}
              <Translate
                id="homepage.frameworks.element.server"
                description="Note for apps with server rendering"
                values={{ code: <span className={styles.code}>{'useEffect(() => { import("./my-counter.js") }, [])'}</span> }}
              >
                {"Does a server render your pages? Then load the element in the browser: {code}"}
              </Translate>
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}
