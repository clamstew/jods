// Which sizes stand where in the Markdown pages. These pages keep real numbers,
// because GitHub, npm and llms.txt show the raw file. React components and
// scripts read bench/sizes.json instead.
import { formatSize } from "./text.mjs";

const LANGUAGES = [
  ["en", "docs/docs", "`configureStore` alone is {size}", "`store` + `jods/element` is {size}"],
  ["es", "docs/i18n/es/docusaurus-plugin-content-docs/current", "Solo `configureStore` son {size}", "`store` + `jods/element` es {size}"],
  ["fr", "docs/i18n/fr/docusaurus-plugin-content-docs/current", "`configureStore` seul fait {size}", "`store` + `jods/element` fait {size}"],
];

const code = (name) => `\`${name}\``;

/** `store + jods/h` -> "`store` + `jods/h`" */
const appCell = (name) => name.split(" + ").map(code).join(" + ");

/** Every place with a size, by page. text.mjs says what a place can be. */
export function pages({ sizes, limits }) {
  const { store, adds, apps, entries, others } = sizes;
  const configureStore = others["@reduxjs/toolkit"].alone;
  const element = apps["store + jods/element"];
  const withH = apps["store + jods/element + jods/h"];
  const withHtml = apps["store + jods/element + jods/html"];

  /** @type {{ path: string, places: object[] }[]} */
  const result = [];
  /** `placesFor` gets a function that writes a size in the language of the page. */
  const add = (path, language, placesFor) =>
    result.push({ path, places: placesFor((size) => formatSize(size, language)) });

  add("README.md", "en", (size) => [
    {
      text: "**With `jods/h`** ({size} in total with your store, against {size} for `jods/html`):",
      values: [size(withH), size(withHtml)],
    },
    { text: "**With only `jods/element`** ({size}),", values: [size(element)] },
    { row: code("jods"), values: [size(store)] },
    ...Object.keys(entries)
      .filter((name) => name.startsWith("jods/") && name !== "jods/persist" && adds[name] != null)
      .map((name) => ({ row: code(name), values: [size(adds[name])] })),
  ]);

  for (const [language, folder, onlyConfigureStore, onlyElement] of LANGUAGES) {
    add(`${folder}/bundle-size.md`, language, (size) => [
      { text: "(jods {version}, {date})", values: [sizes.version, sizes.measured] },
      { text: onlyConfigureStore, values: [size(configureStore)] },
      { row: code("store"), section: "adds", values: [size(store)] },
      ...Object.entries(adds)
        .filter(([name]) => name !== "jods/persist")
        .map(([name, bytes]) => ({
          row: code(name),
          section: "adds",
          values: [size(bytes)],
        })),
      ...Object.entries(apps)
        .filter(([name]) => !name.includes("jods/persist"))
        .map(([name, bytes]) => ({
          row: appCell(name),
          section: "apps",
          values: [size(bytes)],
        })),
      ...Object.entries(entries)
        .filter(([name]) => name !== "jods/persist")
        .map(([name, bytes]) => ({
          row: code(name),
          section: "whole-entries",
          values: [size(bytes), ...(limits[name] ? [size(limits[name])] : [])],
        })),
    ]);

    const section = "when-to-use-which";
    add(`${folder}/guides/web-components.md`, language, (size) => [
      { row: code("jods/html"), section, values: [size(withHtml)] },
      { row: code("jods/h"), section, values: [size(withH)] },
      { row: code("jods/element"), section, values: [size(element)] },
      { row: code("jods/list"), section, values: [size(adds["jods/list"])] },
      { row: "jods", section: "compared-with-other-libraries", values: [size(withHtml)] },
      { text: onlyElement, values: [size(element)] },
    ]);

    const compared = (name) => `jods (${appCell(name)})`;
    add(`${folder}/comparison.md`, language, (size) => [
      {
        row: compared("store + jods/element + jods/html"),
        section: "web-components",
        version: sizes.version,
        values: [size(withHtml)],
      },
      { row: compared("store + jods/element + jods/h"), section: "web-components", values: [size(withH)] },
      { row: compared("store + jods/element"), section: "web-components", values: [size(element)] },
    ]);

    add(`${folder}/api-reference.md`, language, (size) => [
      {
        text:
          language === "es"
            ? "con tu store suma {size}, frente a {size} con `jods/html`"
            : language === "fr"
              ? "avec votre store, cela fait {size}, contre {size} pour `jods/html`"
              : "with your store it totals {size}, vs {size} for `jods/html`",
        values: [size(withH), size(withHtml)],
      },
    ]);

    add(`${folder}/benchmarks.md`, language, (size) => [
      { text: "({date})", values: [sizes.measured] },
      { text: onlyConfigureStore, values: [size(configureStore)] },
      { row: "jods", section: "size", version: sizes.version, values: [size(store)] },
      ...Object.entries(others).map(([name, other]) => ({
        row: name,
        section: "size",
        version: other.version,
        values: [size(other.size)],
      })),
    ]);
  }
  return result;
}
