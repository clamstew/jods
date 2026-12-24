import React, { useState } from "react";
import Translate from "@docusaurus/Translate";
import Link from "@docusaurus/Link";
import styles from "./RemixIntegration.module.css";
import CodeBlock from "@theme/CodeBlock";

interface FeatureProps {
  icon: React.ReactNode;
  title: string | React.ReactNode;
  description: string | React.ReactNode;
  onFeatureClick: () => void;
  isActive: boolean;
}

const highlightRanges = {
  model: {
    sync: [8, 18],
    reactivity: [0, 0],
    zod: [3, 11],
    backend: [0, 0],
    model: [13, 18],
  },
  component: {
    sync: [5, 6],
    reactivity: [12, 17],
    zod: [0, 0],
    backend: [0, 0],
    model: [2, 2],
  },
};

function Feature({
  icon,
  title,
  description,
  onFeatureClick,
  isActive,
}: FeatureProps) {
  return (
    <button
      type="button"
      className={`${styles.featureItem} ${isActive ? styles.activeFeature : ""}`}
      onClick={onFeatureClick}
    >
      <div className={styles.featureIcon}>{icon}</div>
      <div className={styles.featureContent}>
        <strong>{title}</strong>
        <span>{description}</span>
      </div>
    </button>
  );
}

export default function RemixIntegration(): React.ReactElement {
  const [activeTab, setActiveTab] = useState<"model" | "component">("model");
  const [activeFeature, setActiveFeature] = useState<string | null>(null);

  const handleFeatureClick = (feature: string) => {
    setActiveFeature(activeFeature === feature ? null : feature);
  };

  const getLineHighlightString = () => {
    if (!activeFeature) return "";
    const range =
      highlightRanges[activeTab][
        activeFeature as keyof (typeof highlightRanges)["model"]
      ];
    if (!range || range[0] === 0) return "";
    return range[0] === range[1]
      ? `{${range[0]}}`
      : `{${range[0]}-${range[1]}}`;
  };

  const modelCode = `// todos.jods.ts
import { defineStore } from "jods/remix";
import { j } from "jods/zod";

// Define schema with Zod
const todoSchema = j.object({
  id: j.string(),
  title: j.string().min(1),
  completed: j.boolean().default(false)
});

export const todos = defineStore({
  name: "todos",
  schema: j.object({
    items: j.array(todoSchema)
  }),
  defaults: {
    items: []
  }
});`;

  const componentCode = `// app/routes/todos.tsx
import { useJods } from "jods/remix";
import { todos } from "~/stores/todos.jods";

export default function Todos() {
  const { stores } = useJods(todos);

  return (
    <div>
      <h1>Todos ({stores.items.length})</h1>

      <button onClick={() => stores.items.push({
        id: crypto.randomUUID(),
        title: "New todo",
        completed: false
      })}>
        Add
      </button>

      <ul>
        {stores.items.map(todo => (
          <li key={todo.id}>
            {todo.title}
            {todo.completed ? " ✓" : ""}
          </li>
        ))}
      </ul>
    </div>
  );
}`;

  const lineHighlight = getLineHighlightString();

  return (
    <section
      id="remix-integration"
      className={styles.section}
      data-testid="jods-remix-section"
    >
      <div className="container">
        <div className={styles.panel}>
          <header className={styles.head}>
            <h2 id="remix-title" className={styles.title}>
              <span aria-hidden="true">💿</span>{" "}
              <span className={styles.titleAccent}>
                <Translate
                  id="homepage.remix.title.full"
                  description="Remix integration section title"
                >
                  Remix State, Reimagined
                </Translate>
              </span>
            </h2>
            <p className={styles.sub}>
              <span className={styles.pill}>
                <span aria-hidden="true">💎</span>{" "}
                <Translate
                  id="homepage.remix.subtitle.modern"
                  description="Modern data layer subtitle for Remix integration"
                >
                  Modern Data Layer
                </Translate>
              </span>{" "}
              <Translate
                id="homepage.remix.subtitle.for_remix"
                description="For Remix subtitle"
              >
                for Remix:
              </Translate>
            </p>
            <p className={styles.sub2}>
              <Translate
                id="homepage.remix.subtitle.description"
                description="Description in subtitle for Remix integration"
              >
                reactive, type-safe, and persistence-ready
              </Translate>
            </p>
          </header>

          <div className={styles.grid}>
            <ul className={styles.points}>
              <li>
                <Feature
                  icon={<span aria-hidden="true">🔮</span>}
                  title={
                    <Translate
                      id="homepage.remix.features.sync.title"
                      description="First Remix feature title"
                    >
                      Shares one store
                    </Translate>
                  }
                  description={
                    <Translate
                      id="homepage.remix.features.sync.description"
                      description="First Remix feature description"
                    >
                      Every component reads the same reactive state
                    </Translate>
                  }
                  onFeatureClick={() => handleFeatureClick("sync")}
                  isActive={activeFeature === "sync"}
                />
              </li>
              <li>
                <Feature
                  icon={<span aria-hidden="true">🔄</span>}
                  title={
                    <Translate
                      id="homepage.remix.features.reactivity.title"
                      description="Reactivity feature title in Remix integration"
                    >
                      Provides true reactivity
                    </Translate>
                  }
                  description={
                    <Translate
                      id="homepage.remix.features.reactivity.description"
                      description="Reactivity feature description in Remix integration"
                    >
                      For optimistic UI updates
                    </Translate>
                  }
                  onFeatureClick={() => handleFeatureClick("reactivity")}
                  isActive={activeFeature === "reactivity"}
                />
              </li>
              <li>
                <Feature
                  icon={<span aria-hidden="true">📝</span>}
                  title={
                    <Translate
                      id="homepage.remix.features.zod.title"
                      description="Zod feature title in Remix integration"
                    >
                      Uses Zod schemas
                    </Translate>
                  }
                  description={
                    <Translate
                      id="homepage.remix.features.zod.description"
                      description="Zod feature description in Remix integration"
                    >
                      For runtime type validation and great DX
                    </Translate>
                  }
                  onFeatureClick={() => handleFeatureClick("zod")}
                  isActive={activeFeature === "zod"}
                />
              </li>
              <li>
                <Feature
                  icon={<span aria-hidden="true">🔧</span>}
                  title={
                    <Translate
                      id="homepage.remix.features.backend.title"
                      description="Backend feature title in Remix integration"
                    >
                      Works with any backend
                    </Translate>
                  }
                  description={
                    <Translate
                      id="homepage.remix.features.backend.description"
                      description="Backend feature description in Remix integration"
                    >
                      (Prisma, MongoDB, SQLite, etc.)
                    </Translate>
                  }
                  onFeatureClick={() => handleFeatureClick("backend")}
                  isActive={activeFeature === "backend"}
                />
              </li>
              <li>
                <Feature
                  icon={<span aria-hidden="true">🧩</span>}
                  title={
                    <Translate
                      id="homepage.remix.features.model.title"
                      description="Model feature title in Remix integration"
                    >
                      Offers a consistent model
                    </Translate>
                  }
                  description={
                    <Translate
                      id="homepage.remix.features.model.description"
                      description="Model feature description in Remix integration"
                    >
                      Based pattern across your entire application
                    </Translate>
                  }
                  onFeatureClick={() => handleFeatureClick("model")}
                  isActive={activeFeature === "model"}
                />
              </li>
            </ul>

            <div className={styles.codeWrap}>
              <div
                className={styles.tabs}
                role="tablist"
                aria-label="Remix code samples"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === "model"}
                  className={`${styles.tab} ${
                    activeTab === "model" ? styles.activeTab : ""
                  }`}
                  onClick={() => {
                    setActiveTab("model");
                    setActiveFeature(null);
                  }}
                >
                  <span aria-hidden="true">🐿️</span>{" "}
                  <span className={styles.tabTextDesktop}>
                    <Translate
                      id="homepage.remix.tabs.model"
                      description="Model tab label in Remix integration"
                    >
                      1. jods: Define Model
                    </Translate>
                  </span>
                  <span className={styles.tabTextMobile}>
                    <Translate
                      id="homepage.remix.tabs.model_short"
                      description="Short label for Model tab on mobile"
                    >
                      1. Model
                    </Translate>
                  </span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === "component"}
                  className={`${styles.tab} ${
                    activeTab === "component" ? styles.activeTab : ""
                  }`}
                  onClick={() => {
                    setActiveTab("component");
                    setActiveFeature(null);
                  }}
                >
                  <span aria-hidden="true">🦆</span>{" "}
                  <span className={styles.tabTextDesktop}>
                    <Translate
                      id="homepage.remix.tabs.component"
                      description="Component tab label in Remix integration"
                    >
                      2. jods: Use Component
                    </Translate>
                  </span>
                  <span className={styles.tabTextMobile}>
                    <Translate
                      id="homepage.remix.tabs.component_short"
                      description="Short label for Component tab on mobile"
                    >
                      2. Component
                    </Translate>
                  </span>
                </button>
              </div>

              <div className={styles.codePanels}>
                <div
                  role="tabpanel"
                  hidden={activeTab !== "model"}
                  className={styles.codePanel}
                >
                  <CodeBlock
                    language="typescript"
                    metastring={activeTab === "model" ? lineHighlight : undefined}
                  >
                    {modelCode}
                  </CodeBlock>
                </div>
                <div
                  role="tabpanel"
                  hidden={activeTab !== "component"}
                  className={styles.codePanel}
                >
                  <CodeBlock
                    language="tsx"
                    metastring={
                      activeTab === "component" ? lineHighlight : undefined
                    }
                  >
                    {componentCode}
                  </CodeBlock>
                </div>
              </div>
            </div>
          </div>

          <div className={styles.cta}>
            <Link className={styles.primaryBtn} to="/remix">
              <span aria-hidden="true">💿</span>{" "}
              <span className={styles.buttonTextDesktop}>
                <Translate
                  id="homepage.remix.footer.button.explore"
                  description="Text for the Explore Remix Integration button"
                >
                  Explore Remix Integration
                </Translate>
              </span>
              <span className={styles.buttonTextMobile}>
                <Translate
                  id="homepage.remix.footer.button.explore_short"
                  description="Short text for the Explore Remix Integration button on mobile"
                >
                  Remix Guide
                </Translate>
              </span>
            </Link>
            <a
              href="https://rubyonrails.org/doctrine"
              target="_blank"
              rel="noopener noreferrer"
              className={styles.secondaryBtn}
            >
              <span aria-hidden="true">💎</span>{" "}
              <span className={styles.buttonTextDesktop}>
                <Translate
                  id="homepage.remix.footer.button.active_record"
                  description="Text for the Learn About Active Record button"
                >
                  Learn About Active Record
                </Translate>
              </span>
              <span className={styles.buttonTextMobile}>
                <Translate
                  id="homepage.remix.footer.button.active_record_short"
                  description="Short text for the Learn About Active Record button on mobile"
                >
                  Active Record
                </Translate>
              </span>
            </a>
          </div>
        </div>
      </div>
    </section>
  );
}