import ts from "typescript";

export type Fn = ts.ArrowFunction | ts.FunctionExpression | ts.FunctionDeclaration | ts.MethodDeclaration;

/** One name in `import { name as local } from "source"`. `name` is "default" or "*" for the other forms. */
export type Imported = { local: string; name: string; source: string };

/** Longer input is not one source file, and some checks would take seconds. */
export const MAX_LENGTH = 100_000;

export const isFn = (node: ts.Node | undefined): node is Fn =>
  !!node &&
  (ts.isArrowFunction(node) ||
    ts.isFunctionExpression(node) ||
    ts.isFunctionDeclaration(node) ||
    ts.isMethodDeclaration(node));

/** `node` and everything in it. No recursion: input can be nested deeper than the stack. */
export function* nodesIn(node: ts.Node, enter: (node: ts.Node) => boolean = () => true): Generator<ts.Node> {
  const waiting = [node];
  while (waiting.length) {
    const next = waiting.pop()!;
    yield next;
    if (next !== node && !enter(next)) continue;
    const children: ts.Node[] = [];
    ts.forEachChild(next, (child) => void children.push(child));
    for (let i = children.length; i--; ) waiting.push(children[i]);
  }
}

/** Without parentheses, `as X` and `!`. */
export function bare(node: ts.Expression): ts.Expression {
  while (
    ts.isParenthesizedExpression(node) ||
    ts.isAsExpression(node) ||
    ts.isSatisfiesExpression(node) ||
    ts.isNonNullExpression(node)
  ) {
    node = node.expression;
  }
  return node;
}

/** `state` for `state.a[0].b`, "this" for `this.a`, or "" for anything else. */
export function rootOf(node: ts.Expression): string {
  node = bare(node);
  while (ts.isPropertyAccessExpression(node) || ts.isElementAccessExpression(node)) node = bare(node.expression);
  if (node.kind === ts.SyntaxKind.ThisKeyword) return "this";
  return ts.isIdentifier(node) ? node.text : "";
}

export const isMember = (node: ts.Expression) => {
  node = bare(node);
  return ts.isPropertyAccessExpression(node) || ts.isElementAccessExpression(node);
};

/** What `=`, `+=`, `++` and the like write to. */
export function writtenBy(node: ts.Node): ts.Expression | undefined {
  if (ts.isBinaryExpression(node)) {
    const { kind } = node.operatorToken;
    return kind >= ts.SyntaxKind.FirstAssignment && kind <= ts.SyntaxKind.LastAssignment ? node.left : undefined;
  }
  if (ts.isPrefixUnaryExpression(node) || ts.isPostfixUnaryExpression(node)) {
    const { operator } = node;
    return operator === ts.SyntaxKind.PlusPlusToken || operator === ts.SyntaxKind.MinusMinusToken
      ? node.operand
      : undefined;
  }
}

/** The name in `name(...)` or `x.name(...)`. */
export function calledName(node: ts.CallExpression): string {
  const callee = bare(node.expression);
  if (ts.isIdentifier(callee)) return callee.text;
  return ts.isPropertyAccessExpression(callee) ? callee.name.text : "";
}

/** What a function returns: its expression, or its own return statements. */
export function returnsOf(fn: Fn): ts.Expression[] {
  if (!fn.body) return [];
  if (!ts.isBlock(fn.body)) return [fn.body];
  const found: ts.Expression[] = [];
  for (const node of nodesIn(fn.body, (inner) => !isFn(inner) && !ts.isClassLike(inner))) {
    if (ts.isReturnStatement(node) && node.expression) found.push(node.expression);
  }
  return found;
}

function parse(code: string): ts.SourceFile {
  const as = (kind: ts.ScriptKind) => {
    const file = ts.createSourceFile("snippet", code, ts.ScriptTarget.ESNext, true, kind);
    return { file, errors: (file as unknown as { parseDiagnostics: unknown[] }).parseDiagnostics.length };
  };
  // `<T>x` is only TypeScript, `<div>` is only JSX.
  const tsx = as(ts.ScriptKind.TSX);
  if (!tsx.errors) return tsx.file;
  const plain = as(ts.ScriptKind.TS);
  return plain.errors < tsx.errors ? plain.file : tsx.file;
}

/** A page: only its scripts are code. */
function scriptsOf(text: string): string {
  if (!/^\s*<(?:!doctype|html|head|body|script|template)\b/i.test(text)) return text;
  const lower = text.toLowerCase();
  let scripts = "";
  for (let end = 0, at = 0; (at = lower.indexOf("<script", end)) >= 0; ) {
    const start = lower.indexOf(">", at) + 1;
    if (!start) break;
    end = lower.indexOf("</script", start);
    if (end < 0) end = text.length;
    scripts += `${text.slice(start, end)}\n`;
  }
  return scripts || text;
}

/** `text` without what is between `open` and `close`, in one pass. */
export function cutBetween(text: string, open: string, close: string): string {
  let out = "";
  for (let at = 0; ; ) {
    const start = text.indexOf(open, at);
    const end = start < 0 ? -1 : text.indexOf(close, start + open.length);
    if (end < 0) return out + text.slice(at);
    out += text.slice(at, start);
    at = end + close.length;
  }
}

const stripComments = (code: string) => cutBetween(code, "/*", "*/").replace(/(^|[^:])\/\/.*$/gm, "$1");

function inImport({ parent }: ts.Node): boolean {
  return ts.isImportSpecifier(parent) || ts.isImportClause(parent) || ts.isNamespaceImport(parent);
}

/** The snippet as text and as a syntax tree, with the names it declares. */
export function readSnippet(raw: string) {
  if (raw.length > MAX_LENGTH) {
    throw new Error(
      `Not checked: the snippet has ${raw.length} characters, and the limit is ${MAX_LENGTH}. Send one source file at a time, without data or built code.`
    );
  }
  const source = scriptsOf(raw);
  let file: ts.SourceFile;
  try {
    file = parse(source);
  } catch {
    // Nested deeper than the stack: the parser calls itself.
    throw new Error("Not checked: the snippet could not be read as JavaScript or TypeScript.");
  }
  const nodes = [...nodesIn(file)];

  const imports: Imported[] = [];
  const reexports: Imported[] = [];
  /** Every name the snippet declares, with its value or function when it has one. */
  const declared = new Map<string, (ts.Node | undefined)[]>();
  /** How often a name is used outside imports. */
  const used = new Map<string, number>();
  const declare = (name: ts.Node, value?: ts.Node) => {
    if (ts.isIdentifier(name)) declared.set(name.text, [...(declared.get(name.text) ?? []), value]);
  };

  for (const node of nodes) {
    if (ts.isIdentifier(node)) {
      if (!inImport(node)) used.set(node.text, (used.get(node.text) ?? 0) + 1);
    } else if (ts.isImportDeclaration(node) && ts.isStringLiteral(node.moduleSpecifier)) {
      const from = node.moduleSpecifier.text;
      const clause = node.importClause;
      if (!clause) imports.push({ local: "", name: "*", source: from });
      if (clause?.name) imports.push({ local: clause.name.text, name: "default", source: from });
      const bindings = clause?.namedBindings;
      if (bindings && ts.isNamespaceImport(bindings)) {
        imports.push({ local: bindings.name.text, name: "*", source: from });
      } else if (bindings) {
        for (const { name, propertyName } of bindings.elements) {
          imports.push({ local: name.text, name: (propertyName ?? name).text, source: from });
        }
      }
    } else if (ts.isExportDeclaration(node) && node.moduleSpecifier && ts.isStringLiteral(node.moduleSpecifier)) {
      const from = node.moduleSpecifier.text;
      const names = node.exportClause && ts.isNamedExports(node.exportClause) ? node.exportClause.elements : [];
      if (!names.length) reexports.push({ local: "", name: "*", source: from });
      for (const { name, propertyName } of names) {
        reexports.push({ local: "", name: (propertyName ?? name).text, source: from });
      }
    } else if (ts.isVariableDeclaration(node) || ts.isParameter(node)) {
      declare(node.name, node.initializer && bare(node.initializer));
    } else if (ts.isBindingElement(node)) {
      declare(node.name);
    } else if ((ts.isFunctionDeclaration(node) || ts.isClassDeclaration(node)) && node.name) {
      declare(node.name, node);
    }
  }

  /**
   * Is `local` the `name` of jods, as far as the snippet shows? A part of a file has
   * no imports, so a name that comes from nowhere counts.
   */
  const isJods = (local: string, name: string) => {
    const from = imports.find((item) => item.local === local);
    if (from) return from.name === name && /^jods(?:\/|$)/.test(from.source);
    return local === name && !declared.has(local);
  };

  return { code: stripComments(source), nodes, imports, reexports, declared, used, isJods };
}

export type Snippet = ReturnType<typeof readSnippet>;
