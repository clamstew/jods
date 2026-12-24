import React from "react";
import Link from "@docusaurus/Link";
import Translate from "@docusaurus/Translate";
import styles from "./FeatureHighlights.module.css";

interface FeatureProps {
  icon: string;
  title: React.ReactNode;
  link: string;
  children: React.ReactNode;
}

function Feature({ icon, title, link, children }: FeatureProps): React.ReactElement {
  return (
    <Link to={link} className={styles.card}>
      <span className={styles.icon} aria-hidden="true">
        {icon}
      </span>
      <h4>{title}</h4>
      <p>{children}</p>
    </Link>
  );
}

/** What the two sections above do not show: components first, then the store. */
export default function FeatureHighlights(): React.ReactElement {
  return (
    <section id="features" className={styles.section} aria-labelledby="features-title" data-testid="jods-features-section">
      <div className="container">
        <h2 id="features-title" className="section-title">
          <Translate id="homepage.features.title" description="Title above the feature cards">
            When you need more
          </Translate>
        </h2>

        <h3 className={styles.category}>
          <Translate id="homepage.features.components" description="Title above the cards about components">
            In your components
          </Translate>
        </h3>
        <div className={styles.grid}>
          <Feature
            icon="📥"
            link="/guides/web-components#props"
            title={
              <Translate id="homepage.features.props.title" description="Feature card: props">
                Props
              </Translate>
            }
          >
            <Translate id="homepage.features.props.text" description="Feature card: props, text">
              List the inputs and their defaults. Pass text, objects, lists and functions.
            </Translate>
          </Feature>
          <Feature
            icon="📋"
            link="/guides/web-components#lists-and-inputs"
            title={
              <Translate id="homepage.features.lists.title" description="Feature card: lists">
                Lists
              </Translate>
            }
          >
            <Translate id="homepage.features.lists.text" description="Feature card: lists, text">
              Write a list with map(). With a key, each row keeps its elements when the order changes.
            </Translate>
          </Feature>
          <Feature
            icon="🎨"
            link="/guides/web-components#styling"
            title={
              <Translate id="homepage.features.styling.title" description="Feature card: styling">
                Styling
              </Translate>
            }
          >
            <Translate id="homepage.features.styling.text" description="Feature card: styling, text">
              Use the CSS of your page, or keep styles inside with Shadow DOM.
            </Translate>
          </Feature>
        </div>

        <h3 className={styles.category}>
          <Translate id="homepage.features.store" description="Title above the cards about the store">
            In your store
          </Translate>
        </h3>
        <div className={styles.grid}>
          <Feature
            icon="🧠"
            link="/api-reference#-computedfn"
            title={
              <Translate id="homepage.features.computed.title" description="Feature card: computed values">
                Computed values
              </Translate>
            }
          >
            <Translate id="homepage.features.computed.text" description="Feature card: computed values, text">
              Work out one value from others. It updates when they change.
            </Translate>
          </Feature>
          <Feature
            icon="📸"
            link="/api-reference#-jsonstore"
            title={
              <Translate id="homepage.features.snapshots.title" description="Feature card: JSON snapshots">
                JSON snapshots
              </Translate>
            }
          >
            <Translate id="homepage.features.snapshots.text" description="Feature card: JSON snapshots, text">
              json(store) gives a plain copy to save, send or log.
            </Translate>
          </Feature>
          <Feature
            icon="🕰️"
            link="/time-travel-debugging"
            title={
              <Translate id="homepage.features.history.title" description="Feature card: history">
                Undo and time travel
              </Translate>
            }
          >
            <Translate id="homepage.features.history.text" description="Feature card: history, text">
              Record the changes of a store, and go back and forward through them.
            </Translate>
          </Feature>
        </div>
      </div>
    </section>
  );
}
