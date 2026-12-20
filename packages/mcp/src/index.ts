#!/usr/bin/env node
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { pathToFileURL } from "node:url";
import { createServer } from "./server.js";

export { createServer } from "./server.js";
export { getJodsApi } from "./api.js";
export { getJodsExample } from "./examples.js";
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

const entry = process.argv[1] ? pathToFileURL(process.argv[1]).href : "";
if (entry === import.meta.url) {
  main().catch((error) => {
    console.error(error);
    process.exit(1);
  });
}
