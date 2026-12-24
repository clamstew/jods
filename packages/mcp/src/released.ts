import { JODS_VERSION } from "./constants.js";

/**
 * `repo`: as in this repo, for USAGE.md, which goes out with the next release.
 * `npm`: for the version agents can install today.
 */
export type Target = "npm" | "repo";

const OLD_NAMES: Record<string, string> = {
  undo: "back",
  redo: "forward",
  canUndo: "canBack",
  canRedo: "canForward",
};

const isOld = (target: Target) => target === "npm" && JODS_VERSION.startsWith("4.5.");

/** The names that agents cannot use yet, with those that work now. */
export const newNames = (target: Target) => (isOld(target) ? OLD_NAMES : undefined);

/**
 * Code and notes are written for 4.6. As long as npm has 4.5, agents get its names
 * for undo, and a type for `e`, which TypeScript needs there. Once JODS_VERSION is
 * 4.6, this does nothing and can go.
 */
export function textFor(target: Target, text: string): string {
  if (!isOld(target)) return text;
  return text
    .replace(/\.(undo|redo|canUndo|canRedo)\b/g, (_, name: string) => `.${OLD_NAMES[name]}`)
    .replace(/(@\w+=\$\{)e =>/g, "$1(e: any) =>");
}
