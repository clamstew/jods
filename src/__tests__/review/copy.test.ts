// Code that people and coding agents copy: does it do what the text next to it says?
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getJodsExample } from "../../../packages/mcp/src/examples";

const DOCS = ["docs/docs", "docs/i18n/es/docusaurus-plugin-content-docs/current", "docs/i18n/fr/docusaurus-plugin-content-docs/current"];
const page = (folder: string, name: string) => readFileSync(resolve(folder, name), "utf8");
const wait = (ms = 60) => new Promise((r) => setTimeout(r, ms));

/** Runs plain code with imports from `jods` only, and gives back what it logged. */
async function logsOf(code: string): Promise<unknown[]> {
  const jods = await import("../../index"), logs: unknown[] = [];
  const body = code.replace(/import \{([^}]*)\} from "jods";/g, "const {$1} = jods;");
  new Function("jods", "console", body)(jods, { log: (x: unknown) => logs.push(x) });
  await wait(20);
  return logs;
}

describe("onUpdate: the change before stop()", () => {
  it("the example of the MCP server logs the change", async () => {
    expect(await logsOf((getJodsExample({ topic: "subscribe" }) as any).code)).toEqual([0, 1]);
  });
  it.each(DOCS)("api-reference in %s: both run", async (folder) => {
    const code = /```js\n(import \{ onUpdate, store \} from "jods";[^`]*theme: "light"[^`]*)```/.exec(page(folder, "api-reference.md"))![1];
    expect(await logsOf(code)).toEqual([0, "changed", 1, "changed"]);
  });
});

it.each(DOCS)("i18n in %s: the saved language is the one that is loaded at the start", (folder) => {
  const text = page(folder, "i18n.md");
  expect(text).toContain("setLocale(settings.locale)");
  expect(text).not.toContain("setLocale(i18nStore.locale)"); // that is always the first value: "en"
});

describe("update() that waits for a frame (guides/web-components-reference.md), in development", () => {
  let warn: any;
  beforeEach(() => { vi.resetModules(); warn = vi.spyOn(console, "warn").mockImplementation(() => {}); });
  afterEach(() => { vi.restoreAllMocks(); document.body.replaceChildren(); });
  const hints = () => warn.mock.calls.flat().filter((x: any) => String(x).startsWith("[jods] "));

  it("gets no warning about a loop, because render() changes nothing", async () => {
    const { store } = await import("../../index.dev"), { JodsElement } = await import("../../element");
    const s = store({ top: 0 });
    class E extends JodsElement {
      frame = 0;
      update() { this.frame ||= requestAnimationFrame(() => { this.frame = 0; super.update(); }); }
      render() { this.textContent = String(s.top); }
    }
    E.define("x-copy-frame");
    document.body.append(new E());
    s.top = 1; await wait();
    s.top = 2; await wait();
    expect(document.body.textContent).toBe("2");
    expect(hints()).toEqual([]);
  });

  it("a render() that does change what it reads is still told", async () => {
    const { store } = await import("../../index.dev"), { JodsElement } = await import("../../element");
    const s = store({ n: 0 });
    class E extends JodsElement { render() { s.n++; } }
    E.define("x-copy-loop");
    document.body.append(new E());
    s.n = 5; await wait();
    expect(hints()).toEqual([expect.stringContaining('render() changes "n"')]);
  });
});
