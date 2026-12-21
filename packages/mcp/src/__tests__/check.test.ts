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

  it("flags missing batch around consecutive mutations", () => {
    const findings = rules(`
      user.name = "Grace";
      user.age = 40;
    `);
    expect(findings).toContain("missing-batch");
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

  it("flags throttleMs on jods/sync", () => {
    const findings = rules(`
      import { sync } from "jods/sync";
      sync(socket, state, { throttleMs: 100 });
    `);
    expect(findings).toContain("sync-throttlems");
    const result = checkJodsUsage({
      snippet: `import { sync } from "jods/sync"; sync(socket, state, { throttleMs: 100 });`,
    });
    const finding = result.findings.find((item) => item.rule === "sync-throttlems");
    expect(finding?.message).toMatch(/throttleMs is not a jods\/sync option/);
    expect(finding?.suggestion).toMatch(/Use throttle/);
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
      snippet: `import { sync } from "jods/sync"; sync(socket, s, { throttleMs: 1 });`,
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
