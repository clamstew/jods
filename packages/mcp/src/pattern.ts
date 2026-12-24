import {
  AGENT_PRECEDENCE,
  AUTO_TRACK_GUIDANCE,
  EFFICIENCY_RULES,
  STATIC_PROPS_GUIDANCE,
} from "./constants.js";
import { estimateBundleSize } from "./size.js";

export type PatternRole =
  | "chrome"
  | "layout"
  | "hot-path"
  | "list"
  | "form"
  | "modal"
  | "inspector"
  | "leaf"
  | "canvas"
  | "svg"
  | "state-only";

export type PatternEnvironment = "browser" | "node" | "web-components";

const H_ROLES = new Set<PatternRole>(["chrome", "layout", "hot-path", "list"]);
const HTML_ROLES = new Set<PatternRole>(["form", "modal", "inspector"]);
const ELEMENT_ROLES = new Set<PatternRole>(["leaf", "canvas", "svg"]);

function inferRole(snippet: string, role?: PatternRole): PatternRole | undefined {
  if (role) return role;
  const text = snippet.toLowerCase();
  if (/<(input|textarea|select)\b/.test(text) || /\bform\b/.test(text)) return "form";
  if (/\bmodal\b|\bdialog\b/.test(text)) return "modal";
  if (/\bcanvas\b/.test(text)) return "canvas";
  if (/<svg\b/.test(text)) return "svg";
  if (/\.map\(|reconcilelist|keyed/.test(text)) return "list";
  if (/usestate|zustand|redux|createstore/.test(text)) return "state-only";
  return undefined;
}

function pickHelper(
  role: PatternRole | undefined,
  environment: PatternEnvironment
): "jods/h" | "jods/html" | "jods/element" | "jods" {
  if (environment === "node" || role === "state-only") return "jods";
  if (role && HTML_ROLES.has(role)) return "jods/html";
  if (role && ELEMENT_ROLES.has(role)) return "jods/element";
  if (role && H_ROLES.has(role)) return "jods/h";
  return environment === "web-components" || environment === "browser"
    ? "jods/h"
    : "jods";
}

export function recommendJodsPattern(input: {
  snippet?: string;
  role?: PatternRole;
  environment?: PatternEnvironment;
  projectDir?: string;
}) {
  const environment = input.environment ?? "web-components";
  const snippet = input.snippet ?? "";
  const role = inferRole(snippet, input.role);
  const helper = pickHelper(role, environment);
  const subpaths =
    helper === "jods"
      ? ["jods"]
      : helper === "jods/element"
        ? ["jods", "jods/element"]
        : helper === "jods/html"
          ? ["jods", "jods/element", "jods/html"]
          : role === "list"
            ? ["jods", "jods/element", "jods/h", "jods/list"]
            : ["jods", "jods/element", "jods/h"];

  const sizes = estimateBundleSize({
    subpaths,
    projectDir: input.projectDir,
  });

  const imports =
    helper === "jods"
      ? ['import { store } from "jods";']
      : helper === "jods/element"
        ? [
            'import { store } from "jods";',
            'import { JodsElement } from "jods/element";',
          ]
        : helper === "jods/html"
          ? [
              'import { store } from "jods";',
              'import { JodsElement } from "jods/element";',
              'import { html } from "jods/html";',
            ]
          : [
              'import { store } from "jods";',
              'import { JodsElement } from "jods/element";',
              'import { h } from "jods/h";',
              ...(role === "list"
                ? ['import { reconcileList } from "jods/list";']
                : []),
            ];

  const reason =
    helper === "jods"
      ? "State-only or Node usage needs the core store. Skip Web Component helpers."
      : helper === "jods/html"
        ? "This role needs declarative markup and stable DOM focus across re-renders."
        : helper === "jods/element"
          ? "Tiny leaf or direct DOM/canvas/SVG work does not need a templating helper."
          : role === "list"
            ? "Use jods/h for retained rows and pair it with jods/list for large keyed lists."
            : "jods/h is the default agent choice for chrome, layout, and retained hot paths.";

  return {
    environment,
    role: role ?? null,
    helper,
    precedence: AGENT_PRECEDENCE,
    reason,
    imports,
    autoTracking: AUTO_TRACK_GUIDANCE,
    staticProps: STATIC_PROPS_GUIDANCE,
    efficiency: EFFICIENCY_RULES,
    mixHelpers:
      "Avoid mixing jods/h and jods/html in one component unless each branch has a clear reason.",
    bundle: {
      subpaths,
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
  };
}
