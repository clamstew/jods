import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { getJodsApi } from "../api.js";
import { resolveJods } from "../resolve.js";

describe("get_jods_api", () => {
  it("reads main entry exports from dist declarations", () => {
    const result = getJodsApi({ subpath: "jods" });
    const resolved = resolveJods();
    const expected = (
      JSON.parse(readFileSync(join(resolved.packageRoot, "package.json"), "utf8")) as {
        version: string;
      }
    ).version;
    expect(result.version).toBe(expected);
    expect(result.subpath).toBe("jods");
    const names = result.exports.map((item) => item.name);
    expect(names).toEqual(expect.arrayContaining(["store", "computed", "json"]));
    expect(names).not.toContain("diff");
    const store = result.exports.find((item) => item.name === "store");
    expect(store?.signature).toMatch(/store/);
  });

  it("filters by symbol", () => {
    const result = getJodsApi({ subpath: "jods/h", symbol: "h" });
    expect(result.exports).toHaveLength(1);
    expect(result.exports[0]?.name).toBe("h");
    expect(result.exports[0]?.signature).toMatch(/function h/);
  });

  it("reads element, html, list, and persist adapters", () => {
    expect(getJodsApi({ subpath: "jods/element", symbol: "JodsElement" }).exports[0]?.kind).toBe(
      "class"
    );
    expect(getJodsApi({ subpath: "jods/html", symbol: "html" }).exports[0]?.name).toBe("html");
    expect(getJodsApi({ subpath: "jods/list", symbol: "reconcileList" }).exports[0]?.name).toBe(
      "reconcileList"
    );
    expect(
      getJodsApi({ subpath: "jods/persist/adapters" }).exports.map((item) => item.name)
    ).toEqual(expect.arrayContaining(["createMemoryStorage"]));
    expect(
      getJodsApi({ subpath: "jods/persist/indexeddb", symbol: "persist" }).exports[0]?.name
    ).toBe("persist");
  });

  it("leaves out the private members of JodsElement", () => {
    const [{ signature }] = getJodsApi({ subpath: "jods/element", symbol: "JodsElement" }).exports;
    expect(signature).toMatch(/get signal\(\): AbortSignal;.*update\(\): void;/);
    expect(signature).not.toMatch(/[;{] _\w/);
  });

  it("shows JodsElement as one class with its members", () => {
    const [{ signature }] = getJodsApi({ subpath: "jods/element", symbol: "JodsElement" }).exports;
    expect(signature).toMatch(/^export declare class JodsElement extends HTMLElement \{/);
    for (const member of [
      "static define<",
      "static props?:",
      "static shadow?:",
      "static styles?:",
      "render?(",
      "onconnect?(",
      "ondisconnect?(",
      "onrender?(",
      "update(): void",
      "get signal()",
    ])
      expect(signature).toContain(member);
    expect(signature).toContain("new <P extends object = JodsElement>(): JodsElement & P;");
    expect(signature).toMatch(/extends JodsElement<typeof \w+\.props>/);
    expect(signature).not.toContain("JodsElementBase"); // not exported
    expect(signature).not.toMatch(/[;{] _\w/); // not for users
  });

  it("rejects unknown subpaths and symbols", () => {
    expect(() => getJodsApi({ subpath: "jods/nope" })).toThrow(/Unknown subpath/);
    expect(() => getJodsApi({ subpath: "jods", symbol: "notARealExport" })).toThrow(
      /not exported/
    );
  });
});
