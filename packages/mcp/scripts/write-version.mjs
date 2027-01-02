// Writes the jods version the MCP server names, from the root package.json.
import { readFileSync, writeFileSync } from "node:fs";

const { version } = JSON.parse(
  readFileSync(new URL("../../../package.json", import.meta.url), "utf8")
);
if (!/^\d+\.\d+\.\d+/.test(version)) {
  throw new Error(`Root package.json has no version: ${version}`);
}

const path = new URL("../src/constants.ts", import.meta.url);
const text = readFileSync(path, "utf8");
const pattern = /export const JODS_VERSION = "[^"]+"/;
if (!pattern.test(text)) throw new Error("No JODS_VERSION found in src/constants.ts");
writeFileSync(path, text.replace(pattern, `export const JODS_VERSION = "${version}"`));
