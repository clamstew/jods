/**
 * `using stop = store.subscribe(...)` needs `[Symbol.dispose]` on `Unsubscribe`.
 * Critic probe: tsc with `--lib es2022,esnext.disposable,dom` must not report TS2850.
 */
import ts from "typescript";
import { expect, it } from "vitest";
import { flush } from "../../index";

function check(text: string): string[] {
  const options: ts.CompilerOptions = {
    strict: true,
    noEmit: true,
    skipLibCheck: true,
    target: ts.ScriptTarget.ES2022,
    module: ts.ModuleKind.ESNext,
    moduleResolution: ts.ModuleResolutionKind.Bundler,
    lib: ["lib.es2022.d.ts", "lib.esnext.disposable.d.ts", "lib.dom.d.ts"],
    types: ["node"],
    jsx: ts.JsxEmit.React,
  };
  const file = "src/__unsubscribe-dispose__.ts";
  text = text.replace('from "../index"', 'from "./index"');
  const host = ts.createCompilerHost(options);
  const { getSourceFile } = host;
  host.getSourceFile = (name, ...rest) =>
    name === file
      ? ts.createSourceFile(name, text, ts.ScriptTarget.ES2022, true)
      : getSourceFile(name, ...rest);
  flush();
  const program = ts.createProgram([file], options, host);
  return ts
    .getPreEmitDiagnostics(program)
    .filter((d) => d.file?.fileName === file)
    .map((d) => ts.flattenDiagnosticMessageText(d.messageText, "\n"));
}

it("lets using dispose subscribe() and onUpdate()", () => {
  const errors = check(`import { onUpdate, store, type Unsubscribe } from "../index";
const s = store({ n: 0 });
{
  using stop: Unsubscribe = s.subscribe(() => {});
  void stop;
}
{
  using stop: Unsubscribe = onUpdate(s, () => {});
  void stop;
}
`);
  expect(errors).toEqual([]);
});
