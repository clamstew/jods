#!/usr/bin/env node
import { realpathSync } from "node:fs";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { fileURLToPath } from "node:url";
import { createServer } from "./server.js";

export { createServer } from "./server.js";
export { getJodsApi } from "./api.js";
export { getJodsExample } from "./examples.js";
export { getJodsFaq } from "./faq.js";
export { agentPage } from "./page.js";
export { recommendJodsPattern } from "./pattern.js";
export { planJodsSetup } from "./setup.js";
export { checkJodsUsage } from "./check.js";
export { estimateBundleSize } from "./size.js";
export { compareMigrationSize } from "./compare.js";
export { readLlmsResource, LLMS_URI } from "./llms.js";
export { formatBytes, countLoc } from "./format.js";

export async function main(): Promise<void> {
  const server = createServer();
  const transport = new StdioServerTransport();
  await server.connect(transport);
}

function realpathOrNull(path: string): string | null {
  try {
    return realpathSync(path);
  } catch {
    return null;
  }
}

export function isMainModule(
  argv1: string | undefined = process.argv[1],
  moduleUrl: string = import.meta.url
): boolean {
  if (!argv1) return false;
  const invoked = realpathOrNull(argv1);
  const self = realpathOrNull(fileURLToPath(moduleUrl));
  return Boolean(invoked && self && invoked === self);
}

if (isMainModule()) {
  main().catch((error) => {
    console.error(error);
    process.exit(1);
  });
}
