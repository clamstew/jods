import { existsSync, readFileSync } from "node:fs";

/** The docs page is the only source. The build copies it next to the compiled code. */
const file = ["./faq.md", "../../../docs/docs/faq.md"]
  .map((place) => new URL(place, import.meta.url))
  .find((place) => existsSync(place));

/** "## Group {#id}" and "### Question {#id}", each with the text below it. */
const parts = (file ? readFileSync(file, "utf8") : "")
  .split(/^(?=###? )/m)
  .flatMap((part) => {
    const [, level, title, id, text] =
      /^(###?) (.*) \{#([\w-]+)\}\n([^]*)$/.exec(part) ?? [];
    return id ? [{ group: level === "##", title, id, text: text.trim() }] : [];
  });

/** "./guides/a#b", "./react-router/index.md" and "#c" as addresses that work outside the docs. */
const fullLinks = (text: string) =>
  text
    .replace(/\]\(#/g, "](./faq#")
    .replace(
      /\]\(\.\/([^)#]*?)(?:\/index)?(?:\.md)?(#[^)]*)?\)/g,
      "](https://jods.run/$1$2)",
    );

const list = () =>
  'The word before the colon is the id, as in {"id": "typed-text-gone"}.\n' +
  parts
    .map(({ group, title, id }) => (group ? `# ${title}` : `${id}: ${title}`))
    .join("\n");

/** Without an id: all questions. With an id: one answer. */
export function getJodsFaq({ id }: { id?: string } = {}): string {
  if (!parts.length)
    throw new Error("faq.md is missing. Build packages/mcp again.");
  if (!id) return list();
  const entry = parts.find((part) => !part.group && part.id === id);
  if (!entry)
    throw new Error(`No question has the id "${id}". These exist:\n${list()}`);
  return `${entry.title}\n\n${fullLinks(entry.text)}`;
}
