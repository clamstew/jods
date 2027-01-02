// node watch/build.mjs <folder>: the page "Watch a change", with its apps. Any web server can show the folder.
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs"; import { execFileSync } from "node:child_process"; import { join, resolve } from "node:path";
import { bundle, root } from "../mutants.mjs"; import { words } from "../play/serve.mjs"; import { changes } from "../play/changes.mjs"; import { open, cases } from "../cases/open.mjs";
const to = resolve(process.argv[2] ?? "watch-a-change"), here = import.meta.dirname, sol = (x) => join(root, "bench/agents/solutions", x), style = join(root, "bench/agents/templates/shared/src/style.css"); mkdirSync(to, { recursive: true });
const all = [
  { id: "react", name: "From React to jods", dirs: [sol("react/concert"), join(here, "../from-react/concert-first")], about: "An agent moved this React app to jods. It had never seen jods. It said that it was finished, and all 17 handwritten tests passed.\n\nWould somebody who used the one yesterday and gets the other today notice anything?" },
  { id: "busy", case: "11", name: "Tidier code for a search", api: "orders" },
  { id: "page", case: "14", name: "One function for two", api: "orders" },
];
const out = []; for (const x of all) {
  const c = cases.find((c) => c.case === x.case), dirs = x.dirs ?? open(x.case), places = [];
  for (const [i, dir] of dirs.entries()) { const into = join(to, "apps", x.id, String(i)); rmSync(into, { recursive: true, force: true }); await bundle(dir, into); if (!existsSync(join(into, "style.css"))) cpSync(style, join(into, "style.css"));
    places.push(JSON.parse(readFileSync(join(into, "places.json"), "utf8"))); rmSync(join(into, "places.json")); const css = ["main.css", "style.css"].filter((f) => existsSync(join(into, f)));
    writeFileSync(join(into, "index.html"), `<!doctype html>\n<html lang="en"><head><script>parent.install(window)</script><meta charset="utf-8"><title>App</title>${css.map((f) => `<link rel="stylesheet" href="${f}">`).join("")}<script defer src="main.js"></script></head><body><div id="app"></div></body></html>\n`); }
  const texts = dirs.flatMap((d) => readdirSync(d).filter((f) => /\.tsx?$/.test(f)).map((f) => readFileSync(join(d, f), "utf8")));
  const known = words(texts); // without the names of events: a person would not type them
  let diff = ""; if (c) diff = readFileSync(join(here, "../cases", x.case + ".patch"), "utf8").split("\n").filter((l) => !/^(diff|index|---|\+\+\+)/.test(l)).join("\n").trim();
  const changed = c ? changes(...dirs, places[1]).map((x) => [`${x.file}:${x.line}`, x.place]) : [];
  out.push({ id: x.id, name: x.name, api: x.api, title: c?.title ?? x.name, about: x.about ?? c.text, code: diff, lines: dirs.map((d) => readdirSync(d).filter((f) => /\.tsx?$/.test(f)).reduce((n, f) => n + readFileSync(join(d, f), "utf8").trimEnd().split("\n").length, 0)), words: { ...known, texts: known.texts.filter((x) => !/^(key|pointer|mouse|click|submit|input|change|storage|aria)/.test(x)) }, branches: places.map((p) => p.length), changed });
}
writeFileSync(join(to, "cases.json"), "[\n" + out.map((x) => JSON.stringify(x)).join(",\n") + "\n]\n"); mkdirSync(join(to, "play"), { recursive: true }); for (const f of ["world.js", "see.js", "play.js", "api.js"]) cpSync(join(here, "../play", f), join(to, "play", f)); cpSync(join(here, "index.html"), join(to, "index.html")); console.log(to);
