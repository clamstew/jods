export const dev = process.env.NODE_ENV !== "production";
export const say = (line, why = "") => { throw new TypeError(`jods: ${why ? why + ". " : ""}Write: ${line}`); };
export const Tag = (name) => String(name).replace(/(^|-)(.)/g, (_, a, c) => c.toUpperCase());
export const isStore = (s) => typeof s?.subscribe == "function" && !(s.addEventListener);
// Names that live somewhere else, or nowhere. A right app uses none of them, so they are shaken out.
export const persistLine = (key = "my-app") => `import { persist } from "jods/persist/local"; persist(store, "${key}")`;
export const defineLine = (name = "my-app") => `import { JodsElement } from "jods/element"; class ${Tag(name)} extends JodsElement { render() { return html\`...\`; } } ${Tag(name)}.define("${name}")`;
