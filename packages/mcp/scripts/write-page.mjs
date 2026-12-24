// Writes USAGE.md, the page for coding agents in the jods package, from this server's first answer.
// After a build: node scripts/write-page.mjs
import { writeFileSync } from "node:fs";
import { agentPage } from "../dist/page.js";

writeFileSync(new URL("../../../USAGE.md", import.meta.url), agentPage());
