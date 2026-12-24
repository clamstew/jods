import { describe, expect, it } from "vitest";
import { getJodsApi } from "../api.js";
import { checkJodsUsage } from "../check.js";
import { JODS_VERSION, SUBPATHS } from "../constants.js";
import { EXPORTS } from "../exports.js";

function rules(snippet: string) {
  return checkJodsUsage({ snippet }).findings.map((item) => item.rule);
}

describe("check_jods_usage", () => {
  it("flags snapshot mutation inside subscribe", () => {
    const findings = rules(`
      counter.subscribe((state, prevState) => {
        state.count = 1;
      });
    `);
    expect(findings).toContain("subscribe-snapshot-mutation");
  });

  it("asks for batch() only when something listens per write", () => {
    const writes = `user.name = "Grace";\nuser.age = 40;`;
    expect(rules(writes)).not.toContain("missing-batch");
    expect(rules(`onUpdate(user, save);\n${writes}`)).toContain("missing-batch");
    expect(
      rules(`onUpdate(user, save);\nbatch(user, () => {\n${writes}\n});`)
    ).not.toContain("missing-batch");
    for (const code of [
      `history(user, { throttleMs: 300 });\n${writes}`,
      `sync(socket, user);\n${writes}`, // sync groups writes itself
      `onUpdate(user, save);\nuser.name = "Grace";\n}\nfunction b() {\nuser.age = 40;`,
      `onUpdate(user, save);\nbadge.textContent = "a";\nbadge.className = "b";`,
    ]) {
      expect(rules(code)).not.toContain("missing-batch");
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

  it("flags one undo step per key", () => {
    const code = (call: string) => `${call};\nhtml\`<input @input=\${set} />\``;
    expect(rules(code("history(note)"))).toContain("undo-step-per-key");
    expect(rules(code("history(note, { throttleMs: 300 })"))).not.toContain(
      "undo-step-per-key"
    );
    for (const code of [
      "history(board);\nhtml`<input @input=${(e) => (search.text = e.target.value)} />`",
      "history(todos);\n<input type=\"checkbox\" onChange={() => (todo.done = !todo.done)} />",
    ]) {
      expect(rules(code)).not.toContain("undo-step-per-key");
    }
  });

  it("flags json() in render(), not elsewhere", () => {
    const el = (render: string, other = "") =>
      `class A extends JodsElement { ${other} render() { ${render} } }`;
    expect(rules(el("return html`${json(s).a}`;"))).toContain("json-in-render");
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
    for (const fine of [
      'import { store, computed, json, diff, onUpdate, type Store } from "jods";',
      'import { JodsElement, define } from "jods/element";',
      'import { html, render } from "jods/html";',
      'import { useJods, persist } from "jods/react";',
      'import { persist } from "jods/persist/session";',
      'import { html } from "lit";',
    ]) {
      expect(wrong(fine), fine).toEqual([]);
    }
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
        "undo-step-per-key",
        el("return html`<input @input=${(e) => (note.text = e.target.value)} />`;"),
        el("return html`<input @input=${e => note.text = e.target.value} />`;"),
      ],
      [
        "undo-step-per-key",
        el("return html`<input @input=${(e) => this.set(e.target.value)} />`;", "set = (v) => (note.text = v);"),
        el("return html`<input @input=${e => this.set(e.target.value)} />`;", "set = v => note.text = v;"),
      ],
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
        "subscribe-snapshot-mutation",
        "note.subscribe((state) => { state.text = 1; });",
        "note.subscribe(state => { state.text = 1; });",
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

  it("flags open DSD markup without static shadow", () => {
    const findings = rules(`
      class Counter extends JodsElement {
        render() { this.textContent = "0"; }
      }
      const html = \`<counter-el><template shadowrootmode="open"><b>0</b></template></counter-el>\`;
    `);
    expect(findings).toContain("open-dsd-without-shadow");
  });

  it("flags in-place static props mutation", () => {
    const findings = rules(`
      class ItemList extends JodsElement {
        static props = { items: [] };
        add(item) { this.items.push(item); }
      }
    `);
    expect(findings).toContain("static-props-inplace-mutation");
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

  it("prefers throttleMs on jods/sync", () => {
    const code = (option: string) =>
      `import { sync } from "jods/sync"; sync(socket, state, { ${option}: 100 });`;
    expect(rules(code("throttle"))).toContain("sync-throttle");
    expect(rules(code("throttleMs"))).not.toContain("sync-throttle");
  });

  it("looks at every pair of writes, and only at stores with a listener", () => {
    const code = (body: string) => `import { store, onUpdate } from "jods";
const ui = store({ a: 0, b: 0 });
const cart = store({ count: 0, total: 0, rows: [{}, {}] });
${body}`;
    const listen = "onUpdate(cart, save);\n";
    for (const writes of [
      "  cart.count += 1;\n  cart.total += 5;",
      "  cart.rows[0].n = 1;\n  cart.rows[1].n = 2;",
      "  cart.count = 0;\n  // and the total\n  cart.total = 0;",
      "  ui.a = 1;\n  ui.b = 1;\n  go();\n  cart.count = 0;\n  cart.total = 0;",
    ]) {
      expect(rules(code(`${listen}function f() {\n${writes}\n}`))).toContain("missing-batch");
    }
    // Before the listener exists, nobody hears the writes.
    expect(rules(code(`cart.count = 1;\ncart.total = 5;\n${listen}`))).not.toContain("missing-batch");
  });

  it("flags typing into a recorded store only when the text goes there", () => {
    const code = (body: string) => `import { store } from "jods";
import { history } from "jods/history";
const doc = store({ title: "", plan: "" });
const docHistory = history(doc);
${body}`;
    for (const body of [
      "const change = (e) => {\n  doc.title = e.target.value;\n};\nexport const F = () => <input onChange={change} />;",
      'input.addEventListener("input", () => {\n  doc.title = input.value;\n});',
      "export const F = ({ change }) => <input onChange={change} />;",
    ]) {
      expect(rules(code(body))).toContain("undo-step-per-key");
    }
    for (const body of [
      "onInput = (e) => {\n  this.draft = e.target.value;\n};\nhtml`<input @input=${this.onInput} />`;",
      "html`<input type=range @input=${(e) => docHistory.travelTo(Number(e.target.value))} />`;",
      "<select onChange={(e) => (doc.plan = e.target.value)}></select>;",
    ]) {
      expect(rules(code(body))).not.toContain("undo-step-per-key");
    }
  });

  it("sees a store that has a type, and props after a nested default", () => {
    expect(
      rules(`const cart: Store<Cart> = store({ lines: [] });
cart.lines = [...cart.lines, line];`)
    ).toContain("copied-to-change");
    expect(
      rules(`class T extends JodsElement {
  static props = { options: { max: 5 }, tags: [] };
  add(tag) { this.tags.push(tag); }
}`)
    ).toContain("static-props-inplace-mutation");
  });

  it("flags an own this.signal", () => {
    const code = (line: string) =>
      `import { JodsElement } from "jods/element";
class Live extends JodsElement { onconnect() { ${line} } render() { return ""; } }`;
    expect(rules(code("this.signal = new AbortController().signal;"))).toContain("assigned-signal");
    expect(rules(code("if (this.signal === other) go(this.signal);"))).not.toContain("assigned-signal");
  });

  it("emits transport and adapter reminders", () => {
    expect(rules(`import { stream } from "jods/stream";`)).toContain("stream-transport");
    expect(rules(`import { sync } from "jods/sync";`)).toContain("sync-transport");
    expect(rules(`import { persist } from "jods/persist"; persist(store);`)).toContain(
      "persist-adapter"
    );
    const full = (call: string) => rules(`import { persist } from "jods/persist"; ${call}`);
    expect(full('persist(localStorage, todos, { key: "todos" });')).toContain("persist-adapter");
    expect(full('persist(myStorage, todos, { key: "todos" });')).not.toContain("persist-adapter");
  });

  it("returns structured findings", () => {
    const result = checkJodsUsage({
      snippet: `state.subscribe((snap) => { snap.count = 1; });`,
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

  it("knows a comparison from a change in subscribe(), and jods from RxJS", () => {
    const found = (code: string) => rules(code).includes("subscribe-snapshot-mutation");
    expect(found('s.subscribe((state) => { if (state.status === "done") go(); });')).toBe(false);
    expect(found("s.subscribe((state) => { this.hidden = state.user.role !== x; });")).toBe(false);
    expect(found("const clicks = new Subject();\nclicks.subscribe((e) => { e.target.value = 1; });")).toBe(false);
    expect(found('import { of$ } from "./a";\nimport "rxjs";\nof$.subscribe((e) => { e.a.b = 1; });')).toBe(false);
    expect(found("s.subscribe((state) => { state.items[0].done = true; });")).toBe(true);
    expect(found("s.subscribe((state) => { state.items.push(1); });")).toBe(true);
  });

  it("does not call push() on a list from a store an error", () => {
    const card = `${I}class A extends JodsElement {
  static props = { items: [] };
  add(x) { this.items.push(x); }
  render({ items }) { return html\`<b>\${items.length}</b>\`; }
}
A.define("a-a");`;
    const [finding] = checkJodsUsage({ snippet: card.replace("import { store }", "// import { store }") }).findings;
    expect(finding).toMatchObject({ rule: "static-props-inplace-mutation", severity: "info" });
    const used = `${card}\nconst s = store({ items: [] });\nhtml\`<a-a .items=\${s.items}></a-a>\`;`;
    expect(rules(used)).toEqual([]);
  });

  it("answers quickly, or says why not", () => {
    const start = performance.now();
    for (const part of ["html`<form ", "<button ", "a.", "/*", "<!--", "import {", "class A extends JodsElement {"]) {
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

  it("flags names that the released jods does not have yet", () => {
    const code = 'import { history } from "jods/history";\nconst past = history(doc);\npast.undo();\nother.redo();';
    const found = JODS_VERSION.startsWith("4.5.") ? ["newer-name"] : [];
    expect(rules(code)).toEqual(found);
    expect(checkJodsUsage({ snippet: code }, "repo").findings).toEqual([]);
  });

  it("flags a computed that is read like a function or a signal", () => {
    const code = (read: string, body = "s.a * 2") =>
      `import { computed, store } from "jods";\nconst s = store({ a: 1, total: computed(() => ${body}) });\n${read}`;
    expect(rules(code("log(s.total());"))).toEqual(["computed-read"]);
    expect(rules(code("log(s.total.value);"))).toEqual(["computed-read"]);
    expect(rules(code("log(s.total, s.total.toFixed(2), s.a.value);"))).toEqual([]);
    expect(rules(code("log(s.total.value);", "({ value: s.a })"))).toEqual([]);
    expect(rules(code("log(s.total(1));", "(x) => x * s.a"))).toEqual([]);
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
    expect(rules(code("${s.items.map((item) => json(item).a)}"))).toEqual(["json-in-render"]);
  });

  it("sees a <select> over several lines", () => {
    const code = (field: string) =>
      `import { store } from "jods";\nimport { history } from "jods/history";\nconst doc = store({ size: "m" });\nexport const h = history(doc);\n${field}`;
    const typing = (field: string) => rules(code(field)).includes("undo-step-per-key");
    const save = "{(e) => (doc.size = e.target.value)}";
    expect(typing(`const F = () => <select\n  value="m"\n  onChange=${save}\n><option /></select>;`)).toBe(false);
    expect(typing(`const F = () => <input\n  type="radio"\n  onChange=${save}\n/>;`)).toBe(false);
    expect(typing(`const F = () => <input\n  value="m"\n  onChange=${save}\n/>;`)).toBe(true);
    expect(typing("html`<select\n  class=${x}\n  @input=${e => doc.size = e.target.value}\n></select>`;")).toBe(false);
    expect(typing("html`<input\n  class=${x}\n  @input=${e => doc.size = e.target.value}\n/>`;")).toBe(true);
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
    const typing = (imported: string) =>
      rules(`${imported}\nconst h = history(doc);\nconst F = () => <input onInput={onType} />;`);
    expect(typing('import { onType } from "./form";')).not.toContain("undo-step-per-key");
    expect(typing("")).toContain("undo-step-per-key");
  });

  it("reads the scripts of a page", () => {
    const page = (script: string) => `<!doctype html>\n<p>It's</p>\n<script type="module">\n${script}\n</script>`;
    expect(rules(page('import { signal } from "jods";\nsignal(1);'))).toEqual(["wrong-import"]);
    expect(rules(page('import { store } from "jods";\nstore({});'))).toEqual([]);
  });

  it("says that no finding is no proof", () => {
    expect(checkJodsUsage({ snippet: "" })).toMatchObject({ ok: true, note: expect.stringContaining("no proof") });
  });
});
