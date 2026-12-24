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
      rules(el("return html`${s.a}`;", "save() { post(json(s)); }"))
    ).not.toContain("json-in-render");
    expect(
      rules(el("return html`<a @click=${async () => (s.a = await res.json())}>x</a>`;"))
    ).not.toContain("json-in-render");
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
