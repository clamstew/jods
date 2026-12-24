import { readFileSync } from "node:fs";
import { expect, it } from "vitest";

const current = "docusaurus-plugin-content-docs/current";
const example = "examples/tutorials/llm-portal";

it.each(["docs/docs", `docs/i18n/es/${current}`, `docs/i18n/fr/${current}`])(
  "the chat tutorial in %s shows the code of the example",
  (docs) => {
    const page = readFileSync(`${docs}/tutorials/llm-portal.md`, "utf8");
    for (const file of [
      "index.html",
      "src/main.ts",
      "src/mock-llm.ts",
      "src/stores/chat.ts",
      ...["message-bubble", "thread-row", "thread-sidebar", "chat-composer", "chat-app"].map(
        (name) => `src/components/${name}.ts`
      ),
    ]) {
      expect(page, file).toContain(`\n${readFileSync(`${example}/${file}`, "utf8").trim()}\n`);
    }
  }
);
