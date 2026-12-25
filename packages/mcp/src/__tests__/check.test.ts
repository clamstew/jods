import { describe, expect, it } from "vitest";
import { getJodsApi } from "../api.js";
import { checkJodsUsage } from "../check.js";
import { SUBPATHS } from "../constants.js";
import { EXPORTS } from "../exports.js";

function rules(snippet: string) {
  return checkJodsUsage({ snippet }).findings.map((item) => item.rule);
}

describe("check_jods_usage", () => {
  it("flags a function with arguments given to onUpdate() or subscribe()", () => {
    const made = 'import { store, onUpdate } from "jods";\nconst s = store({ a: 1 });\n';
    const found = (code: string) =>
      checkJodsUsage({ snippet: code }).findings.filter(({ rule }) => rule === "subscriber-arguments");
    for (const code of [
      "onUpdate(s, (state) => log(state.a));",
      "onUpdate(s, state => { log(state.a); });",
      "onUpdate(s, ({ a }) => log(a), { skipInitialCall: true });",
      "s.subscribe((state, previous) => log(previous.a));",
    ]) {
      expect(found(made + code), code).toMatchObject([{ severity: "error" }]);
    }
    // It may have other callers, such as an event
    expect(found(made + "function show(state) { log(state.a); }\nonUpdate(s, show);")).toMatchObject([{ severity: "warning" }]);
    expect(found(made + "const show = (state: any) => log(state.a);\ns.subscribe(show);")).toMatchObject([{ severity: "warning" }]);
    expect(found(made + "onUpdate(s, (state) => log(s.a));")).toMatchObject([{ severity: "warning" }]);
    expect(found(made + "onUpdate(s, (state) => log(s.state));")).toMatchObject([{ severity: "warning" }]);
    expect(found(made + "onUpdate(s, (state) => log(s.a));\ns.subscribe((state) => log(state.a));")).toMatchObject([{ severity: "error" }]);
    // From another file, but surely a store of jods
    const other = 'import { json, onUpdate } from "jods";\nimport { s } from "./stores";\n';
    expect(found(other + "onUpdate(s, (state) => log(state.a));")).toHaveLength(1);
    expect(found(other + "send(json(s));\ns.subscribe((state) => send(state));")).toHaveLength(1);
    for (const fine of [
      "onUpdate(s, () => log(s.a));",
      "onUpdate(s, (force = false) => draw(force));",
      "onUpdate(s, (force?: boolean) => draw(force));",
      "onUpdate(s, (...rest) => log(rest));",
      "onUpdate(s, function (this: void) { log(s.a); });",
      "onUpdate(s, show);", // from somewhere else
      "onUpdate(s, () => s.rows.forEach((row) => log(row)));",
    ]) {
      expect(found(made + fine), fine).toEqual([]);
    }
  });

  it("flags setState() of a store", () => {
    const made = 'import { store } from "jods";\nconst s = store({ a: 1 });\n';
    expect(rules(made + "s.setState({ a: 2 });")).toEqual(["set-state"]);
    expect(rules('import { history } from "jods/history";\nimport { s } from "./s";\nhistory(s);\ns.setState({ a: 2 });')).toEqual(["set-state"]);
    expect(rules(made + "s.a = 2;\nObject.assign(s, { a: 3 });")).toEqual([]);
  });

  it("knows which argument of sync() and persist() is the store", () => {
    for (const fine of [
      'import { sync } from "jods/sync";\nimport { socket, board } from "./s";\nsync(socket, board);\nsocket.subscribe((message) => log(message));\nsocket.setState({ typing: true });',
      'import { persist } from "jods/persist";\nimport { storage, app } from "./s";\npersist(storage, app, { key: "k" });\nstorage.subscribe((key, value) => log(key, value));',
    ])
      expect(rules(fine), fine).toEqual([]);
    for (const wrong of [
      'import { sync } from "jods/sync";\nimport { socket, app } from "./s";\nsync(socket, app);',
      'import { persist } from "jods/persist";\nimport { app } from "./s";\npersist(localStorage, app, { key: "k" });',
      'import { persist } from "jods/persist/local";\nimport { app } from "./s";\npersist(app, "k");',
      'import { persist } from "jods/persist/local";\nimport { app, KEY } from "./s";\npersist(app, KEY);',
    ])
      expect(rules(wrong + "\napp.subscribe((state) => log(state.a));"), wrong).toContain("subscriber-arguments");
  });

  it("leaves subscribe() and setState() of others alone", () => {
    const uses = "x.subscribe((value) => log(value));\nx.subscribe((state, previous) => log(state));\nx.setState({ a: 1 });";
    const jods = 'import { store, json } from "jods";\nconst s = store({ a: 1 });\nlog(json(s));\n';
    for (const from of [
      "", // nothing says what x is
      'import { x } from "./x";\n',
      'import { create } from "zustand";\nconst x = create(() => ({ a: 1 }));\n',
      'import { writable } from "svelte/store";\nconst x = writable(0);\n',
      'import { BehaviorSubject } from "rxjs";\nconst x = new BehaviorSubject(0);\n',
      'import { store as make } from "./redux";\nconst x = make();\n',
      'import { defineStore } from "jods/remix";\nconst x = defineStore({ name: "x", schema });\n',
    ]) {
      const found = rules(from + jods + uses);
      expect(found, from).not.toContain("subscriber-arguments");
      expect(found, from).not.toContain("set-state");
    }
    for (const code of [
      'import { useState } from "react";\nconst [state, setState] = useState(0);\nsetState((value) => value + 1);',
      "class A extends React.Component { go() { this.setState({ a: 1 }); } }",
      "const editor = new Editor({ onUpdate: ({ editor }) => log(editor) });",
      'import { onUpdate } from "./firebase";\nonUpdate(s, (change) => log(change));',
      "function each(s) { s.subscribe((value) => log(value)); }", // another s
    ]) {
      const found = rules(jods + code);
      expect(found, code).not.toContain("subscriber-arguments");
      expect(found, code).not.toContain("set-state");
    }
  });

  it("flags copying an object or array to change part of it", () => {
    for (const code of [
      "store.votes = { ...store.votes, [id]: 1 };",
      "app.todo.items = [...app.todo.items, item];",
      "const app = store({ items: [] });\napp.items = [...app.items, item];",
    ]) {
      expect(rules(code)).toContain("copied-to-change");
    }
    for (const code of [
      "this.items = [...this.items, item];", // static props: the right way
      "store.votes[id] = 1;",
      "store.copy = { ...store.votes };",
      `const list = document.querySelector("tag-list");\nlist.items = [...list.items, tag];`,
      "function send(options) { options.headers = { ...options.headers, a }; }",
    ]) {
      expect(rules(code)).not.toContain("copied-to-change");
    }
  });

  it("flags one object kept in two places of a saved store, when it is changed", () => {
    const saved = `import { store } from "jods";
import { persist } from "jods/persist/local";
const s = store({ rows: [], open: null });
persist(s, "rows");
`;
    for (const code of [
      "s.open = s.rows.find((row) => row.id === id);\ns.open.title = text;",
      "s.open = s.rows[i]!;\ns.open.count++;",
    ]) {
      expect(rules(saved + code)).toContain("same-object-twice");
    }
    for (const code of [
      "s.open = s.rows.find((row) => row.id === id);", // only read
      "s.open = s.names[i];", // may be a text
      "s.openId = s.rows[i].id;",
      "s.open = { ...s.rows[i] };\ns.open.title = text;",
      "s.open = s.rows[0];\ns.rows.shift();\ns.open.title = text;", // moved
      "s.open = s.rows[0];\ns.rows = s.rows.slice(1);\ns.open.title = text;",
      "s.open = s.rows[i];\ns.open = { ...s.open };\ns.open.title = text;", // copied
      "other.open = other.rows[0];\nother.open.title = text;", // not saved
      "s.open = other.rows[0];\ns.open.title = text;",
    ]) {
      expect(rules(saved + code)).not.toContain("same-object-twice");
    }
  });

  it("same-object-twice: not for a key that is left out of what is saved", () => {
    const saved = (options: string) => `import { store } from "jods";
import { persist } from "jods/persist/local";
const s = store({ rows: [], open: null });
persist(s, "rows", ${options});
s.open = s.rows[i];
s.open.title = text;`;
    expect(rules(saved('{ exclude: ["open"] }'))).not.toContain("same-object-twice");
    expect(rules(saved('{ include: ["rows"] }'))).not.toContain("same-object-twice");
    expect(rules(saved('{ exclude: ["draft"] }'))).toContain("same-object-twice");
  });

  it("flags json() and getState() in render(), not elsewhere", () => {
    const el = (render: string, other = "") =>
      `class A extends JodsElement { ${other} render() { ${render} } }`;
    expect(rules(el("return html`${json(s).a}`;"))).toContain("json-in-render");
    expect(rules(el("return html`${s.getState().a}`;"))).toContain("json-in-render");
    expect(rules(el("return html`${s.a}`;", "save() { post(s.getState()); }"))).not.toContain("json-in-render");
    // An element follows these
    const followed = ["json(s.rows).length", "s.rows.map((row) => json(row).a)"].map((value) => el(`return html\`\${${value}}\`;`));
    for (const call of ["json(s).a", "s.getState().a"]) followed.push(el(`return html\`\${${call}}\`;`, "stores = [other, s];"));
    // Not from jods
    followed.push(`import { JodsElement } from "jods/element"; import { createStore } from "redux"; const s = createStore(reducer); ${el("return html`${s.getState().a}`;")}`);
    for (const code of followed) expect(rules(code), code).not.toContain("json-in-render");
    expect(rules(el("return html`${json(s).a}`;", "stores = [other];"))).toContain("json-in-render");
    expect(
      rules("class A extends JodsElement { render({ user, size }) { return html`${json(s).a}`; } }")
    ).toContain("json-in-render");
    expect(
      rules(el("return html`${s.a}`;", "save() { post(json(s)); }"))
    ).not.toContain("json-in-render");
    expect(
      rules(el("return html`<a @click=${async () => (s.a = await res.json())}>x</a>`;"))
    ).not.toContain("json-in-render");
  });

  it("flags a list of templates that render() returns without html", () => {
    const found = (body: string) =>
      rules(`class A extends JodsElement { ${body} }`).includes("bare-list-in-render");
    expect(found("render() { return items.map((i) => html`<li key=${i.id}>${i.text}</li>`); }")).toBe(true);
    expect(
      found("render({ q }) { const l = items.filter((i) => { return i.ok; }); if (!l.length) return html`<p>-</p>`; return l.map((i) => html`<li>${i}</li>`); }")
    ).toBe(true);
    expect(found("render() { return html`<ul>${items.map((i) => html`<li>${i}</li>`)}</ul>`; }")).toBe(false);
    expect(found("render() { return html`${items.map((i) => html`<li>${i}</li>`)}`; }")).toBe(false);
    expect(
      found("render() { const rows = () => { return items.map((i) => html`<li>${i}</li>`); }; return html`<ul>${rows()}</ul>`; }")
    ).toBe(false);
    expect(
      found("rows() { return items.map((i) => html`<li>${i}</li>`); } render() { return html`${this.rows()}`; }")
    ).toBe(false);
    expect(found("render() { return items.map((i) => h('li', null, i)); }")).toBe(false);
    expect(found("render() { return items.map((i) => { const n = i.n; return html`<li>${n}</li>`; }); }")).toBe(true);
    for (const fine of [
      "return this.items.map((i) => i.id).includes(1) ? html`a` : html`b`;",
      "return Math.max(...xs.map((i) => i.n)) > 3 ? html`a` : html`b`;",
      "return this.frame(xs.map((i) => html`<li>${i}</li>`));",
      "return card(...xs.map((i) => html`<li>${i}</li>`));",
      "if (a) return xs.map((i) => h('li', null, i))\n return html`x`",
    ]) {
      expect(found(`render() { ${fine} }`), fine).toBe(false);
    }
  });

  it("flags a button that also sends a form nobody handles", () => {
    const found = (template: string, rest = "") =>
      rules(`class A extends JodsElement { render() { return html\`${template}\`; } }\n${rest}`).includes(
        "button-sends-form"
      );
    for (const wrong of [
      "<form><input /><button @click=${() => add()}>Add</button></form>",
      '<form class=${a > b ? "x" : "y"}>${open && html`<button class="b" @click=${add}>Add</button>`}</form>',
      '<form><button type="submit" @click=${add}>Add</button></form>',
      '<form><button title="a>b" disabled @click="${add}">Add</button></form>',
    ]) {
      expect(found(wrong), wrong).toBe(true);
    }
    for (const fine of [
      "<form @submit=${add}><button @click=${log}>Add</button></form>",
      '<form><button type="button" @click=${add}>Add</button></form>',
      "<form><button type=button @click=${add}>Add</button></form>",
      "<form><button type=${type} @click=${add}>Add</button></form>",
      '<form action="/go"><button @click=${log}>Go</button></form>',
      '<form method="dialog"><button @click=${log}>Close</button></form>',
      "<form><input /></form><button @click=${add}>Add</button>",
      "<form><button>Send</button></form>",
      '<form><button formaction="/b" @click=${log}>B</button></form>',
      "<form><button @click=${e => { e.preventDefault(); add(); }}>Add</button></form>",
      "<!-- <form> --><button @click=${add}>Add</button><!-- </form> -->",
      '<form><button @click="add">Vue</button></form>',
      "<formula-bar><button @click=${add}>Add</button></formula-bar>",
    ]) {
      expect(found(fine), fine).toBe(false);
    }
    expect(
      found("<form><button @click=${add}>Add</button></form>", 'el.addEventListener("submit", stop);')
    ).toBe(false);
  });

  it("flags imports that do not exist, and names the right entry", () => {
    const wrong = (code: string) =>
      checkJodsUsage({ snippet: code }).findings.filter((item) => item.rule === "wrong-import");
    expect(wrong('import { html } from "jods/web";\nhtml`x`;')).toHaveLength(1);
    expect(wrong('import { store, history } from "jods";')[0].suggestion).toContain('"jods/history"');
    expect(wrong('import { html, define } from "jods/html";')[0].suggestion).toContain('"jods/element"');
    for (const gone of ["jods/remix", "jods/react-router"]) {
      const [finding, ...more] = wrong(`import { defineStore, useJods } from "${gone}";`);
      expect(more).toEqual([]);
      expect(finding.message).toBe(`"${gone}" is gone since jods 5.0.`);
      expect(finding.suggestion).toContain("https://jods.run/guides/remix-react-router");
    }
    for (const fine of [
      'import { store, computed, json, diff, onUpdate, type Store } from "jods";',
      'import { JodsElement, define } from "jods/element";',
      'import { html, render } from "jods/html";',
      'import { html } from "jods/html/hydrate";',
      'import { useJods, persist } from "jods/react";',
      'import { persist } from "jods/persist/session";',
      'import { html } from "lit";',
    ]) {
      expect(wrong(fine), fine).toEqual([]);
    }
  });

  it("includes jods/html/hydrate in generated SUBPATHS", () => {
    expect(SUBPATHS).toContain("jods/html/hydrate");
    expect(EXPORTS["jods/html/hydrate"]).toEqual(expect.arrayContaining(["html", "render"]));
  });

  it("knows what the entries of the released jods export", () => {
    // After a release: scripts/use-release.mjs writes src/exports.ts.
    for (const subpath of SUBPATHS) {
      expect(EXPORTS[subpath]).toEqual(getJodsApi({ subpath }).exports.map(({ name }) => name));
    }
  }, 60_000);

  it("flags a function where define() needs a class", () => {
    const found = (call: string) =>
      rules(`import { define } from "jods/element";\n${call}`).includes("function-component");
    expect(found('define("todo-app", () => html`<p>x</p>`);')).toBe(true);
    expect(found('define("todo-app", props => html`<p>x</p>`);')).toBe(true);
    expect(found('define("todo-app", TodoApp);')).toBe(false);
    expect(found('define("todo-app", class extends JodsElement {});')).toBe(false);
  });

  it("flags history() before persist() of the same store", () => {
    const found = (code: string) => rules(code).includes("history-before-persist");
    const undo = "const todosHistory = history(todos);";
    expect(found(`${undo}\npersist(todos, "todos");`)).toBe(true);
    expect(found(`${undo}\npersist(localStorage, todos, { key: "a" });`)).toBe(true);
    expect(found(`persist(todos, "todos");\n${undo}`)).toBe(false);
    expect(found(`${undo}\npersist(settings, "todos");`)).toBe(false);
    expect(found(`persist(todos, "a");\n${undo}\nconst stop = persist(ui, "ui");`)).toBe(false);
  });

  it("reads short functions with and without the optional parentheses", () => {
    const el = (render: string, field = "") =>
      `const note = store({ text: "", rows: [] });\nconst noteHistory = history(note);\nclass A extends JodsElement {\n  ${field}\n  render() { ${render} } }`;
    for (const [rule, ...forms] of [
      [
        "bare-list-in-render",
        el("return note.rows.map((row) => html`<li>${row}</li>`);"),
        el("return note.rows.map(row => html`<li>${row}</li>`);"),
      ],
      [
        "copied-to-change",
        el("return html`<a @click=${() => (note.rows = [...note.rows, 1])}>+</a>`;"),
        el("return html`<a @click=${() => note.rows = [...note.rows, 1]}>+</a>`;"),
      ],
      [
        "subscriber-arguments",
        "onUpdate(note, (state) => { log(state.text); });",
        "onUpdate(note, state => { log(state.text); });",
      ],
    ]) {
      for (const code of forms) expect(rules(code), code).toContain(rule);
    }
  });

  it("flags unnecessary store declarations on JodsElement", () => {
    const findings = rules(`
      class XCounter extends JodsElement {
        store = counter;
        render() { this.textContent = String(counter.count); }
      }
    `);
    expect(findings).toContain("unnecessary-store-declaration");
    expect(
      rules(`const store = makeStore();
      class A extends JodsElement {
        static props = { store: null };
        render() { const store = pick(); return html\`<b>x</b>\`; }
      }`)
    ).not.toContain("unnecessary-store-declaration");
  });

  it("flags define placed before static props or shadow", () => {
    const findings = rules(`
      class XBadge extends JodsElement {
        static { this.define("x-badge"); }
        static props = { label: "" };
        static shadow = true;
      }
    `);
    expect(findings).toContain("define-before-static-fields");
  });

  it("flags define placed before static hydrate", () => {
    const findings = rules(`
      class XBadge extends JodsElement {
        static { this.define("x-badge"); }
        static hydrate = true;
      }
    `);
    expect(findings).toContain("define-before-static-fields");
  });

  it("flags unused jods imports", () => {
    const findings = rules(`
      import { h } from "jods/h";
      import { store } from "jods";
      const counter = store({ count: 0 });
    `);
    expect(findings).toContain("unused-jods-import");
  });

  it("flags jods/h form controls inside render", () => {
    const findings = rules(`
      import { h } from "jods/h";
      class NameField extends JodsElement {
        render() {
          return h("input", { value: this.name });
        }
      }
    `);
    expect(findings).toContain("h-recreates-form-controls");
    expect(
      rules(`class NameField extends JodsElement {
        input = h("input");
        build(root) { root.append(this.input, h("select")); }
        render() { this.input.value = user.name; }
      }`)
    ).not.toContain("h-recreates-form-controls");
    expect(
      rules(`class Rows extends JodsElement {
        render({ ul }) { reconcileList(ul, rows, r => r.id, (r, i, li) => li ?? h("li", null, h("input"))); }
      }`)
    ).not.toContain("h-recreates-form-controls");
  });

  it("flags mixed h and html helpers", () => {
    const findings = rules(`
      import { h } from "jods/h";
      import { html } from "jods/html";
      class Mixed extends JodsElement {
        render() {
          return html\`<b>\${h("span")}</b>\`;
        }
      }
    `);
    expect(findings).toContain("mixed-h-and-html");
  });

  it("sees a store that has a type", () => {
    expect(
      rules(`const cart: Store<Cart> = store({ lines: [] });
cart.lines = [...cart.lines, line];`)
    ).toContain("copied-to-change");
  });

  it("flags an own this.signal", () => {
    const code = (line: string) =>
      `import { JodsElement } from "jods/element";
class Live extends JodsElement { onconnect() { ${line} } render() { return ""; } }`;
    expect(rules(code("this.signal = new AbortController().signal;"))).toContain("assigned-signal");
    expect(rules(code("if (this.signal === other) go(this.signal);"))).not.toContain("assigned-signal");
  });

  it("names the smaller entry for localStorage", () => {
    expect(rules(`import { persist } from "jods/persist"; persist(store);`)).toContain(
      "persist-adapter"
    );
    const full = (call: string) => rules(`import { persist } from "jods/persist"; ${call}`);
    expect(full('persist(localStorage, todos, { key: "todos" });')).toContain("persist-adapter");
    expect(full('persist(myStorage, todos, { key: "todos" });')).not.toContain("persist-adapter");
  });

  it("returns structured findings", () => {
    const result = checkJodsUsage({
      snippet: `onUpdate(counter, (state) => { log(state.count); });`,
    });
    expect(result.ok).toBe(false);
    expect(result.findings[0]).toEqual(
      expect.objectContaining({
        severity: expect.any(String),
        rule: expect.any(String),
        message: expect.any(String),
        suggestion: expect.any(String),
      })
    );
  });

  const I = `import { store } from "jods";
import { JodsElement } from "jods/element";
import { html } from "jods/html";
`;
  const inRender = (template: string, rest = "") =>
    `${I}const s = store({ a: 1, items: [] });
class A extends JodsElement { render() { return html\`${template}\`; } }
A.define("a-a");
${rest}`;

  it("answers quickly, or says why not", () => {
    const start = performance.now();
    for (const part of ["a.subscribe(b);", "onUpdate(a, (b) => a);", "html`<form ", "<button ", "a.", "/*", "<!--", "import {", "class A extends JodsElement {"]) {
      try {
        checkJodsUsage({ snippet: part.repeat(95_000 / part.length) });
      } catch (error) {
        expect(String(error)).toMatch(/Not checked/);
      }
    }
    expect(performance.now() - start).toBeLessThan(10_000);
    expect(() => checkJodsUsage({ snippet: "a ".repeat(100_000) })).toThrow(/one source file at a time/);
  });

  it("flags names that an entry does not export, with what it has", () => {
    const wrong = (code: string) =>
      checkJodsUsage({ snippet: code }).findings.filter((item) => item.rule === "wrong-import");
    expect(wrong('import { useStore } from "jods/react";\nuseStore();')[0].suggestion).toContain("useJods");
    expect(wrong('import { signal, effect } from "jods";\nsignal(effect);')).toHaveLength(2);
    expect(wrong('import jods from "jods";\njods.store();')).toHaveLength(1);
    expect(wrong('export { signal } from "jods";')).toHaveLength(1);
    for (const fine of [
      'import * as jods from "jods";\njods.store({});',
      'import type { Store } from "jods";\nexport type { Store };',
      'import { store as create } from "jods";\ncreate({});',
      'export * from "jods/html";',
    ]) {
      expect(rules(fine), fine).toEqual([]);
    }
  });

  it("flags a computed that is read like a function or a signal", () => {
    const code = (read: string, body = "s.a * 2") =>
      `import { computed, store } from "jods";\nconst s = store({ a: 1, total: computed(() => ${body}) });\n${read}`;
    expect(rules(code("log(s.total());"))).toEqual(["computed-read"]);
    expect(rules(code("log(s.total.value);"))).toEqual(["computed-read"]);
    expect(rules(code("log(s.total, s.total.toFixed(2), s.a.value);"))).toEqual([]);
    expect(rules(code("log(s.total());", "s.list.reduce((sum, item) => sum + item.price, 0)"))).toEqual(["computed-read"]);
    // The result can have a `value`, or be a function.
    for (const result of ["({ value: s.a })", "(x) => x * s.a", "s.options[s.a]", "s.options.find((o) => o.id === s.a)", "pick(s)"]) {
      expect(rules(code("log(s.total.value, s.total(3));", result)), result).toEqual([]);
    }
  });

  it("flags wrong arguments of persist()", () => {
    const code = (entry: string, call: string) => `import { persist } from "${entry}";\n${call}`;
    for (const [entry, call] of [
      ["jods/persist/local", 'persist(localStorage, s, { key: "a" });'],
      ["jods/persist/session", 'persist("a", s);'],
      ["jods/persist", 'persist(s, "a");'],
    ]) {
      expect(rules(code(entry, call)), call).toContain("persist-arguments");
    }
    for (const [entry, call] of [
      ["jods/persist/local", 'persist(s, "a");'],
      ["jods/persist", 'persist(myStorage, s, { key: "a" });'],
      ["./persist", 'persist("a", s);'],
    ]) {
      expect(rules(code(entry, call)), call).toEqual([]);
    }
  });

  it("flags a function given to JodsElement.define(), also by name", () => {
    const found = (code: string) => rules(`${I}${code}`).includes("function-component");
    expect(found('JodsElement.define("a-a", () => html`x`);')).toBe(true);
    expect(rules('import { define } from "jods/element";\nconst App = () => "";\ndefine("a-a", App);')).toEqual([
      "function-component",
    ]);
    expect(rules('import { define } from "jods/element";\ndefine("a-a", { render() {} });')).toEqual(["function-component"]);
    expect(checkJodsUsage({ snippet: 'import { defineComponent } from "jods/web";\ndefineComponent("a-a", {});' }).findings[0].suggestion).toContain(
      "class MyApp extends JodsElement"
    );
    expect(rules('import { define } from "./registry";\ndefine("a-a", () => 1);')).toEqual([]);
  });

  it("flags onclick=${...} in a jods template", () => {
    expect(rules(inRender("<button onclick=${() => s.a++}>${s.a}</button>"))).toEqual(["on-attribute"]);
    expect(rules(inRender('<button onClick="${() => s.a++}">${s.a}</button>'))).toEqual(["on-attribute"]);
    expect(rules(inRender("<x-y once=${s.a} @click=${() => s.a++}>Turn on=${s.a}</x-y>"))).toEqual([]);
  });

  it("flags a class that a whole file does not register", () => {
    const file = `${I}const s = store({ a: 1 });\nclass A extends JodsElement { render() { return html\`\${s.a}\`; } }\n`;
    expect(rules(file)).toEqual(["missing-define"]);
    expect(rules(file.replace("class A", "export class A"))).toEqual([]);
    expect(rules(`${file}customElements.define("a-a", A);`)).toEqual([]);
    expect(rules(`${file}export { A };`)).toEqual([]);
    expect(rules(file.replace("{ render", '{ static { this.define("a-a"); } render'))).toEqual([]);
    expect(rules("class A extends JodsElement { render() { return html`x`; } }")).toEqual([]);
  });

  it("follows a bare list through a variable", () => {
    const found = (body: string) =>
      rules(`class A extends JodsElement { render() { ${body} } }`).includes("bare-list-in-render");
    expect(found("const rows = xs.map((x) => html`<li>${x}</li>`); return rows;")).toBe(true);
    expect(found("return [html`a`, html`b`];")).toBe(true);
    expect(found("const rows = xs.map((x) => html`<li>${x}</li>`); return html`<ul>${rows}</ul>`;")).toBe(false);
    expect(found("const rows = xs.map((x) => x.name); return rows;")).toBe(false);
  });

  it("sees history() before persist() over several lines and in a function", () => {
    const found = (code: string) => rules(code).includes("history-before-persist");
    expect(found('const h = history(doc);\npersist(\n  doc,\n  "doc",\n);')).toBe(true);
    expect(found('function init() {\n  const h = history(doc);\n  persist(doc, "doc");\n}')).toBe(true);
    expect(found('persist(\n  doc,\n  "doc"\n);\nconst h = history(doc);\npersist(doc, "b");')).toBe(false);
    expect(found('const h = history(doc);\nexport function start() {\n  persist(doc, "doc");\n}')).toBe(false);
  });

  it("allows json() in a handler inside render()", () => {
    const code = (template: string) => inRender(template).replace("{ store }", "{ json, store }");
    expect(rules(code("<button @click=${() => copy(json(s))}>${s.a}</button>"))).toEqual([]);
    expect(rules(code("${s.items.map((item) => json(s).a)}"))).toEqual(["json-in-render"]);
  });

  it("looks for h and html in one component, not in one file", () => {
    const two = `${I}import { h } from "jods/h";
const s = store({ a: 1 });
class A extends JodsElement { render() { return html\`\${s.a}\`; } }
class B extends JodsElement { b = h("b"); render({ b }) { b.textContent = s.a; } }
A.define("a-a"); B.define("b-b");`;
    expect(rules(two)).toEqual([]);
    expect(rules(inRender("${s.a}", 'import { h, render } from "preact";\nrender(h("p", null), root);'))).toEqual([]);
  });

  it("allows a new list made from the old one", () => {
    for (const line of [
      "s.items = [...new Set([...s.items, x])];",
      "s.items = [...s.items].sort();",
      "s.items = [...s.items.filter((item) => item.ok)];",
      "window.config.list = [...window.config.list, x];",
    ]) {
      expect(rules(`const s = store({ items: [] });\n${line}`), line).toEqual([]);
    }
  });

  it("does not guess what an imported handler does", () => {
    const template = "<form><button @click=${save}>Add</button></form>";
    expect(rules(inRender(template))).toContain("button-sends-form");
    expect(rules(inRender(template, 'import { save } from "./save";'))).toEqual([]);
  });

  it("names a method that every element has already", () => {
    const code = (member: string) => `class TodoList extends JodsElement { ${member} render() { return html\`<p></p>\`; } }`;
    expect(rules(code("remove(id) { this.gone = id; }"))).toContain("element-method");
    expect(rules(code("remove = id => { this.gone = id; };"))).toContain("element-method");
    for (const fine of ["removeItem(id) { this.gone = id; }", "static remove(id) {}", "remove() { stop(); super.remove(); }"]) {
      expect(rules(code(fine)), fine).not.toContain("element-method");
    }
    expect(rules("class Cart { remove(id) { this.gone = id; } }\nstore({});")).not.toContain("element-method");
  });

  it("skips a file of other packages, and checks a part of a file", () => {
    const wrong = "onUpdate(s, (state) => log(state.a));";
    expect(checkJodsUsage({ snippet: `import { s } from "other";\n${wrong}` })).toEqual({
      findings: [],
      ok: true,
      note: "Not checked: this file does not import jods.",
    });
    for (const start of ["", 'import { s } from "./stores";\n', 'import "other";\nconst { json } = await import("jods");\n']) {
      expect(rules(start + wrong), start).toContain("subscriber-arguments");
    }
  });

  it("sees jods from a CDN", () => {
    const { note } = checkJodsUsage({ snippet: 'import { store } from "https://esm.sh/jods@4.5.0";' });
    expect(note).not.toContain("does not import jods");
  });

  it("flags values taken out of history(), but not its methods", () => {
    const found = (code: string) => rules(code).includes("history-apart");
    for (const value of ["canUndo", "canRedo", "canBack: can", "undo, currentIndex", "entries: steps"]) {
      expect(found(`const { ${value} } = history(doc);`), value).toBe(true);
    }
    for (const fine of [
      "const { undo, redo, travelTo, flush, clear, destroy } = history(doc);",
      "const { back: undo } = history(doc);",
      "const past = history(doc);\nconst { undo } = past;\nlog(past.canUndo);",
      'import { history } from "./router";\nconst { entries } = history(doc);',
    ]) {
      expect(found(fine), fine).toBe(false);
    }
  });

  it("flags a key that is not on the first element of its template", () => {
    const found = (template: string) => rules(inRender(template)).includes("key-inside-markup");
    // It works from 5.0 on, but not in jods/html/hydrate
    const inside = inRender("<main><todo-edit key=${s.id} .todo=${s}></todo-edit></main>");
    expect(checkJodsUsage({ snippet: inside }).findings).toMatchObject([{ severity: "info" }]);
    expect(checkJodsUsage({ snippet: inside.replace("jods/html", "jods/html/hydrate") }).findings).toMatchObject([{ severity: "warning" }]);
    expect(found("<main><todo-edit key=${s.id} .todo=${s}></todo-edit></main>")).toBe(true);
    expect(found("<p>${s.a}</p><todo-edit .todo=${s} key=${s.id}></todo-edit>")).toBe(true);
    for (const fine of [
      "<main>${html`<todo-edit .todo=${s} key=${s.id}></todo-edit>`}</main>",
      "<ul>${s.items.map((item) => html`\n  <!-- <b> --><li class=${item.a} key=${item.id}><b>${item.a}</b></li>`)}</ul>",
      "<main><api-form .key=${s.id} data-key=${s.id}></api-form></main>",
      '<label>Link</label><p title="a > b">https://example.com/?a=1& key="${s.id}"</p>',
    ]) {
      expect(found(fine), fine).toBe(false);
    }
  });

  it("flags html`...`.key()", () => {
    expect(rules(inRender("${s.items.map((item) => html`<li>${item}</li>`.key(item.id))}"))).toContain("key-method");
    expect(rules(inRender("${s.items.map((item) => html`<li key=${item.id}>${item.key()}</li>`)}"))).toEqual([]);
  });

  it("reads the scripts of a page", () => {
    const page = (script: string) => `<!doctype html>\n<p>It's</p>\n<script type="module">\n${script}\n</script>`;
    expect(rules(page('import { signal } from "jods";\nsignal(1);'))).toEqual(["wrong-import"]);
    expect(rules(page('import { store } from "jods";\nstore({});'))).toEqual([]);
  });

  it("says that no finding is no proof", () => {
    expect(checkJodsUsage({ snippet: "" })).toMatchObject({ ok: true, note: expect.stringContaining("no proof") });
  });

  it("scans multiple files under paths / projectDir", async () => {
    const { mkdtempSync, writeFileSync, mkdirSync, rmSync } = await import("node:fs");
    const { join } = await import("node:path");
    const { tmpdir } = await import("node:os");
    const root = mkdtempSync(join(tmpdir(), "jods-check-"));
    try {
      mkdirSync(join(root, "src"));
      mkdirSync(join(root, "node_modules", "ignore-me"), { recursive: true });
      writeFileSync(
        join(root, "src", "ok.ts"),
        'import { store } from "jods";\nconst s = store({ a: 1 });\ns.a = 2;\n'
      );
      writeFileSync(
        join(root, "src", "bad.tsx"),
        'import { store } from "jods";\nconst s = store({ a: 1 });\ns.setState({ a: 2 });\n'
      );
      writeFileSync(
        join(root, "node_modules", "ignore-me", "evil.js"),
        'import { signal } from "jods";\nsignal(1);\n'
      );
      writeFileSync(join(root, "readme.md"), "not code");

      const scanned = checkJodsUsage({ projectDir: root });
      expect(scanned.files?.map((file) => file.path).sort()).toEqual(["src/bad.tsx", "src/ok.ts"]);
      expect(scanned.files?.find((file) => file.path === "src/ok.ts")?.ok).toBe(true);
      expect(scanned.files?.find((file) => file.path === "src/bad.tsx")?.findings).toMatchObject([
        { rule: "set-state" },
      ]);
      expect(scanned.ok).toBe(false);

      const byPath = checkJodsUsage({
        projectDir: root,
        paths: ["src/ok.ts", "src/bad.tsx"],
      });
      expect(byPath.files).toHaveLength(2);
      expect(byPath.findings.some((item) => item.message.includes("src/bad.tsx"))).toBe(true);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  it("reports missing projectDir and paths instead of a false-clean result", () => {
    const missingDir = checkJodsUsage({ projectDir: "/tmp/jods-check-missing-dir-does-not-exist" });
    expect(missingDir.ok).toBe(false);
    expect(missingDir.findings).toMatchObject([{ rule: "missing-path", severity: "error" }]);

    const missingPath = checkJodsUsage({
      projectDir: process.cwd(),
      paths: ["definitely-missing-jods-file.ts"],
    });
    expect(missingPath.ok).toBe(false);
    expect(missingPath.findings.some((item) => item.rule === "missing-path")).toBe(true);
  });
});
