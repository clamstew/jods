import { SUBPATHS } from "./constants.js";
import { getJodsExample } from "./examples.js";

/**
 * One short page for agents without this server, made from its first answer.
 * scripts/write-page.mjs writes it to USAGE.md, which is in the jods package. It has no
 * version number, and describes the jods in this repo: that is what it is released with.
 */
export function agentPage(): string {
  const { code, notes } = getJodsExample({ topic: "app" }, "repo");
  const other = SUBPATHS.filter((subpath) => !code.includes(`"${subpath}"`));
  return `# jods for coding agents

A small app with a form, a list, saved state and undo. In JavaScript, leave out the types.

\`\`\`ts
${code}\`\`\`

${notes
  .filter((note) => !note.includes("get_jods_example"))
  .map((note) => `- ${note}`)
  .join("\n")}
- Selected item: keep its id, s.selectedId = row.id, and find it with computed(). Not s.selected = row: one object in two places gets out of step.
- Other entries, with their types in \`dist\`: ${other.join(", ")}.
- Without a bundler: https://jods.run/tutorials/quickstart#no-build-html-note. Guides: https://jods.run
- A question, or something does not work: https://jods.run/faq.md
`;
}
