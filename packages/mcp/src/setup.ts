import { RULES } from "./constants.js";
import { productionSizes } from "./size.js";

export type SetupAnswers = {
  templateStyle?: "html-first" | "smallest" | "plain";
  list?: boolean;
  history?: boolean;
  persist?: boolean;
  sync?: boolean;
  stream?: boolean;
  react?: boolean;
  preact?: boolean;
  /** Server-rendered HTML that hydrates with jods/html/hydrate. */
  hydrate?: boolean;
  /** Multiple languages with jods/i18n. */
  i18n?: boolean;
};

export const SETUP_QUESTIONS = [
  {
    id: "templateStyle",
    prompt: "How do you want to write markup? Take the default unless size matters most.",
    options: {
      "html-first": "Normal HTML (default): jods/html",
      smallest: "Smallest bundle: jods/h",
      plain: "Change the elements yourself: jods/element",
    },
  },
  { id: "list", prompt: "Does it show a list?" },
  { id: "history", prompt: "Undo and redo?" },
  { id: "persist", prompt: "Keep the state after a reload, in localStorage?" },
  { id: "sync", prompt: "Should open pages follow each other live, over a WebSocket?" },
  { id: "stream", prompt: "Do events come in from a server, one way?" },
  { id: "hydrate", prompt: "Server-rendered HTML that hydrates in the browser?" },
  { id: "i18n", prompt: "Multiple languages?" },
  { id: "react", prompt: "Is it a React app?" },
  { id: "preact", prompt: "Is it a Preact app?" },
] as const;

type Helper = "jods/html" | "jods/html/hydrate" | "jods/h" | "jods/element" | "jods/react" | "jods/preact";

function pickHelper(answers: SetupAnswers): Helper {
  if (answers.react) return "jods/react";
  if (answers.preact) return "jods/preact";
  if (answers.templateStyle === "smallest") return "jods/h";
  if (answers.templateStyle === "plain") return "jods/element";
  if (answers.hydrate) return "jods/html/hydrate";
  return "jods/html";
}

function component(helper: Helper, undo: boolean): string {
  if (helper === "jods/react" || helper === "jods/preact") {
    const button = `<button onClick={() => counter.count++}>{count}</button>`;
    return `export function Counter() {
  const { count } = useJods(counter);
  return ${
    undo
      ? `(
    <>
      ${button}
      <button onClick={counterHistory.undo}>Undo</button>
    </>
  )`
      : button
  };
}
`;
  }
  if (helper === "jods/html" || helper === "jods/html/hydrate") {
    return `class XCounter extends JodsElement {
  render() {
    return html\`
      <button @click=\${() => counter.count--}>-</button>
      <b>\${counter.count}</b>
      <button @click=\${() => counter.count++}>+</button>${
        undo
          ? `
      <button ?disabled=\${!counterHistory.canUndo} @click=\${counterHistory.undo}>Undo</button>`
          : ""
      }
    \`;
  }
}
XCounter.define("x-counter");
`;
  }
  const make = (text: string, onclick: string) =>
    helper === "jods/h"
      ? `h("button", { onclick: ${onclick} }, "${text}")`
      : `Object.assign(document.createElement("button"), { textContent: "${text}", onclick: ${onclick} })`;
  const rows = [make("-", "() => counter.count--"), "this.b", make("+", "() => counter.count++")];
  if (undo) rows.push(make("Undo", "counterHistory.undo"));
  return `class XCounter extends JodsElement {
  b = ${helper === "jods/h" ? `h("b")` : `document.createElement("b")`};

  // Runs once, so the buttons keep their focus.
  build(root: ParentNode) {
    root.append(
      ${rows.join(",\n      ")}
    );
  }

  render({ b }: XCounter) {
    b.textContent = String(counter.count);
  }
}
XCounter.define("x-counter");
`;
}

function starter(answers: SetupAnswers, helper: Helper): string {
  const isElement = helper !== "jods/react" && helper !== "jods/preact";
  const htmlFrom =
    helper === "jods/html/hydrate"
      ? "jods/html/hydrate"
      : helper === "jods/html"
        ? "jods/html"
        : null;
  const lines = [
    `import { store } from "jods";`,
    isElement && `import { JodsElement } from "jods/element";`,
    htmlFrom && `import { html } from "${htmlFrom}";`,
    helper === "jods/h" && `import { h } from "jods/h";`,
    !isElement && `import { useJods } from "${helper}";`,
    answers.history && `import { history } from "jods/history";`,
    answers.persist && `import { persist } from "jods/persist/local";`,
    answers.i18n && `import { i18n } from "jods/i18n";`,
    "",
    "const counter = store({ count: 0 });",
    answers.persist && `persist(counter, "counter");`,
    answers.history &&
      `const counterHistory = history(counter);${answers.persist ? " // after persist()" : ""}`,
    answers.i18n &&
      `const t = i18n(store({ locale: "en", messages: { en: { hello: "Hello" } } }));`,
    "",
  ].filter((line) => typeof line === "string");
  return `${lines.join("\n")}\n${component(helper, Boolean(answers.history))}`;
}

export function planJodsSetup(input: { answers?: SetupAnswers } = {}) {
  const answers = input.answers ?? {};
  if (!Object.values(answers).some((value) => value !== undefined)) {
    return { mode: "questions" as const, questions: SETUP_QUESTIONS };
  }

  const helper = pickHelper(answers);
  const isFramework = helper === "jods/react" || helper === "jods/preact";
  // jods/html has keyed rows built in, and React and Preact have their own.
  const ownRows = helper === "jods/h" || helper === "jods/element";
  const subpaths = [
    "jods",
    !isFramework && "jods/element",
    helper !== "jods/element" && helper,
    answers.list && ownRows && "jods/list",
    answers.history && "jods/history",
    answers.persist && "jods/persist/local",
    answers.sync && "jods/sync",
    answers.stream && "jods/stream",
    answers.i18n && "jods/i18n",
  ].filter((subpath) => typeof subpath === "string");
  return {
    mode: "plan" as const,
    helper,
    code: starter(answers, helper),
    examples: [
      answers.list && !isFramework && (ownRows ? "jods/list" : "list"),
      answers.history && "history",
      answers.persist && "persist",
      answers.sync && "sync",
      answers.stream && "stream",
      answers.hydrate && helper === "jods/html/hydrate" && "hydrate",
      answers.i18n && "i18n",
    ].filter((topic) => typeof topic === "string"),
    rules: isFramework ? RULES.slice(1, 2) : RULES,
    gzip: productionSizes(subpaths),
  };
}
