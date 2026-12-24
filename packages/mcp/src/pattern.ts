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
): "jods/html" | "jods/element" | "jods" {
  if (environment === "node" || role === "state-only") return "jods";
  return role && ELEMENT_ROLES.has(role) ? "jods/element" : "jods/html";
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
        : ["jods", "jods/element", "jods/html"];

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
        : [
            'import { store } from "jods";',
            'import { JodsElement } from "jods/element";',
            'import { html } from "jods/html";',
          ];

  const reason =
    helper === "jods"
      ? "State without a page needs only the core store. Skip Web Component helpers."
      : helper === "jods/element"
        ? "Tiny leaf or direct DOM/canvas/SVG work does not need a templating helper."
        : role === "list"
          ? "jods/html changes only the rows that differ. Put key=${id} on each row when rows move or hold inputs."
          : "jods/html is the default: normal HTML, and elements keep their focus when it renders again. Choose jods/h only when size matters more.";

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
