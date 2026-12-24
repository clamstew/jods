import { existsSync } from "node:fs";
import ts from "typescript";
import { dtsPathFor, isJodsSubpath, resolveJods } from "./resolve.js";
import { SUBPATHS, type JodsSubpath } from "./constants.js";

export type ApiExport = {
  name: string;
  kind: string;
  signature: string;
};

export type GetJodsApiInput = {
  projectDir?: string;
  subpath?: string;
  symbol?: string;
};

function kindOf(symbol: ts.Symbol): string {
  const flags = symbol.getFlags();
  if (flags & ts.SymbolFlags.Class) return "class";
  if (flags & ts.SymbolFlags.Interface) return "interface";
  if (flags & ts.SymbolFlags.TypeAlias) return "type";
  if (flags & ts.SymbolFlags.Function) return "function";
  if (flags & ts.SymbolFlags.Enum) return "enum";
  if (flags & ts.SymbolFlags.Variable) return "variable";
  if (flags & ts.SymbolFlags.Module) return "module";
  return "export";
}

/** The declaration without members such as `_paint`, which are not for users. */
function publicText(decl: ts.Declaration): string {
  const text = decl.getText();
  if (!ts.isClassDeclaration(decl)) return text;
  return decl.members
    .filter((member) => member.name?.getText().startsWith("_"))
    .reverse()
    .reduce(
      (rest, member) =>
        rest.slice(0, member.getFullStart() - decl.getStart()) +
        rest.slice(member.getEnd() - decl.getStart()),
      text
    );
}

function declarationSignature(
  symbol: ts.Symbol,
  checker: ts.TypeChecker
): string {
  const target =
    symbol.flags & ts.SymbolFlags.Alias
      ? checker.getAliasedSymbol(symbol)
      : symbol;
  const decls = target.getDeclarations() ?? [];
  const texts = decls
    .map((decl) => publicText(decl).replace(/\s+/g, " ").trim())
    .filter(Boolean);
  if (texts.length) {
    const unique = [...new Set(texts)];
    return unique.join(" ");
  }
  const type = checker.getTypeOfSymbolAtLocation(
    target,
    target.valueDeclaration ?? decls[0]!
  );
  return `${target.getName()}: ${checker.typeToString(type)}`;
}

export function readDtsExports(dtsFile: string): ApiExport[] {
  const options: ts.CompilerOptions = {
    target: ts.ScriptTarget.ESNext,
    module: ts.ModuleKind.Node16,
    moduleResolution: ts.ModuleResolutionKind.Node16,
    skipLibCheck: true,
    noEmit: true,
    strict: true,
    lib: ["lib.es2022.d.ts", "lib.dom.d.ts"],
  };
  const program = ts.createProgram([dtsFile], options);
  const checker = program.getTypeChecker();
  const source = program.getSourceFile(dtsFile);
  if (!source) {
    throw new Error(`Could not read declaration file ${dtsFile}`);
  }
  const moduleSymbol = checker.getSymbolAtLocation(source);
  if (!moduleSymbol) return [];
  const exported = checker.getExportsOfModule(moduleSymbol);
  return exported
    .map((symbol) => ({
      name: symbol.getName(),
      kind: kindOf(
        symbol.flags & ts.SymbolFlags.Alias
          ? checker.getAliasedSymbol(symbol)
          : symbol
      ),
      signature: declarationSignature(symbol, checker),
    }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

export function getJodsApi(input: GetJodsApiInput = {}) {
  const subpath = (input.subpath ?? "jods") as string;
  if (!isJodsSubpath(subpath)) {
    throw new Error(
      `Unknown subpath "${subpath}". Use one of: ${SUBPATHS.join(", ")}.`
    );
  }
  const resolved = resolveJods(input.projectDir);
  const dtsFile = dtsPathFor(resolved, subpath as JodsSubpath);
  if (!existsSync(dtsFile)) {
    throw new Error(`Missing declaration file ${dtsFile}. Build jods first.`);
  }
  let exports = readDtsExports(dtsFile);
  if (input.symbol) {
    exports = exports.filter((item) => item.name === input.symbol);
    if (!exports.length) {
      throw new Error(
        `Symbol "${input.symbol}" is not exported from ${subpath} in jods@${resolved.version}.`
      );
    }
  }
  return {
    version: resolved.version,
    subpath,
    dts: dtsFile,
    source: resolved.source,
    exports,
  };
}

/** The declarations as TypeScript: shorter than JSON, and what agents know best. */
export function formatApi({ version, subpath, exports }: ReturnType<typeof getJodsApi>): string {
  return [
    `// ${subpath}, jods@${version}`,
    ...exports.map(({ name, kind, signature }) =>
      kind === "variable" ? `${name}: ${signature}` : signature.replace(/(^|; )export (declare )?/g, "$1")
    ),
  ].join("\n");
}
