// node page.mjs [rounds], after `pnpm build` in the root: the page benchmark of this repository (bench/page) with jods 6.1.0 from npm,
// the build of this branch, and Preact with signals. Needs CHROME, the path of a Chromium. Writes page.json. 11 rounds are about 4 minutes
import { execFileSync } from "node:child_process";
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
const here = import.meta.dirname, root = here + "/../../..", to = mkdtempSync(tmpdir() + "/jods-page-");
const change = (file, ...pairs) => {
  let s = readFileSync(`${to}/bench/${file}`, "utf8");
  for (const [from, by] of pairs) { if (s.split(from).length !== 2) throw Error(`${file} has not one ${from}`); s = s.replace(from, by); }
  writeFileSync(`${to}/bench/${file}`, s);
};
try {
  for (const part of ["bench", "dist", "package.json"]) cpSync(`${root}/${part}`, `${to}/${part}`, { recursive: true });
  change("packages.mjs", ['"jods-4.9": "npm:jods@4.9.1",', '"jods-6.1": "npm:jods@6.1.0",'],
    ['execFileSync("git", ["rev-parse", "HEAD"], { cwd: import.meta.dirname, encoding: "utf8" }).trim()', '"claude/seven"']);
  change("page/rows.mjs", ['"jods 4.9.1": jods("jods-4.9"),\n  next: jods("jods-next"),',
    '"jods 6.1": jods("jods-6.1"),\n  "jods 7": jods("jods-next"),\n  "jods 6.1, rows": jodsRows("jods-6.1"),\n  "jods 7, rows": jodsRows("jods-next"),']);
  execFileSync(process.execPath, ["bench/run.mjs", process.argv[2] || "11", "--next"], { cwd: to, stdio: "inherit" });
  cpSync(to + "/bench/next.json", here + "/page.json");
} finally { rmSync(to, { recursive: true, force: true }); }
