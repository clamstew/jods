import { cpSync, mkdirSync, readFileSync, writeFileSync } from "node:fs"; import { join } from "node:path"; import { randomBytes } from "node:crypto";
const here = import.meta.dirname, bench = join(here, "../main/bench/agents"), list = [];
for (const task of ["expenses", "pocket", "concert"]) for (const version of ["now", "short"]) for (let i = 0; i < 2; i++) {
  const id = randomBytes(3).toString("hex"), f = `/srv/apps/${randomBytes(3).toString("hex")}/app-${id}`; mkdirSync(f, { recursive: true });
  cpSync(join(bench, "templates/shared"), f, { recursive: true });
  writeFileSync(join(f, "index.html"), readFileSync(join(f, "index.html"), "utf8").replace("MAIN", "main.ts"));
  writeFileSync(join(f, "src/main.ts"), version === "now" ? readFileSync(join(bench, "templates/jods/src/main.ts"), "utf8") : `import { html, mount, store } from "jods/web";\n\nconst page = store({ title: "Hello" });\n\nmount("#app", () => html\`<h1>\${page.title}</h1>\`);\n`);
  cpSync(join(bench, "tasks", task, "TASK.md"), join(f, "TASK.md"));
  try { cpSync(join(bench, "tasks", task, "files"), f, { recursive: true }); } catch {}
  cpSync(join(here, "pkg-" + version, "USAGE.md"), join(f, "GUIDE.md"));
  cpSync(join(here, "nm/node_modules"), join(f, "node_modules"), { recursive: true, verbatimSymlinks: true });
  cpSync(join(here, "pkg-" + version), join(f, "node_modules/jods"), { recursive: true });
  writeFileSync(join(f, "package.json"), JSON.stringify({ name: "app", private: true, type: "module", scripts: { dev: "vite", build: "vite build", check: "tsc" }, dependencies: { jods: "5.0.4" }, devDependencies: { typescript: "7.1.2", vite: "8.4.6" } }, null, 2));
  list.push({ id, task, version, folder: f });
}
writeFileSync(join(here, "runs.json"), JSON.stringify(list, null, 1)); for (const r of list) console.log(r.id, r.task, r.version, r.folder);
