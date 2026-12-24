import { SUBPATHS } from "./constants.js";
import { getJodsExample } from "./examples.js";

/**
 * One short page for agents without this server, made from its first answer.
 * scripts/write-page.mjs writes it to USAGE.md, which is in the jods package.
 */
export function agentPage(): string {
  const { version, code, notes } = getJodsExample({ topic: "app" });
  const other = SUBPATHS.filter((subpath) => !code.includes(`"${subpath}"`));
  return `# jods ${version} for coding agents

A small app with a form, a list, saved state and undo. In JavaScript, leave out the types.

\`\`\`ts
${code}\`\`\`

${notes
  .filter((note) => !note.includes("get_jods_example"))
  .map((note) => `- ${note}`)
  .join("\n")}
- Other entries, with their types in \`dist\`: ${other.join(", ")}.
- Without a bundler: https://jods.run/tutorials/quickstart#no-build-html-note. Guides: https://jods.run
`;
}
