// Chrome cases for #447. node cases.cjs <bundles from build.sh> [variant]
const { chromium } = require("/opt/node-tools/node_modules/playwright");
const http = require("http"),
  fs = require("fs"),
  path = require("path");
const DIST = path.resolve(process.argv[2]),
  only = process.argv[3];
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const map = {
  jods: "index",
  "jods/element": "element",
  "jods/html": "html",
  "jods/history": "history",
  "jods/batch": "batch",
  "jods/persist/local": "persist-local",
  edit: "edit",
  draft: "draft",
};

const opts = (attr) =>
  "${['S','L'].map(o=>html`<option value=${o} " + attr + ">${o}</option>`)}";
const todoProp =
  'class TodoEdit extends JodsElement { static props = { todo: null }; render({ todo }) { return html`\n<form @submit=${e => todo.text = e.target.elements.text.value}>\n  <input name="text" @V@ />\n  <button>Save</button>\n</form>`; } }';
const saveAll = (reset) =>
  `const save = e => { const f = e.target.elements; if (f.name.value === "BAD") { s.error = "no"; return; } s.error = ""; s.name = f.name.value; s.n = f.n.valueAsNumber; s.size = f.size.value; s.on = f.on.checked; s.notes = f.notes.value; ${reset ? "e.target.reset();" : ""} };`;
const settings = (o) =>
  `class SettingsForm extends JodsElement { render() { ${saveAll(o.reset)} return html\`\${s.error}\${s.o}<form @submit=\${save}><input name="name" ${o.v("name")}><input name="n" type="number" ${o.v("n")}><select name="size" ${o.sel ?? o.v("size")}>${opts(o.opt ?? "")}</select><input name="on" type="checkbox" ${o.on}><textarea name="notes" ${o.ta ?? o.v("notes")}></textarea><button>Save</button></form>\`; } }`;
const dot = { v: (k) => `.value=\${s.${k}}`, on: ".checked=${s.on}" };
const attr = { v: (k) => `value=\${s.${k}}`, on: "?checked=${s.on}" };

const V = {
  "today .value=": {
    d: "base",
    todo: todoProp.replace("@V@", ".value=${todo.text}"),
    set: settings(dot),
  },
  "today value=": {
    d: "base",
    todo: todoProp.replace("@V@", "value=${todo.text}"),
    set: settings({
      ...attr,
      sel: "",
      opt: "?selected=${o===s.size}",
      ta: ".defaultValue=${s.notes}",
    }),
  },
  "today, three rules": {
    d: "base",
    key: true,
    todo: 'class TodoEdit extends JodsElement { static props = { todo: null }; render({ todo }) { const save = e => { todo.text = e.target.elements.text.value; e.target.reset(); }; return html`<form @submit=${save}><input name="text" value=${todo.text} /><button>Save</button></form>`; } }',
    set: settings({
      ...attr,
      reset: true,
      sel: "",
      opt: "?selected=${o===s.size}",
      ta: ".defaultValue=${s.notes}",
    }),
  },
  "today, key written directly": {
    d: "base",
    key: "direct",
    same: "today, three rules",
  },
  "k key written directly": {
    d: "k",
    key: "direct",
    same: "today, three rules",
  },
  "k key at the root of render()": {
    d: "k",
    todo: 'class TodoEdit extends JodsElement { static props = { todo: null }; render({ todo }) { const save = e => { todo.text = e.target.elements.text.value; e.target.reset(); }; return html`<form key=${todo.id} @submit=${save}><input name="text" value=${todo.text} /><button>Save</button></form>`; } }',
    same: "today, three rules",
  },
  "dk value= and key, no reset": { d: "dk", key: "direct", same: "d value=" },
  "ek value= and key, no reset": { d: "ek", key: "direct", same: "d value=" },
  "e value=": { d: "e", same: "d value=" },
  "a1 .value=": {
    d: "a1",
    todo: todoProp.replace("@V@", ".value=${todo.text}"),
    set: settings(dot),
  },
  "a2 .value=": {
    d: "a2",
    todo: todoProp.replace("@V@", ".value=${todo.text}"),
    set: settings(dot),
  },
  "b draft": {
    d: "base",
    todo: 'class TodoEdit extends JodsElement { static props = { todo: null }; draft = draft(() => this.todo); render({ draft }) { return html`<form @submit=${() => draft.save()}><input name="text" .value=${draft.text} @input=${e => draft.text = e.target.value} /><button>Save</button></form>`; } }',
    set:
      'class SettingsForm extends JodsElement { draft = draft(() => s); render({ draft: d }) { const save = () => { if (d.name === "BAD") { s.error = "no"; return; } s.error = ""; d.save(); }; return html`${s.error}${s.o}<form @submit=${save}><input name="name" .value=${d.name} @input=${e => d.name = e.target.value}><input name="n" type="number" .value=${d.n} @input=${e => d.n = e.target.valueAsNumber}><select name="size" .value=${d.size} @change=${e => d.size = e.target.value}>' +
      opts("") +
      '</select><input name="on" type="checkbox" .checked=${d.on} @change=${e => d.on = e.target.checked}><textarea name="notes" .value=${d.notes} @input=${e => d.notes = e.target.value}></textarea><button>Save</button></form>`; } }',
  },
  "c edit()": {
    d: "c",
    todo: 'class TodoEdit extends JodsElement { static props = { todo: null }; render({ todo }) { return html`<form ${edit(todo)}><input name="text" /><button>Save</button></form>`; } }',
    set:
      'class SettingsForm extends JodsElement { render() { const save = v => { if (v.name === "BAD") { s.error = "no"; return false; } s.error = ""; Object.assign(s, v); }; return html`${s.error}${s.o}<form ${edit(s, save)}><input name="name"><input name="n" type="number"><select name="size">' +
      opts("") +
      '</select><input name="on" type="checkbox"><textarea name="notes"></textarea><button>Save</button></form>`; } }',
  },
  "d value=": {
    d: "d",
    todo: todoProp.replace("@V@", "value=${todo.text}"),
    set: settings(attr),
  },
};

for (const v of Object.values(V))
  if (v.same) for (const k of ["todo", "set"]) v[k] ??= V[v.same][k];
const page = (
  v,
) => `import {store} from "jods";import {persist} from "jods/persist/local";import {history} from "jods/history";import {JodsElement} from "jods/element";import {html} from "jods/html";import {edit} from "edit";import {draft} from "draft";
const list = window.list = store({ sel: 3, todos: [{id:1,text:"one"},{id:2,text:"two"},{id:3,text:"three"},{id:4,text:"three"}] });
persist(list, "l" + location.search, { exclude: ["sel"] }); window.h = history(list);
const s = window.s = store({ name:"Pip", n:3, size:"S", on:false, notes:"hi", o:0, error:"" });
persist(s, "s" + location.search);
${v.todo}
TodoEdit.define("todo-edit");
${v.set}
SettingsForm.define("settings-form");
const c = window.c = store({ draft:"", up:"", num:"", o:0 });
class Controlled extends JodsElement { render() { return html\`\${c.o}<input id="cl" .value=\${c.draft} @input=\${e => c.draft = e.target.value}><button id="clear" @click=\${() => c.draft = ""}>Clear</button>
<input id="up" .value=\${c.up} @input=\${e => c.up = e.target.value.toUpperCase()}>
<input id="num" .value=\${c.num} @input=\${e => { c.num = e.target.value.replace(/\\D/g, ""); c.o++; }}>\`; } }
Controlled.define("c-c");
// A field without a listener that the app reads on Enter and clears by rendering
const q = window.q = store({ q:"", items:[] });
class Quick extends JodsElement { render() { return html\`<input id="quick" .value=\${q.q} @keydown=\${e => { if (e.key === "Enter") { q.items.push(e.target.value); q.q = ""; } }}>\${q.items.length}\`; } }
Quick.define("q-q");
class Quick2 extends JodsElement { render() { return html\`<form @submit=\${e => q.items.push(e.target.elements.t.value)}><input id="quick2" name="t" .value=\${q.q}></form>\${q.items.length}\`; } }
Quick2.define("q-2");
class Page extends JodsElement { render() { const todo = list.todos.find(t => t.id === list.sel); return html\`<ul>\${list.todos.map(todo => html\`<todo-edit key=\${todo.id} id=\${"r"+todo.id} .todo=\${todo}></todo-edit>\`)}</ul><main>${v.key === "direct" ? "<todo-edit key=${todo?.id} .todo=${todo}></todo-edit>" : v.key ? "${html`<todo-edit key=${todo?.id} .todo=${todo}></todo-edit>`}" : "<todo-edit .todo=${todo}></todo-edit>"}</main><settings-form></settings-form><c-c></c-c><q-q></q-q><q-2></q-2>\`; } }
Page.define("p-p");
document.body.append(document.createElement("p-p"));
class Hyd extends JodsElement { static hydrate = true; render() { const todo = list.todos[1]; return html\`<todo-edit .todo=\${todo}></todo-edit>\`; } }
window.hyd = () => Hyd.define("h-h");
window.ready = 1;`;

const T = "list.todos.map(t => t.id + ':' + t.text).join(' ')";
const cases = {};
const seven = (name, act, want = "2:two+mine", field = "two+mine") => {
  cases["7 " + name] = async (p, q) => {
    await p.click("#r2 input");
    await p.keyboard.press("End");
    await p.keyboard.type("+mine");
    await act(p, q);
    await wait(350);
    const v = await p.inputValue("#r2 input");
    await p.click("#r2 button");
    await wait(20);
    const t = await p.evaluate(T);
    return (
      (v === field && t.includes(want) && !/[134]:two/.test(t)) || v + " | " + t
    );
  };
};
const far = (code) => (p, q) => q.evaluate(code);
seven("same text", far("list.todos[1].text='THEIRS'"));
seven("another item", far("list.todos[2].text='THEIRS'"));
seven("new field on it", far("list.todos[1].done=true"));
seven("deletes the first", far("void list.todos.shift()"));
seven("adds in front", far("void list.todos.unshift({id:9,text:'nine'})"));
seven("reorders", far("void list.todos.push(list.todos.shift())"));
seven("undo", async (p) => {
  await p.evaluate("list.todos[0].text='x'");
  await wait(20);
  await p.evaluate("h.back()");
});
const ab = (from, to) => async (p) => {
  await p.evaluate(`list.sel=${from}`);
  await wait(20);
  await p.fill("main input", "mine");
  await p.evaluate(`list.sel=${to}`);
  await wait(20);
  await p.click("main button");
  await wait(20);
  const t = await p.evaluate(T);
  return !t.includes(to + ":mine") || t;
};
cases["A then B"] = ab(1, 2);
cases["A then B, same text"] = ab(3, 4);
cases["later change after Save"] = async (p, q) => {
  await p.fill("#r2 input", "mine");
  await p.click("#r2 button");
  await wait(350);
  await q.evaluate("list.todos[1].text='LATER'");
  await wait(350);
  const v = await p.inputValue("#r2 input");
  return v === "LATER" || v;
};
cases["Clear button"] = async (p) => {
  await p.fill("#cl", "abc");
  await wait(20);
  await p.click("#clear");
  await wait(20);
  return (await p.inputValue("#cl")) === "";
};
cases["each key, changed by the app"] = async (p) => {
  await p.click("#up");
  await p.keyboard.type("abc");
  await wait(20);
  return (await p.inputValue("#up")) === "ABC";
};
cases["each key, refused"] = async (p) => {
  await p.click("#num");
  await p.keyboard.type("1a2");
  await wait(20);
  const v = await p.inputValue("#num");
  return v === "12" || v;
};
cases["cleared on Enter"] = async (p) => {
  await p.fill("#quick", "abc");
  await p.press("#quick", "Enter");
  await wait(20);
  const v = await p.inputValue("#quick");
  return v === "" || v;
};
cases["add form that relied on the render to clear it"] = async (p) => {
  await p.fill("#quick2", "abc");
  await p.press("#quick2", "Enter");
  await wait(20);
  const v = await p.inputValue("#quick2");
  return v === "" || v;
};
cases["refused save"] = async (p) => {
  const S = "settings-form ";
  await p.fill(S + "[name=name]", "BAD");
  await p.fill(S + "[name=notes]", "long text");
  await p.click(S + "button");
  await wait(20);
  const v = await p.evaluate(
    "[...document.querySelectorAll('settings-form [name]')].map(e=>e.value).join() + '|' + s.name",
  );
  return v === "BAD,3,S,on,long text|Pip" || v;
};
const kinds = {
  number: ["n", "7", "9"],
  select: ["size", "L", "S"],
  checkbox: ["on", true, false],
  textarea: ["notes", "mine", "later"],
};
for (const [k, [name, mine, later]] of Object.entries(kinds))
  cases[k] = async (p, q) => {
    const el = p.locator(`settings-form [name=${name}]`);
    const get = () => (k === "checkbox" ? el.isChecked() : el.inputValue());
    if (k === "select") await el.selectOption(mine);
    else if (k === "checkbox") await el.click();
    else await el.fill(mine);
    await p.evaluate("s.o++");
    await wait(20);
    const a = await get();
    await p.click("settings-form button");
    await wait(350);
    const st = await p.evaluate(`s.${name}`);
    await q.evaluate(
      `s.${name}=${k === "number" ? later : JSON.stringify(later)}`,
    );
    await wait(350);
    const b = await get();
    const ok =
      a === mine && st === (k === "number" ? +mine : mine) && b === later;
    return ok || `typed ${a}, saved ${st}, later ${b}`;
  };
cases["app changes the focused field"] = async (p) => {
  await p.click("settings-form [name=name]");
  await p.evaluate("s.name='APP'");
  await wait(20);
  const v = await p.inputValue("settings-form [name=name]");
  return v === "APP" || v;
};
cases["hydrate: typed before the first change"] = async (p) => {
  await p.evaluate(
    "document.body.insertAdjacentHTML('beforeend', '<h-h><todo-edit><form><input name=text value=two><button>Save</button></form></todo-edit></h-h>'); hyd()",
  );
  await wait(20);
  await p.fill("h-h input", "mine");
  await p.evaluate("list.todos[1].done = true; list.todos = [...list.todos]");
  await wait(50);
  const v = await p.inputValue("h-h input");
  return v === "mine" || v;
};

(async () => {
  const srv = http.createServer((rq, r) => {
    const u = new URL(rq.url, "http://x"),
      v = V[Object.keys(V)[+u.pathname.split("/")[1]]];
    if (u.pathname.endsWith(".js")) {
      r.setHeader("content-type", "text/javascript");
      return r.end(
        fs.readFileSync(path.join(DIST, v.d, path.basename(u.pathname))),
      );
    }
    if (!v) return r.end();
    const base = `/${u.pathname.split("/")[1]}/`;
    r.setHeader("content-type", "text/html");
    r.end(
      `<!doctype html><script type="importmap">${JSON.stringify({ imports: Object.fromEntries(Object.entries(map).map(([k, f]) => [k, base + f + ".js"])) })}</script><body><script type="module">${page(v)}</script>`,
    );
  });
  await new Promise((r) => srv.listen(0, r));
  const b = await chromium.launch({ args: ["--no-sandbox"] });
  let k = 0;
  const sum = {};
  for (const [i, name] of Object.keys(V).entries()) {
    if (only && !name.includes(only)) continue;
    const ctx = await b.newContext();
    ctx.setDefaultTimeout(2000);
    const open = async () => {
      const p = await ctx.newPage();
      p.on("pageerror", (e) => console.log("  [pageerror]", e.message));
      return p;
    };
    const p = await open(),
      q = await open();
    const bad = [];
    let ok = 0;
    for (const [cn, fn] of Object.entries(cases)) {
      k++;
      for (const x of [q, p]) {
        await x.goto(`http://localhost:${srv.address().port}/${i}/?${k}`);
        await x.waitForFunction("window.ready");
      }
      await p.bringToFront();
      let res;
      try {
        res = await fn(p, q);
      } catch (e) {
        res = "ERR " + e.message.slice(0, 120);
      }
      if (res === true) ok++;
      else bad.push(`${cn} (${res})`);
    }
    console.log(
      `## ${name}: ${ok}/${Object.keys(cases).length}\n   ` + bad.join("\n   "),
    );
    await ctx.close();
  }
  await b.close();
  srv.close();
})();
