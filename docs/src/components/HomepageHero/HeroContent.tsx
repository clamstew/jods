import React, { useCallback, useState } from "react";
import Link from "@docusaurus/Link";
import Translate from "@docusaurus/Translate";
import styles from "./HeroContent.module.css";

function scrollToWebComponents(e: React.MouseEvent<HTMLAnchorElement>) {
  const target = document.getElementById("web-components");
  if (target) {
    e.preventDefault();
    const header = document.querySelector(".navbar") as HTMLElement | null;
    const headerHeight = header ? header.offsetHeight : 60;
    const top =
      target.getBoundingClientRect().top + window.pageYOffset - headerHeight;
    window.scrollTo({ top, behavior: "smooth" });
  }
}

function copyWithFallback(text: string): boolean {
  const ta = document.createElement("textarea");
  ta.value = text;
  ta.setAttribute("readonly", "");
  ta.style.position = "fixed";
  ta.style.opacity = "0";
  document.body.appendChild(ta);
  ta.select();
  let ok = false;
  try {
    ok = document.execCommand("copy");
  } catch {
    ok = false;
  }
  document.body.removeChild(ta);
  return ok;
}

export default function HeroContent(): React.ReactElement {
  const [copyState, setCopyState] = useState<"idle" | "copied" | "failed">(
    "idle"
  );

  const copyInstall = useCallback(async () => {
    const text = "npm i jods";
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
        setCopyState("copied");
      } else {
        setCopyState(copyWithFallback(text) ? "copied" : "failed");
      }
    } catch {
      setCopyState(copyWithFallback(text) ? "copied" : "failed");
    }
    window.setTimeout(() => setCopyState("idle"), 2000);
  }, []);

  const copyLabel =
    copyState === "copied" ? (
      <Translate id="homepage.hero.install.copied" description="Install copy success">
        Copied!
      </Translate>
    ) : copyState === "failed" ? (
      <Translate id="homepage.hero.install.failed" description="Install copy failure">
        Failed
      </Translate>
    ) : (
      <Translate id="homepage.hero.install.copy" description="Install copy button">
        Copy
      </Translate>
    );

  return (
    <div className={styles.heroCopy}>
      <p className={styles.eyebrow}>
        <span aria-hidden="true">✨</span>
        <Translate id="homepage.hero.subtitle" description="Eyebrow: JSON Dynamics System">
          JSON Dynamics System
        </Translate>
        <span aria-hidden="true">🔄</span>
      </p>

      <h1 id="hero-title" className={styles.heroLogo}>
        <span className={styles.brace}>{"{"}</span> jods{" "}
        <span className={styles.brace}>{"}"}</span>
      </h1>

      <p className={styles.tagline}>
        <Translate id="homepage.hero.tagline" description="Hero tagline pill">
          Brings JSON to life
        </Translate>
      </p>

      <ul className={styles.chips} aria-label="Highlights">
        <li>
          <Translate id="homepage.hero.feature.minimal" description="Minimal chip">
            🌱 Minimal
          </Translate>
        </li>
        <li>
          <Translate id="homepage.hero.feature.typesafe" description="Typesafe chip">
            🔍 Typesafe
          </Translate>
        </li>
        <li>
          <Translate
            id="homepage.hero.feature.fast"
            description="Fast chip"
          >
            ⚡ Fast
          </Translate>
        </li>
      </ul>

      <div className={styles.cta}>
        <Link to="/examples" className={`${styles.btn} ${styles.btnPrimary}`}>
          <Translate id="homepage.hero.button.getStarted" description="Get started CTA">
            Get Started
          </Translate>
        </Link>
        <a
          href="#web-components"
          className={`${styles.btn} ${styles.btnRemix}`}
          onClick={scrollToWebComponents}
        >
          <Translate
            id="homepage.hero.button.webComponents"
            description="Web Components CTA"
          >
            🧱 Web Components
          </Translate>
        </a>
      </div>

      <div className={styles.install}>
        <code>
          <span className={styles.installPrompt} aria-hidden="true">
            $
          </span>{" "}
          npm i jods
        </code>
        <button
          type="button"
          className={`${styles.installCopy} ${
            copyState === "copied"
              ? styles.isCopied
              : copyState === "failed"
                ? styles.isFailed
                : ""
          }`}
          onClick={copyInstall}
          aria-label="Copy install command: npm i jods"
        >
          <svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true">
            <rect
              x="9"
              y="9"
              width="11"
              height="11"
              rx="2"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
            />
            <path
              d="M5 15V5a2 2 0 0 1 2-2h10"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
            />
          </svg>
          <span>{copyLabel}</span>
        </button>
      </div>
    </div>
  );
}