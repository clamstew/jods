import React, { useEffect, useState } from "react";
import Link from "@docusaurus/Link";
import Translate, { translate } from "@docusaurus/Translate";
import useDocusaurusContext from "@docusaurus/useDocusaurusContext";
import { sizes, useFormatSize } from "../../sizes";
import styles from "./HeroContent.module.css";

const INSTALL = "npm i jods";

async function copy(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

interface Props {
  announce: (text: string) => void;
}

export default function HeroContent({ announce }: Props): React.ReactElement {
  const formatSize = useFormatSize();
  const version = String(useDocusaurusContext().siteConfig.customFields?.jodsVersion ?? "");
  const labels = {
    idle: translate({ id: "homepage.hero.install.copy", message: "Copy", description: "Install copy button" }),
    copied: translate({ id: "homepage.hero.install.copied", message: "Copied!", description: "Install copy success" }),
    failed: translate({ id: "homepage.hero.install.failed", message: "Failed", description: "Install copy failure" }),
  };
  const [copyState, setCopyState] = useState<keyof typeof labels>("idle");

  useEffect(() => {
    if (copyState === "idle") return undefined;
    const timer = setTimeout(() => setCopyState("idle"), 2000);
    return () => clearTimeout(timer);
  }, [copyState]);

  async function copyInstall() {
    const result = (await copy(INSTALL)) ? "copied" : "failed";
    setCopyState(result);
    announce(labels[result]);
  }

  return (
    <div className={styles.copy}>
      <div className={styles.badges}>
        <Link
          to="/upgrading"
          className={`${styles.celebrate} ${styles.versionBadge}`}
          aria-label={translate(
            {
              id: "homepage.hero.version.ariaLabel",
              message: "jods {version}: what's new and how to upgrade",
              description: "Accessible label for the hero version badge linking to the upgrade guide",
            },
            { version }
          )}
        >
          <span aria-hidden="true">🎉</span> jods@{version}
        </Link>
        <a href="#agents" className={`${styles.celebrate} ${styles.agentBadge}`}>
          <span aria-hidden="true">🤖</span>{" "}<Translate id="homepage.hero.agents" description="Homepage agents: badge">Built for agents</Translate>
        </a>
      </div>
      <h1 id="hero-title" className={styles.title}>
        <Translate id="homepage.hero.title.change" description="Homepage headline, first sentence">
          Native Web Components.
        </Translate>{" "}
        <span className={styles.follows}>
          <Translate id="homepage.hero.title.follows" description="Homepage headline, second sentence">
            A real shared store.
          </Translate>
        </span>
      </h1>
      <p className={styles.lead}>
        <Translate id="homepage.hero.lead" description="Line under the homepage headline">
          A JavaScript framework for you and your coding agents. Build Web Components on a shared JSON store that also works from React and Preact.
        </Translate>
      </p>

      <div className={styles.links}>
        <Link to="/intro" className={`${styles.button} ${styles.primary}`}>
          <Translate id="homepage.hero.button.getStarted" description="Get started button in the homepage header">
            Get started
          </Translate>
        </Link>
        <a href="#web-components" className={`${styles.button} ${styles.second}`}>
          <Translate id="homepage.hero.button.webComponents" description="Button to the Web Components part of the homepage">
            Web Components
          </Translate>
        </a>
      </div>

      <div className={styles.install}>
        <span className={styles.command}>
          <span className={styles.prompt} aria-hidden="true">
            $
          </span>{" "}
          {INSTALL}
        </span>
        <button type="button" onClick={copyInstall} aria-label={`${labels[copyState]} ${INSTALL}`}>
          {labels[copyState]}
        </button>
      </div>
      <p className={styles.facts}>
        <Translate id="homepage.hero.facts" description="Size, dependencies and license, under the install command" values={{ size: formatSize(sizes.store) }}>
          {"The store is {size} gzipped. No dependencies. MIT."}
        </Translate>
      </p>
    </div>
  );
}
