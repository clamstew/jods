import {
  AUTO_TRACK_GUIDANCE,
  HYDRATE_GUIDANCE,
  STATIC_PROPS_GUIDANCE,
} from "./constants.js";
import { estimateBundleSize } from "./size.js";

export type SetupAnswers = {
  templateStyle?: "html-first" | "smallest" | "plain";
  list?: boolean;
  history?: boolean;
  persist?: boolean;
  sync?: boolean;
  stream?: boolean;
  batch?: boolean;
  react?: boolean;
  preact?: boolean;
  environment?: "browser" | "node" | "web-components";
};

export const SETUP_QUESTIONS = [
  {
    id: "templateStyle",
    prompt:
      "How do you want to write markup? Take the default unless size matters most.",
    options: [
      {
        id: "html-first",
        label: "Normal HTML (default)",
        chooses: "jods/html",
      },
      {
        id: "smallest",
        label: "Smallest bundle",
        chooses: "jods/h",
      },
      {
        id: "plain",
        label: "No markup helper",
        chooses: "jods/element",
      },
    ],
  },
  { id: "list", prompt: "Do you need keyed lists that keep row identity?", subpath: "jods/list" },
  { id: "history", prompt: "Do you need undo/redo?", subpath: "jods/history" },
  { id: "persist", prompt: "Do you need persistence?", subpath: "jods/persist" },
  { id: "sync", prompt: "Do you need cross-tab or socket sync?", subpath: "jods/sync" },
  { id: "stream", prompt: "Do you need one-way event streaming?", subpath: "jods/stream" },
  { id: "batch", prompt: "Do you need explicit coalesced updates?", subpath: "jods/batch" },
  { id: "react", prompt: "Are you using React?", subpath: "jods/react" },
  { id: "preact", prompt: "Are you using Preact?", subpath: "jods/preact" },
] as const;

function hasAnswers(answers?: SetupAnswers): boolean {
  if (!answers) return false;
  return Object.values(answers).some((value) => value !== undefined);
}

function starterSnippet(answers: SetupAnswers, helper: string): string {
  if (answers.react) {
    return `import { store } from "jods";
import { useJods } from "jods/react";

const counter = store({ count: 0 });

export function Counter() {
  const state = useJods(counter);
  return <button onClick={() => counter.count++}>{state.count}</button>;
}
`;
  }
  if (answers.preact) {
    return `import { store } from "jods";
import { useJods } from "jods/preact";

const counter = store({ count: 0 });

export function Counter() {
  const state = useJods(counter);
  return <button onClick={() => counter.count++}>{state.count}</button>;
}
`;
  }
  if (answers.environment === "node") {
    return `import { store } from "jods";

const counter = store({ count: 0 });
counter.count++;
`;
  }
  if (helper === "jods/html") {
    return `import { store } from "jods";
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
XCounter.define("x-counter");
`;
  }
  if (helper === "jods/element") {
    return `import { store } from "jods";
import { JodsElement } from "jods/element";

const counter = store({ count: 0 });

class XCounter extends JodsElement {
  declare b: HTMLElement;
  build(root: ParentNode) {
    this.b = document.createElement("b");
    root.append(this.b);
  }
  render() {
    this.b.textContent = String(counter.count);
  }
}
XCounter.define("x-counter");
`;
  }
  return `import { store } from "jods";
import { JodsElement } from "jods/element";
import { h } from "jods/h";

const counter = store({ count: 0 });

class XCounter extends JodsElement {
  declare b: HTMLElement;

  build(root: ParentNode) {
    this.b = h("b");
    root.append(
      h("button", { onclick: () => counter.count-- }, "-"),
      " ",
      this.b,
      " ",
      h("button", { onclick: () => counter.count++ }, "+")
    );
  }

  render() {
    this.b.textContent = String(counter.count);
  }
}
XCounter.define("x-counter");
`;
}

export function planJodsSetup(input: {
  answers?: SetupAnswers;
  projectDir?: string;
}) {
  if (!hasAnswers(input.answers)) {
    return {
      mode: "questions",
      questions: SETUP_QUESTIONS,
    };
  }

  const answers = input.answers ?? {};
  const environment = answers.environment ?? (answers.react || answers.preact ? "browser" : "web-components");
  const helper =
    answers.react || answers.preact || environment === "node"
      ? "jods"
      : answers.templateStyle === "smallest"
        ? "jods/h"
        : answers.templateStyle === "plain"
          ? "jods/element"
          : "jods/html";

  const imports = ['import { store } from "jods";'];
  const subpaths = ["jods"];

  if (answers.react) {
    imports.push('import { useJods } from "jods/react";');
    subpaths.push("jods/react");
  } else if (answers.preact) {
    imports.push('import { useJods } from "jods/preact";');
    subpaths.push("jods/preact");
  } else if (environment !== "node") {
    imports.push('import { JodsElement } from "jods/element";');
    subpaths.push("jods/element");
    if (helper === "jods/html") {
      imports.push('import { html } from "jods/html";');
      subpaths.push("jods/html");
    } else if (helper === "jods/h") {
      imports.push('import { h } from "jods/h";');
      subpaths.push("jods/h");
    }
  }

  // jods/html has keyed rows built in (key=${id}); React and Preact have their own.
  if (answers.list && (helper === "jods/h" || helper === "jods/element")) {
    imports.push('import { reconcileList } from "jods/list";');
    subpaths.push("jods/list");
  }
  if (answers.history) {
    imports.push('import { history } from "jods/history";');
    subpaths.push("jods/history");
  }
  if (answers.persist) {
    imports.push('import { persist } from "jods/persist";');
    subpaths.push("jods/persist");
  }
  if (answers.sync) {
    imports.push('import { sync } from "jods/sync";');
    subpaths.push("jods/sync");
  }
  if (answers.stream) {
    imports.push('import { stream } from "jods/stream";');
    subpaths.push("jods/stream");
  }
  if (answers.batch) {
    imports.push('import { batch } from "jods/batch";');
    subpaths.push("jods/batch");
  }

  const sizes = estimateBundleSize({ subpaths, projectDir: input.projectDir });
  return {
    mode: "plan",
    helper,
    imports,
    subpaths,
    autoTracking: AUTO_TRACK_GUIDANCE,
    staticProps: STATIC_PROPS_GUIDANCE,
    hydrate: HYDRATE_GUIDANCE,
    bundle: {
      method: sizes.method,
      note: sizes.note,
      totalBytes: sizes.totalBytes,
      totalFormatted: sizes.totalFormatted,
      entries: sizes.entries.map((entry) => ({
        subpath: entry.subpath,
        bytes: entry.bytes,
        formatted: entry.formatted,
      })),
      sizeLimit: sizes.sizeLimit,
    },
    starter: starterSnippet(answers, helper),
  };
}
