import { describe, expect, it } from "vitest";
import { checkJodsUsage } from "../check.js";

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

  it("flags unnecessary store declarations on JodsElement", () => {
    const findings = rules(`
      class XCounter extends JodsElement {
        store = counter;
        render() { this.textContent = String(counter.count); }
      }
    `);
    expect(findings).toContain("unnecessary-store-declaration");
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
});
