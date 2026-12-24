// node api/blind.mjs <folder with 1.md..5.md> <variant,...>: runs the five apps written from memory; after each error one fix, until the app works.
import { bundle, inPage } from "./run.mjs"; import { readFileSync } from "node:fs"; import { resolve } from "node:path";
process.env.MODE = "development";
const drop = (src, name) => src.replace(new RegExp(`(import \\{[^}]*?)\\b${name}\\b,? ?([^}]*\\} from "jods[^"]*";)`), "$1$2").replace(/, ?\}/g, " }").replace(/import \{\s*\} from "[^"]*";\n/g, "");
const fixes = { // name: [what the error looks like, the fix]
  "import persist": [/import "persist"|import \{ persist \}/, (s) => 'import { persist } from "jods/persist/local";\n' + drop(s, "persist")],
  "import history": [/import "history"|import \{ history \}/, (s) => 'import { history } from "jods/history";\n' + drop(s, "history")],
  "import html": [/import "html"|import \{ html \}|\.\/web/, (s) => 'import { html } from "jods/html";\n' + drop(s, "html")],
  "a class, not a function": [/import "define(Component)?"|extends JodsElement|not a constructor|\.\/web/, (s) => 'import { JodsElement } from "jods/element";\nconst mk = (name, draw) => { class App extends JodsElement { render() { return draw(); } } App.define(name); };\n' + drop(drop(s, "defineComponent"), "define").replace(/^define(Component)?\(/m, "mk(")],
  "persist: order": [/store comes first|store2?\.subscribe is not|Use persist\(storage/, (s) => (/from "jods\/persist"/.test(s) ? s.replace(/persist\((\w+), ("[^"]+")\)/, "persist(localStorage, $1, { key: $2 })") : s.replace(/persist\(("[^"]+"), (\w+)\)/, "persist($2, $1)").replace(/persist\(localStorage, (\w+), /, "persist($1, "))],
  "computed.value": [/no \.value|LEFT/, (s) => s.replace("${left.value}", "${left()}")],
  "undo and redo": [/past\.back|undo is not a function/, (s) => s.replace("past.undo()", "past.back()").replace("past.redo()", "past.forward()")],
  "key on the template": [/first tag|key is not a function/, (s) => s.replace(").key(card.id)", ")").replaceAll('<article class="card">', '<article key=${card.id} class="card">').replace('<form class="card"', '<form key=${card.id} class="card"')],
};
const drive = `
const wait = () => new Promise((r) => setTimeout(r, 30)), $ = (q) => document.querySelector(q), all = (q) => [...document.querySelectorAll(q)], need = (ok, what) => { if (!ok) throw new Error("TEST " + what); };
const add = async (text) => { const i = $("form input"); i.value = text; i.form.requestSubmit(); await wait(); };
const press = async (el) => { el.click(); await wait(); };
window.result = (async () => { try { await wait();
  if ($("todo-app")) { need($("h1"), "nothing on the page"); await add("one"); await add("two"); need(all("li").length === 2, "add"); need(/2 left/.test($("p").textContent), "LEFT " + $("p").textContent); await press($("li input")); need(/1 left/.test($("p").textContent), "LEFT after toggle"); 
    const by = (t) => all("button").find((b) => b.textContent.trim() === t); await press(all("li button")[0]); need(all("li").length === 1, "delete"); await press(by("Undo")); need(all("li").length === 2, "undo gave " + all("li").length + " rows"); await press(by("Undo")); need(/2 left/.test($("p").textContent), "undo of the toggle: " + $("p").textContent); await press(by("Redo")); need(/1 left/.test($("p").textContent), "redo"); }
  else { need($("section"), "nothing on the page"); await add("one"); await add("two"); need(all("section .card").length === 2, "add"); await press($("[aria-label='Move right']")); need(all("section")[1].querySelectorAll(".card").length === 1, "move"); await press(all("button").find((b) => b.textContent === "Edit")); const f = $("form.card"); need(f.elements.title.value === "two", "edit shows " + f.elements.title.value); f.elements.title.value = "three"; f.elements.notes.value = "n"; f.requestSubmit(); await wait(); need(/three/.test($(".card").textContent), "save"); await press(all("button").find((b) => b.textContent === "Delete")); need(all("section .card").length === 1, "deleted"); }
  await new Promise((r) => setTimeout(r, 150)); need(localStorage.length === 1, "saved nothing"); return "works"; } catch (e) { return e.message; } })();`;
for (const variant of process.argv[3].split(",")) for (let n = 1; n <= 5; n++) {
  let src = /```[jt]s\n([\s\S]*?)```/.exec(readFileSync(resolve(process.argv[2], n + ".md"), "utf8"))[1]; const steps = []; let end = "gave up";
  for (let round = 0; round < 12; round++) {
    let problem; try { const js = await bundle(variant, { stdin: { contents: src, loader: "ts", resolveDir: resolve(".") } }); const r = await inPage(js + "\n{" + drive + "}", `<!doctype html><body><todo-app></todo-app></body>`.replace("todo-app></todo-app", /todo-app/.test(src) ? "todo-app></todo-app" : "kanban-board></kanban-board")); if (r.result === "works") { end = "works"; break; } problem = r.errors.join("\n") + "\n" + (r.result || ""); } catch (e) { problem = e.errors ? e.errors.map((x) => x.text).join("\n") : e.message; }
    const hit = Object.keys(fixes).find((k) => fixes[k][0].test(problem) && fixes[k][1](src) !== src && !steps.some((s) => s.fix === k));
    if (!hit) { end = "STUCK: " + problem.slice(0, 300); break; }
    steps.push({ fix: hit, how: /Write:|Use persist\(/.test(problem) ? "says the line" : /TEST/.test(problem) && !/Error/.test(problem.replace(/TEST.*/, "")) ? "SILENT, seen on the page" : "error, no answer" }); src = fixes[hit][1](src);
  }
  console.log(variant.padEnd(10), n, end.padEnd(7), steps.length, "fixes:", steps.map((s) => s.fix + " (" + s.how + ")").join("; "));
}
