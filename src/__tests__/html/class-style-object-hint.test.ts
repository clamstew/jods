/**
 * Dev hint when jods/html gets an object for class= or style=, which
 * becomes "[object Object]" (issue #627).
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { html, render } from "../../html";

let root: HTMLDivElement;

function hints(warn: { mock: { calls: unknown[][] } }) {
  return warn.mock.calls.map((c) => String(c[0])).filter((t) => t.includes("[object Object]"));
}

beforeEach(() => {
  document.body.innerHTML = "";
  root = document.createElement("div");
  document.body.appendChild(root);
});

afterEach(() => {
  document.body.innerHTML = "";
  vi.restoreAllMocks();
});

describe("class= and style= objects in jods/html", () => {
  it("warns once when class= gets an object", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const view = () => html`<button class=${{ btn: true, active: true }}>Go</button>`;
    render(root, view());
    expect(root.querySelector("button")!.getAttribute("class")).toBe("[object Object]");
    render(root, view());
    const said = hints(warn);
    expect(said).toHaveLength(1);
    expect(said[0]).toContain("[jods/html]");
    expect(said[0]).toContain("class=");
    expect(said[0]).toMatch(/string/i);
    expect(said[0]).not.toMatch(/[\u2013\u2014]/);
  });

  it("warns once when style= gets an object", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const view = () => html`<div style=${{ width: "10px", color: "red" }}></div>`;
    render(root, view());
    expect(root.querySelector("div")!.getAttribute("style")).toBe("[object Object]");
    render(root, view());
    const said = hints(warn);
    expect(said).toHaveLength(1);
    expect(said[0]).toContain("style=");
    expect(said[0]).toContain('style="width: ${n}px"');
  });

  it("warns for an object mixed into a class string", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    render(root, html`<p class="btn ${{ active: true } as any}">Hi</p>`);
    expect(hints(warn)).toHaveLength(1);
  });

  it("stays quiet for string class and style values", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    render(root, html`<button class=${"btn active"} style=${"width: 10px"}>Go</button>`);
    render(root, html`<button class=${null} style=${false}>Go</button>`);
    expect(root.querySelector("button")!.getAttribute("class")).toBe(null);
    expect(hints(warn)).toEqual([]);
  });

  it("is absent in the production build", async () => {
    const distHtml = resolve(__dirname, "../../../dist/html.js");
    if (!existsSync(distHtml)) return;
    expect(readFileSync(distHtml, "utf8")).not.toMatch(/got an object/);
    expect(readFileSync(resolve(__dirname, "../../../dist/html.cjs"), "utf8")).not.toMatch(
      /got an object/
    );
    expect(readFileSync(resolve(__dirname, "../../../dist/html-hydrate.js"), "utf8")).not.toMatch(
      /got an object/
    );

    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const built = await import(pathToFileURL(distHtml).href);
    built.render(root, built.html`<button class=${{ btn: true }}>Go</button>`);
    expect(root.querySelector("button")!.getAttribute("class")).toBe("[object Object]");
    expect(hints(warn)).toEqual([]);
  });
});

const pkgRoot = resolve(__dirname, "../../..");
describe.skipIf(!existsSync(resolve(pkgRoot, "dist/html.js")))("jods/html package exports", () => {
  const resolveHtml = (flags: string[], spec: string) =>
    execFileSync(
      process.execPath,
      [...flags, "--input-type=module", "-e", `console.log(import.meta.resolve(${JSON.stringify(spec)}))`],
      { cwd: pkgRoot, encoding: "utf8" }
    ).trim();

  it("resolves the development build under the development condition", () => {
    expect(resolveHtml([], "jods/html")).toMatch(/\/dist\/html\.js$/);
    expect(resolveHtml(["-C", "development"], "jods/html")).toMatch(/\/dist\/html\.dev\.js$/);
    expect(resolveHtml([], "jods/html/hydrate")).toMatch(/\/dist\/html-hydrate\.js$/);
    expect(resolveHtml(["-C", "development"], "jods/html/hydrate")).toMatch(/\/dist\/html-hydrate\.dev\.js$/);
  });

  it("puts the class and style warning in the development html build", () => {
    const htmlDev = readFileSync(resolve(pkgRoot, "dist/html.dev.js"), "utf8");
    const chunk = htmlDev.match(/from "(\.\/[^"]+)"/)?.[1];
    expect(chunk).toBeTruthy();
    expect(readFileSync(resolve(pkgRoot, "dist", chunk!), "utf8")).toMatch(/got an object/);
    expect(readFileSync(resolve(pkgRoot, "dist/html-hydrate.dev.js"), "utf8")).toContain(chunk!);
    expect(readFileSync(resolve(pkgRoot, "dist/html.js"), "utf8")).not.toContain(chunk!);
  });
});
