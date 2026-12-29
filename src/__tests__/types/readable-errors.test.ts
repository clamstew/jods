/**
 * What TypeScript says about common mistakes. A method `remove(id)` in an element
 * is one: HTMLElement has a `remove()`. What was right before still is.
 */
import ts from "typescript";
import { expect, it } from "vitest";
import { JodsElement } from "../../element";
import { flush } from "../../index";

const file = "src/__readable-errors__.ts";
const errors = (members: string, after = "") =>
  check(`import { JodsElement } from "./element";
class App extends JodsElement { ${members} }
App.define("remove-app");
declare const app: App;
${after}`);
function check(text: string): string[] {
  const options: ts.CompilerOptions = {
    strict: true,
    noEmit: true,
    declaration: true,
    skipLibCheck: true,
    target: ts.ScriptTarget.ESNext,
    module: ts.ModuleKind.ESNext,
    moduleResolution: ts.ModuleResolutionKind.Bundler,
    lib: ["lib.esnext.d.ts", "lib.dom.d.ts", "lib.dom.iterable.d.ts"],
    types: ["node"],
  };
  const host = ts.createCompilerHost(options);
  const { getSourceFile } = host;
  host.getSourceFile = (name, ...rest) =>
    name === file ? ts.createSourceFile(name, text, ts.ScriptTarget.ESNext, true) : getSourceFile(name, ...rest);
  const program = ts.createProgram([file], options, host);
  const source = program.getSourceFile(file);
  return [...program.getSemanticDiagnostics(source), ...program.getDeclarationDiagnostics(source)]
    .map((d) => ts.flattenDiagnosticMessageText(d.messageText, "\n"));
}

it("says why, where the method is and where the element is defined", () => {
  const found = errors("remove(id: number) { void id; }");
  expect(found).toHaveLength(2);
  for (const text of found)
    expect(text).toContain("HTMLElement has a method remove(), and jods calls it. Use another name, such as removeItem().");
});

it("allows everything that HTMLElement allows", () => {
  const allowed = [
    "remove() { super.remove(); }",
    "remove(id?: number) { void id; }",
    "remove(...ids: any[]) { void ids; }",
    "async remove() {}",
    "remove = () => {};",
    "",
  ];
  const uses = `
const element: HTMLElement & { remove(): void } = app;
const node: ChildNode = app;
const plain: () => void = app.remove;
plain();
const { remove } = app;
remove();
app.remove.call(node);
setTimeout(app.remove);
setTimeout(app.remove.bind(app));
[app].forEach((each) => each.remove());
document.querySelector<App>("remove-app")?.remove();
element.append(node);`;
  for (const members of allowed) expect(errors(members, uses), members).toEqual([]);
  flush();
  expect(errors("remove(this: App) { this.click(); }", "app.remove();")).toEqual([]);
}, 60_000);

it("can be written into the declarations of a library", () => {
  expect(errors("", `
export const mixin = <B extends new (...args: any[]) => JodsElement>(Base: B) => class extends Base { extra = 1; };
export const Card = class extends JodsElement { size = 1; };
export const { remove } = app;`)).toEqual([]);
}, 60_000);

it("is still the method of the browser", () => {
  expect(JodsElement.prototype.remove).toBe(HTMLElement.prototype.remove);
});

it("names a store by its data", () => {
  const found = check(`import { computed, store } from ".";
const notes = store({ list: [] as string[], n: computed((): number => 1) });
notes.lst;`);
  expect(found).toEqual([
    expect.stringMatching(/^Property 'lst' does not exist on type 'JodsStore<\{ list: string\[\]; n: ComputedValue<number, any>; \}>'/),
  ]);
});
