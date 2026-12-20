import { readFileSync } from "node:fs";
import { findLlmsTxt } from "./resolve.js";

export const LLMS_URI = "jods://llms.txt";

export function readLlmsResource(projectDir?: string): {
  uri: string;
  mimeType: string;
  text: string;
  path: string | null;
} {
  const path = findLlmsTxt(projectDir);
  if (!path) {
    return {
      uri: LLMS_URI,
      mimeType: "text/plain",
      path: null,
      text: "llms.txt is not present in this checkout. Production docs builds generate it at docs/build/llms.txt, and the published file is https://jods.run/llms.txt.",
    };
  }
  return {
    uri: LLMS_URI,
    mimeType: "text/plain",
    path,
    text: readFileSync(path, "utf8"),
  };
}
