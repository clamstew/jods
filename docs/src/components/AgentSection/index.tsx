import React from "react";
import Link from "@docusaurus/Link";
import Translate from "@docusaurus/Translate";
import CodeCard from "../CodeCard";
import features from "../FeatureHighlights.module.css";
import styles from "./styles.module.css";

const STORE_CODE = `import { store } from "jods";

const counter = store({ count: 0 });
counter.count++;`;

const REPO = "https://github.com/clamstew/jods/blob/main";

export default function AgentSection(): React.ReactElement {
  return (
    <section id="agents" className={`${features.section} ${styles.section}`} aria-labelledby="agents-title" data-testid="jods-agents-section">
      <div className="container">
        <h2 id="agents-title" className={`section-title ${styles.title}`}>
          <span aria-hidden="true">🤖</span> <Translate id="homepage.agents.title" description="Homepage agents: title">A framework your coding agent gets right</Translate>
        </h2>
        <p className={styles.intro}>
          <Translate id="homepage.agents.intro" description="Homepage agents: intro" values={{ h: <code>jods/h</code> }}>{"Jods gives coding agents short docs, clear types and tools to check their work. For new components, agents should start with {h}."}</Translate>
        </p>
        <div className={`${features.grid} ${styles.grid}`}>
          <div className={`${features.card} ${styles.card}`}>
            <span className={features.icon} aria-hidden="true">📦</span>
            <h3><Translate id="homepage.agents.writes.title" description="Homepage agents: writes.title">Write state directly</Translate></h3>
            <p><Translate id="homepage.agents.writes.text" description="Homepage agents: writes.text" values={{ write: <code>{"counter.count++"}</code>, value: <code>.value</code> }}>{"You and your agent change state with plain assignments, like {write}. No selectors, reducers or {value} needed."}</Translate></p>
            <div className={styles.code}>
              <CodeCard file="counter.js" language="js" code={STORE_CODE} />
            </div>
          </div>
          <div className={`${features.card} ${styles.card}`}>
            <span className={features.icon} aria-hidden="true">📚</span>
            <h3><Translate id="homepage.agents.package.title" description="Homepage agents: package.title">Docs that install with Jods</Translate></h3>
            <p><Translate id="homepage.agents.package.text" description="Homepage agents: package.text" values={{ jods: <code>jods</code>, usage: <code>USAGE.md</code>, types: <code>AGENTS.d.ts</code> }}>{"The {jods} npm package includes a complete small app in {usage} and the API on one page in {types}. Your agent also gets the TypeScript declarations."}</Translate></p>
            <div className={styles.links}>
              <Link href={`${REPO}/USAGE.md`}>USAGE.md</Link>
              <Link href={`${REPO}/AGENTS.d.ts`}>AGENTS.d.ts</Link>
            </div>
          </div>
          <div className={`${features.card} ${styles.card}`}>
            <span className={features.icon} aria-hidden="true">🔌</span>
            <h3><Translate id="homepage.agents.mcp.title" description="Homepage agents: mcp.title">Connect the MCP server</Translate></h3>
            <p><Translate id="homepage.agents.mcp.text" description="Homepage agents: mcp.text" values={{ mcp: <code>jods-mcp</code> }}>{"The local MCP server gives your agent examples and API details, and checks its code for common mistakes. Build {mcp} from the repository, then connect it to your MCP client. It is not on npm yet."}</Translate></p>
            <div className={styles.links}>
              <Link to="/tutorials/llm-portal#jods-mcp"><Translate id="homepage.agents.mcp.link" description="Homepage agents: mcp.link">Set up the MCP server</Translate></Link>
            </div>
          </div>
          <div className={`${features.card} ${styles.card}`}>
            <span className={features.icon} aria-hidden="true">🧭</span>
            <h3><Translate id="homepage.agents.docs.title" description="Homepage agents: docs.title">Docs your agent can read</Translate></h3>
            <p><Translate id="homepage.agents.docs.text" description="Homepage agents: docs.text" values={{ llms: <a href="https://jods.run/llms.txt"><code>llms.txt</code></a>, full: <a href="https://jods.run/llms-full.txt"><code>llms-full.txt</code></a> }}>{"Point your agent to {llms} for an index of the docs, or to {full} for all the docs in one file. The FAQ shows how to get your coding agent started."}</Translate></p>
          </div>
        </div>
        <p className={styles.more}>
          <Link to="/faq#agents"><Translate id="homepage.agents.docs.link" description="Homepage agents: docs.link">Read the agent docs</Translate></Link>
        </p>
      </div>
    </section>
  );
}
