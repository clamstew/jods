import { ROLE_RULES, RULES } from "./constants.js";
import { productionSizes } from "./size.js";

export const ROLES = [
  "chrome",
  "layout",
  "hot-path",
  "list",
  "form",
  "modal",
  "inspector",
  "leaf",
  "canvas",
  "svg",
  "state-only",
] as const;

export type PatternRole = (typeof ROLES)[number];

function inferRole(snippet: string): PatternRole | undefined {
  const text = snippet.toLowerCase();
  if (/\bmodal\b|<dialog\b/.test(text)) return "modal";
  if (/<(input|textarea|select|form)\b/.test(text)) return "form";
  if (/\bcanvas\b/.test(text)) return "canvas";
  if (/<svg\b/.test(text)) return "svg";
  if (/\.map\(|reconcilelist|keyed/.test(text)) return "list";
  if (/usestate|zustand|redux|createstore/.test(text)) return "state-only";
  return undefined;
}

/** The example that shows the most for a role. */
const EXAMPLE: Partial<Record<PatternRole, string>> = {
  list: "list",
  form: "form",
  layout: "pages",
  "hot-path": "rows",
  leaf: "element",
  canvas: "element",
  "state-only": "store",
};

export function recommendJodsPattern(input: { snippet?: string; role?: PatternRole } = {}) {
  const role = input.role ?? inferRole(input.snippet ?? "");
  const [helper, reason] =
    role === "state-only"
      ? ["jods", "State without a page needs only the store."]
      : role === "canvas" || role === "leaf"
        ? ["jods/element", "You draw it yourself, or it is one line of text: no template needed."]
        : ["jods/html", "The default: normal HTML, and elements keep their focus. jods/h is only for the smallest bundle."];
  const subpaths = helper === "jods" ? ["jods"] : [...new Set(["jods", "jods/element", helper])];
  return {
    role: role ?? null,
    helper,
    reason,
    example: (role && EXAMPLE[role]) ?? "html",
    rules:
      helper === "jods"
        ? ["Change the store directly: store.votes[id]++, store.items.push(x). No setters, no copies."]
        : [...RULES, ...((role && ROLE_RULES[role]) ?? [])],
    gzip: productionSizes(subpaths),
  };
}
