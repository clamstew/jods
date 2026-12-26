/**
 * Coding agents: `AGENTS.d.ts` in this package has the main entries on one page, with examples.
 *
 * Client `jods/html` entry. Shares the template/DOM runtime with `jods/html/hydrate`
 * (`./runtime`) so apps that import both pay for the core once. Nested `key`
 * remounts, detached nested mounts, and `value=` follow-until-typed stay here
 * (`./client-keys`).
 */

import { installClient } from "./client-keys";

installClient();

export {
  html,
  render,
  type HtmlValue,
  type HtmlResult,
} from "./client-api";
