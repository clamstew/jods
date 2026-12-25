import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import ts from "typescript";
import { JODS_VERSION, SUBPATHS } from "./constants.js";
import { EXPORTS } from "./exports.js";
import {
  bare,
  calledName,
  cutBetween,
  isFn,
  nodesIn,
  readSnippet,
  returnsOf,
  rootOf,
  writtenBy,
  type Fn,
  type Snippet,
} from "./snippet.js";

export type Finding = {
  severity: "error" | "warning" | "info";
  rule: string;
  message: string;
  suggestion: string;
};

export type FileCheckResult = {
  path: string;
  findings: Finding[];
  ok: boolean;
  note?: string;
};

export type CheckJodsUsageResult = {
  findings: Finding[];
  ok: boolean;
  note: string;
  files?: FileCheckResult[];
};

const CODE_EXT = /\.(?:[cm]?[jt]sx?)$/;
const SKIP_DIRS = new Set(["node_modules", "dist", ".git", "coverage", ".next", "build"]);
const MAX_FILES = 200;
const MAX_FILE_BYTES = 512_000;

/** The entry to suggest for a name that several entries export. */
const HOME: Record<string, string> = { persist: "jods/persist/local" };

const CLASS_FORM =
  'import { JodsElement } from "jods/element"; class MyApp extends JodsElement { render() { return html`...`; } } and then MyApp.define("my-app").';

const MUTATORS = new Set(["push", "splice", "pop", "shift", "unshift", "sort", "reverse"]);

/** They call their function at once, so what is in it runs in render() too. */
const AT_ONCE = new Set(["map", "flatMap", "filter", "find", "some", "every", "forEach", "reduce", "sort"]);

const DOM_EVENT =
  /\son(?:click|dblclick|input|change|submit|reset|focus|blur|key\w+|mouse\w+|pointer\w+|touch\w+|drag\w*|drop|scroll|wheel|toggle|close|load|error)=["']?$/i;

const isIn = (node: ts.Node, outer: ts.Node) => node.pos >= outer.pos && node.end <= outer.end;

/** The start tags of that name: their attributes, with each `${...}` as `${}`, and where they end. */
function startTags(code: string, tag: string): { index: number; attributes: string; end: number }[] {
  const tags = [];
  const start = new RegExp(`<${tag}(?=[\\s>])`, "g");
  for (let match = start.exec(code); match; match = start.exec(code)) {
    const { index } = match;
    let attributes = "";
    let quote = "";
    let depth = 0;
    let i = index + tag.length + 1;
    for (; i < code.length; i++) {
      const ch = code[i];
      if (depth) {
        if (ch === "{") depth++;
        else if (ch === "}" && --depth === 0) attributes += "}";
        continue;
      }
      if (code.startsWith("${", i)) {
        attributes += "${";
        depth = 1;
        i++;
        continue;
      }
      if (quote) quote = ch === quote ? "" : quote;
      else if (ch === '"' || ch === "'") quote = ch;
      else if (ch === ">") break;
      attributes += ch;
    }
    // Without its end, what follows is part of this tag. No second look at it.
    if (i >= code.length) break;
    tags.push({ index, attributes, end: i + 1 });
    start.lastIndex = i + 1;
  }
  return tags;
}

/**
 * `<button @click=${...}>` in a form that nobody handles: the click also sends the
 * form, and the page loads again. Only in jods/html templates, because of `@click=${`.
 */
function buttonSendsForm({ code, imports }: Snippet): boolean {
  // Handled somewhere else, or on purpose.
  if (/preventDefault|requestSubmit|\bonsubmit\b|["'`]submit["'`]\s*,/.test(code)) return false;
  // A handler from another file can do that too.
  const handlers = [...code.matchAll(/@click=["']?\$\{\s*([\w$]+)\s*\}/g)].map(([, handler]) => handler);
  if (imports.some(({ local }) => handlers.includes(local))) return false;
  const html = cutBetween(code, "<!--", "-->");
  return startTags(html, "form").some((form, i, forms) => {
    if (/@submit|\b(?:action|method|target)\b/.test(form.attributes)) return false;
    const close = html.indexOf("</form", form.end);
    // A form cannot be in a form.
    if (close < 0 || close > (forms[i + 1]?.index ?? close)) return false;
    return startTags(html.slice(form.end, close), "button").some(
      ({ attributes }) =>
        /@click=["']?\$\{/.test(attributes) &&
        !/(?:^|[\s.])(?:type\s*=\s*["']?(?!["']?submit)|form)/i.test(attributes)
    );
  });
}

/** The values in jods' html`...`, with the text of the tag they are in. */
function* templateValues({ nodes, isJods }: Snippet) {
  for (const node of nodes) {
    if (!ts.isTaggedTemplateExpression(node) || !ts.isTemplateExpression(node.template)) continue;
    if (!ts.isIdentifier(node.tag) || !isJods(node.tag.text, "html")) continue;
    const { head, templateSpans } = node.template;
    let tag = "";
    let tags = 0; // opened so far
    const read = (text: string) => {
      tags += cutBetween(text, "<!--", "-->").match(/<[a-z]/gi)?.length ?? 0;
      const start = text.lastIndexOf("<");
      tag = (start < 0 ? tag + text : text.slice(start)).slice(-1000);
    };
    read(head.text);
    for (const { expression, literal } of templateSpans) {
      // Behind the end of the tag it is text: `<p>key=${key}</p>`.
      const inTag = !/^<(?:[^>"']|"[^"]*"|'[^']*')*>/.test(tag);
      yield { value: bare(expression), tags, before: inTag ? tag : "", after: literal.text.split(">", 1)[0] };
      read("${}" + literal.text);
    }
  }
}

/** html`...`, or `a ? html`...` : b`. */
function isTemplate(value: ts.Expression): boolean {
  value = bare(value);
  if (ts.isConditionalExpression(value)) return isTemplate(value.whenTrue) || isTemplate(value.whenFalse);
  return ts.isTaggedTemplateExpression(value) && ts.isIdentifier(value.tag) && value.tag.text === "html";
}

/** A list of templates, directly or in a variable of render(). */
function isBareList(value: ts.Expression, locals: Map<string, ts.Expression>): boolean {
  value = bare(value);
  if (ts.isConditionalExpression(value)) {
    return isBareList(value.whenTrue, locals) || isBareList(value.whenFalse, locals);
  }
  if (ts.isArrayLiteralExpression(value)) return value.elements.some(isTemplate);
  if (ts.isIdentifier(value)) {
    const local = locals.get(value.text);
    return !!local && !ts.isIdentifier(local) && isBareList(local, new Map());
  }
  if (!ts.isCallExpression(value) || calledName(value) !== "map") return false;
  const [each] = value.arguments;
  return isFn(each) && returnsOf(each).some(isTemplate);
}

function returnsBareList(render: Fn): boolean {
  const locals = new Map<string, ts.Expression>();
  for (const node of nodesIn(render, (inner) => !isFn(inner))) {
    if (ts.isVariableDeclaration(node) && ts.isIdentifier(node.name) && node.initializer) {
      locals.set(node.name.text, bare(node.initializer));
    }
  }
  return returnsOf(render).some((value) => isBareList(value, locals));
}

/** Does `node` run while `render` runs, and not later in a handler? */
function runsInRender(node: ts.Node, render: Fn): boolean {
  for (let at = node.parent; at && at !== render; at = at.parent) {
    if (!isFn(at)) continue;
    const call = at.parent;
    if (!ts.isCallExpression(call) || call.expression === at || !AT_ONCE.has(calledName(call))) return false;
  }
  return true;
}

/** The statement `node` is in, or nothing when a function or class is between them. */
function statementOf(node: ts.Node): ts.Node | undefined {
  for (let at = node; at; at = at.parent) {
    if (isFn(at) || ts.isClassLike(at)) return;
    if (ts.isStatement(at) && !ts.isBlock(at)) return at;
  }
}

/** False when the snippet creates `id` itself, and not with store(). */
function mayBeStore({ declared, isJods }: Snippet, id: string): boolean {
  if (!id || /^(?:this|window|document|globalThis|self)$/.test(id)) return false;
  const values = declared.get(id);
  return (
    !values ||
    values.some(
      (value) =>
        value &&
        ts.isCallExpression(value) &&
        (calledName(value) === "store" || (ts.isIdentifier(value.expression) && isJods(value.expression.text, "store")))
    )
  );
}

/** Functions of jods that take a store. */
const TAKES_STORE = ["onUpdate", "json", "persist", "history", "sync", "batch"];

/**
 * The names that are surely a store of jods: made with its store(), or given to one of its
 * functions. Other libraries have subscribe() and setState() too, so any other name is not enough.
 */
function storesOf({ nodes, declared, imports, isJods }: Snippet): Set<string> {
  const stores = new Set<string>();
  for (const [name, made] of declared) {
    const isStore = made.every(
      (value) => value && ts.isCallExpression(value) && ts.isIdentifier(value.expression) && isJods(value.expression.text, "store")
    );
    if (isStore) stores.add(name);
  }
  for (const node of nodes) {
    if (!ts.isCallExpression(node) || !ts.isIdentifier(node.expression)) continue;
    const [one, two] = node.arguments;
    const called = node.expression.text;
    // sync(socket, store), and persist(storage, store) of jods/persist. In persist(store, key) of the others it comes first.
    const from = imports.find((item) => item.local === called)?.source;
    const isSecond =
      isJods(called, "sync") ||
      (isJods(called, "persist") && (from ? from === "jods/persist" : !!two && !ts.isStringLiteralLike(two)));
    const made = isSecond ? two : one;
    if (!made || !ts.isIdentifier(made) || declared.has(made.text)) continue;
    if (TAKES_STORE.some((name) => isJods(called, name))) stores.add(made.text);
  }
  return stores;
}

/** Methods of every element whose names also fit a method for a list. */
const ELEMENT_METHODS = new Set(["after", "animate", "append", "before", "closest", "matches", "prepend", "remove", "toggleAttribute"]);

function wrongImports({ imports, reexports }: Snippet): Finding[] {
  const findings = new Map<string, Finding>();
  for (const { name: id, source } of [...imports, ...reexports]) {
    if (!/^jods(?:\/|$)/.test(source) || source === "jods/package.json") continue;
    const entry = Object.hasOwn(EXPORTS, source) ? EXPORTS[source] : undefined;
    if (source === "jods/remix" || source === "jods/react-router") {
      findings.set(source, {
        severity: "error",
        rule: "wrong-import",
        message: `"${source}" is gone since jods 5.0.`,
        suggestion: "Use the loaders and actions of your framework, and a plain store() with jods/react: https://jods.run/guides/remix-react-router",
      });
    } else if (!entry) {
      findings.set(source, {
        severity: "error",
        rule: "wrong-import",
        message: `"${source}" does not exist.`,
        suggestion: id === "defineComponent" ? CLASS_FORM : `The entries are: ${SUBPATHS.join(", ")}.`,
      });
    } else if (id !== "*" && !entry.includes(id)) {
      const home = HOME[id] ?? SUBPATHS.find((subpath) => EXPORTS[subpath].includes(id));
      findings.set(`${source} ${id}`, {
        severity: "error",
        rule: "wrong-import",
        message: `"${source}" does not export ${id === "default" ? "a default" : id} (jods ${JODS_VERSION}).`,
        suggestion: id === "defineComponent" ? CLASS_FORM : home ? `import { ${id} } from "${home}"` : `It exports: ${entry.join(", ")}.`,
      });
    }
  }
  return [...findings.values()];
}

const PRIMITIVE_CALLS = /^(?:Number|String|Boolean|join|toFixed|includes|some|every|indexOf|findIndex|trim)$/;

/** Clearly a number, a text or true/false. */
function isPrimitive(value: ts.Expression): boolean {
  value = bare(value);
  if (ts.isConditionalExpression(value)) return isPrimitive(value.whenTrue) && isPrimitive(value.whenFalse);
  if (ts.isBinaryExpression(value)) return !/^(?:&&|\|\||\?\?|,|=)$/.test(value.operatorToken.getText());
  if (ts.isPropertyAccessExpression(value)) return value.name.text === "length";
  if (ts.isCallExpression(value)) {
    const [each, start] = value.arguments;
    if (calledName(value) !== "reduce") return PRIMITIVE_CALLS.test(calledName(value));
    return !!start && isPrimitive(start) && isFn(each) && returnsOf(each).every(isPrimitive);
  }
  return ts.isLiteralExpression(value) || ts.isTemplateExpression(value) || ts.isPrefixUnaryExpression(value);
}

/** Reads of a computed in a store as `store.total()` or `store.total.value`. */
function wrongReads(snippet: Snippet): Set<string> {
  const { nodes, declared, isJods } = snippet;
  const computeds = new Set<string>();
  for (const [id, [made, ...others]] of declared) {
    if (others.length || !made || !ts.isCallExpression(made) || !mayBeStore(snippet, id)) continue;
    const [start] = made.arguments;
    if (!start || !ts.isObjectLiteralExpression(start)) continue;
    for (const field of start.properties) {
      if (!ts.isPropertyAssignment(field)) continue;
      const value = bare(field.initializer);
      if (!ts.isCallExpression(value) || !ts.isIdentifier(value.expression)) continue;
      const [compute] = value.arguments;
      const results = isFn(compute) ? returnsOf(compute) : [];
      // An object can have a `value`, and a function can be called.
      if (!isJods(value.expression.text, "computed") || !results.length || !results.every(isPrimitive)) continue;
      computeds.add(`${id}.${field.name.getText()}`);
    }
  }
  const wrong = new Set<string>();
  if (!computeds.size) return wrong;
  for (const node of nodes) {
    if (!ts.isCallExpression(node) && !ts.isPropertyAccessExpression(node)) continue;
    const read = bare(node.expression);
    if (!ts.isPropertyAccessExpression(read) || !ts.isIdentifier(read.expression)) continue;
    const id = `${read.expression.text}.${read.name.text}`;
    if (!computeds.has(id)) continue;
    if (ts.isCallExpression(node) || node.name.text === "value") wrong.add(id);
  }
  return wrong;
}

function checkSnippet(inputCode: string): CheckJodsUsageResult {
  const snippet = readSnippet(inputCode);
  const { code, nodes, imports, reexports, declared, used, isJods } = snippet;
  const sources = [...imports, ...reexports].map(({ source }) => source);
  if (
    sources.some((source) => !source.startsWith(".")) &&
    !/["'`](?:[^"'`\s]*\/)?jods(?:[@/][^"'`]*)?["'`]/.test(code)
  ) {
    return { findings: [], ok: true, note: "Not checked: this file does not import jods." };
  }
  const findings = wrongImports(snippet);
  const calls = nodes.filter(ts.isCallExpression);
  /** Calls of jods' own function: `history(...)`. */
  const callsOf = (id: string) =>
    calls.filter(({ expression }) => ts.isIdentifier(expression) && isJods(expression.text, id));

  const takesFunction = calls.some(({ expression, arguments: args }) => {
    const component = args[1] && bare(args[1]);
    if (!component) return false;
    const isDefine =
      expression.getText() === "JodsElement.define" ||
      imports.some(
        ({ local, name, source }) => local === expression.getText() && name === "define" && source.startsWith("jods")
      );
    if (!isDefine) return false;
    return isFn(component) || ts.isObjectLiteralExpression(component) || (ts.isIdentifier(component) && !!declared.get(component.text)?.some(isFn));
  });
  if (takesFunction) {
    findings.push({
      severity: "error",
      rule: "function-component",
      message: "define() takes a class, not a function or an object.",
      suggestion: CLASS_FORM,
    });
  }

  const stores = storesOf(snippet);
  const isMethodOf = (call: ts.Expression, name: string): call is ts.PropertyAccessExpression =>
    ts.isPropertyAccessExpression(call) && call.name.text === name && ts.isIdentifier(call.expression) && stores.has(call.expression.text);
  /** The functions given to onUpdate(store, ...) and store.subscribe(...). */
  const subscribers = [
    ...callsOf("onUpdate").map(({ arguments: args }) => ({ how: "onUpdate()", store: args[0], listener: args[1] })),
    ...calls.flatMap(({ expression, arguments: args }) =>
      isMethodOf(expression, "subscribe") ? [{ how: "subscribe()", store: expression.expression, listener: args[0] }] : []
    ),
  ];
  const withArguments: Finding[] = [];
  for (const { how, store, listener } of subscribers) {
    const given = listener && bare(listener);
    const known = given && ts.isIdentifier(given) ? declared.get(given.text) : [given];
    const fn = known?.length === 1 ? known[0] : undefined;
    if (!store || !isFn(fn)) continue;
    // What it takes for its other callers can be left out.
    const params = fn.parameters.filter(
      ({ name, initializer, questionToken, dotDotDotToken }) =>
        !initializer && !questionToken && !dotDotDotToken && name.getText() !== "this"
    );
    if (!params.length) continue;
    const names = params.flatMap(({ name }) => [...nodesIn(name)].filter(ts.isIdentifier).map(({ text }) => text));
    // Written somewhere else, it may have other callers that give it something.
    const isUsed = given === fn && !!fn.body && [...nodesIn(fn.body)].some(
      (node) =>
        ts.isIdentifier(node) && names.includes(node.text) && !(ts.isPropertyAccessExpression(node.parent) && node.parent.name === node)
    );
    const id = /^[\w$.]+$/.test(store.getText()) ? store.getText() : "store";
    withArguments.push({
      severity: isUsed ? "error" : "warning",
      rule: "subscriber-arguments",
      message: `Since jods 5.0, the function given to ${how} gets no arguments${isUsed ? `, so ${params[0].name.getText()} is undefined` : ""}.`,
      suggestion: `Read from the store: onUpdate(${id}, () => console.log(${id}.count)). To compare with the state before, keep the last json(${id}) in a variable.`,
    });
  }
  const worst = withArguments.find(({ severity }) => severity === "error") ?? withArguments[0];
  if (worst) findings.push(worst);

  const setState = calls.find(({ expression }) => isMethodOf(expression, "setState"));
  if (setState) {
    const id = rootOf(setState.expression);
    findings.push({
      severity: "error",
      rule: "set-state",
      message: "A store has no setState() since jods 5.0.",
      suggestion: `Write the keys, or several with Object.assign(${id}, { ... }). As one update and one undo step: batch(${id}, () => Object.assign(${id}, { ... })) from jods/batch.`,
    });
  }

  const classes = nodes.filter(
    (node): node is ts.ClassLikeDeclaration =>
      ts.isClassLike(node) &&
      !!node.heritageClauses?.some(({ types }) => types.some(({ expression }) => expression.getText() === "JodsElement"))
  );
  const fieldsOf = (element: ts.ClassLikeDeclaration, ...names: string[]) =>
    element.members.filter(ts.isPropertyDeclaration).filter((field) => names.includes(field.name.getText()));
  const renderOf = (element: ts.ClassLikeDeclaration) =>
    element.members.filter(ts.isMethodDeclaration).find((method) => method.name.getText() === "render");

  if (classes.some((element) => fieldsOf(element, "store", "stores").some((field) => field.initializer))) {
    findings.push({
      severity: "info",
      rule: "unnecessary-store-declaration",
      message:
        "JodsElement declares store or stores even though render() can auto-track store reads.",
      suggestion:
        "render() tracks the stores it reads. Keep store/stores only when a store must repaint even if a given render does not read it.",
    });
  }

  if (buttonSendsForm(snippet)) {
    findings.push({
      severity: "error",
      rule: "button-sends-form",
      message: "A <button @click> in a <form> without @submit also sends the form: the page loads again.",
      suggestion:
        'Move the action to the form: <form @submit=${save}>. A button that should not send it needs type="button".',
    });
  }

  for (const { value, before } of templateValues(snippet)) {
    const event = DOM_EVENT.exec(before)?.[0].trim().replace(/=.*/, "");
    if (!event || ts.isStringLiteralLike(value)) continue;
    findings.push({
      severity: "error",
      rule: "on-attribute",
      message: `${event}=\${...} in jods/html is a plain attribute with the text of the function, so nothing happens.`,
      suggestion: `@${event.slice(2).toLowerCase()}=\${...}`,
    });
  }

  if (calls.some(({ expression: call }) => ts.isPropertyAccessExpression(call) && call.name.text === "key" && isTemplate(call.expression))) {
    findings.push({
      severity: "error",
      rule: "key-method",
      message: "html`...` has no key().",
      suggestion: "Write key=${item.id} on the first element of the row.",
    });
  }

  if ([...templateValues(snippet)].some(({ before, tags }) => tags > 1 && /\skey=["']?$/.test(before))) {
    const hydrate = imports.some(({ name, source }) => name === "html" && source === "jods/html/hydrate");
    findings.push({
      severity: hydrate ? "warning" : "info",
      rule: "key-inside-markup",
      message: `${hydrate ? "In jods/html/hydrate" : "Before jods 5.0"}, key=\${...} only works on the first element of a template. Further inside it is a plain attribute, so typed text can end up in another item.`,
      suggestion: "Give the element its own template: <main>${html`<todo-edit key=${todo.id} .todo=${todo}></todo-edit>`}</main>.",
    });
  }

  const persists = callsOf("persist");
  const histories = callsOf("history").flatMap((call) => {
    const id = call.arguments[0] ? rootOf(call.arguments[0]) : "";
    return id && id !== "this" ? { call, id } : [];
  });
  for (const { call, id } of histories) {
    const place = statementOf(call)?.parent;
    const loads = persists.filter(({ arguments: args }) =>
      args.some((arg) => ts.isIdentifier(arg) && arg.text === id)
    );
    // With an earlier persist(), it is loaded as far as the snippet shows.
    if (!place || loads.some((load) => load.pos < call.pos)) continue;
    if (!loads.some((load) => statementOf(load)?.parent === place)) continue;
    findings.push({
      severity: "error",
      rule: "history-before-persist",
      message: `history(${id}) starts before persist() loads ${id}, so Undo removes everything that was loaded.`,
      suggestion: "Call persist() first, then history().",
    });
  }

  for (const { expression, arguments: args } of persists) {
    const source = imports.find(({ local }) => local === expression.getText())?.source ?? "";
    const isText = (node?: ts.Expression) => !!node && ts.isStringLiteralLike(node);
    const isStorage = /^(?:(?:window|globalThis)\.)?(?:local|session)Storage$/.test(args[0]?.getText() ?? "");
    if (/^jods\/persist\/(?:local|session|indexeddb)$/.test(source) && (isText(args[0]) || isStorage)) {
      findings.push({
        severity: "error",
        rule: "persist-arguments",
        message: `persist() from ${source} takes the store first, and no storage.`,
        suggestion: 'persist(store, "key")',
      });
    } else if (source === "jods/persist" && isText(args[1])) {
      findings.push({
        severity: "error",
        rule: "persist-arguments",
        message: "persist() from jods/persist takes a storage first: persist(storage, store, { key }).",
        suggestion: 'For localStorage: import { persist } from "jods/persist/local", then persist(store, "key").',
      });
    }
  }

  for (const id of wrongReads(snippet)) {
    findings.push({
      severity: "error",
      rule: "computed-read",
      message: `${id} is a computed in a store: it is read like a value.`,
      suggestion: `${id}, without () or .value.`,
    });
  }

  // The methods are bound, so they can be taken out. A value taken out stays as it was.
  const copied = histories.flatMap(({ call: { parent } }) =>
    ts.isVariableDeclaration(parent) && ts.isObjectBindingPattern(parent.name)
      ? parent.name.elements
          .map(({ name, propertyName }) => (propertyName ?? name).getText())
          .filter((name) => /^(?:canUndo|canRedo|canBack|canForward|entries|currentIndex)$/.test(name))
      : []
  );
  if (copied.length) {
    findings.push({
      severity: "error",
      rule: "history-apart",
      message: `${copied.join(", ")} of history() taken out like this never changes.`,
      suggestion: `const todosHistory = history(todos), then read todosHistory.${copied[0]} each time.`,
    });
  }

  // `this.items = [...this.items, x]` is right for the element's own list, so skip `this`.
  for (const node of nodes) {
    if (!ts.isBinaryExpression(node) || node.operatorToken.kind !== ts.SyntaxKind.EqualsToken) continue;
    const { left, right } = node;
    if (!ts.isPropertyAccessExpression(left)) continue;
    const first = ts.isArrayLiteralExpression(right)
      ? right.elements[0]
      : ts.isObjectLiteralExpression(right)
        ? right.properties[0]
        : undefined;
    if (!first || !(ts.isSpreadElement(first) || ts.isSpreadAssignment(first))) continue;
    const place = left.getText();
    if (first.expression.getText() !== place || !mayBeStore(snippet, rootOf(left))) continue;
    findings.push({
      severity: "warning",
      rule: "copied-to-change",
      message: `${place} is copied to change part of it, so everything that reads it renders again.`,
      suggestion:
        "Change the part you mean: store.votes[id]++, store.items.push(item), store.items[i].done = true.",
    });
    break;
  }

  // `s.open = s.rows.find((row) => row.id === id)`: one row in two places. Right until
  // it is saved, synced or undone, so only when the snippet does that and changes the row.
  const keepers = [...persists, ...callsOf("sync"), ...callsOf("history")];
  /** `{ exclude: ["open"] }` or `{ include: ["rows"] }`: that key is not saved, so nothing comes back as a copy. */
  const leavesOut = (call: ts.CallExpression, key: string) =>
    call.arguments.filter(ts.isObjectLiteralExpression).some(({ properties }) =>
      properties.some((option) => {
        if (!ts.isPropertyAssignment(option) || !ts.isArrayLiteralExpression(option.initializer)) return false;
        const named = option.initializer.elements.some((item) => ts.isStringLiteralLike(item) && item.text === key);
        const name = option.name.getText();
        return (name === "exclude" && named) || (name === "include" && !named);
      })
    );
  for (const node of nodes) {
    if (!ts.isBinaryExpression(node) || node.operatorToken.kind !== ts.SyntaxKind.EqualsToken) continue;
    const { left } = node;
    const found = bare(node.right);
    if (!ts.isPropertyAccessExpression(left) || !ts.isIdentifier(left.expression)) continue;
    const id = left.expression.text;
    const key = left.name.text;
    const isKept = keepers.some(
      (call) => call.arguments.some((arg) => ts.isIdentifier(arg) && arg.text === id) && !leavesOut(call, key)
    );
    if (!isKept || !mayBeStore(snippet, id)) continue;
    const list = ts.isElementAccessExpression(found)
      ? found.expression
      : ts.isCallExpression(found) && calledName(found) === "find" && ts.isPropertyAccessExpression(found.expression)
        ? found.expression.expression
        : undefined;
    if (!list || !ts.isPropertyAccessExpression(list) || list.expression.getText() !== id) continue;
    const place = left.getText();
    const from = list.getText();
    // Taken out of the list, or copied: `s.open = { ...s.open }`. So it is in one place.
    const moved = nodes.some(
      (other) =>
        writtenBy(other)?.getText() === from ||
        (ts.isBinaryExpression(other) &&
          other.operatorToken.kind === ts.SyntaxKind.EqualsToken &&
          other.left.getText() === place &&
          ts.isObjectLiteralExpression(bare(other.right))) ||
        (ts.isCallExpression(other) &&
          ts.isPropertyAccessExpression(other.expression) &&
          MUTATORS.has(other.expression.name.text) &&
          other.expression.name.text !== "push" &&
          other.expression.expression.getText() === from)
    );
    const changes = nodes.some((other) => {
      const target = writtenBy(other);
      return !!target && ts.isPropertyAccessExpression(target) && bare(target.expression).getText() === place;
    });
    if (moved || !changes) continue;
    findings.push({
      severity: "warning",
      rule: "same-object-twice",
      message: `${place} is the same object as one in ${from}. After loading, sync or undo they are two, and a change to one does not show in the other.`,
      suggestion: `Keep the id, ${id}.${key}Id, and find the object when you need it: computed(() => ${from}.find((item) => item.id === ${id}.${key}Id)).`,
    });
    break;
  }

  const wholeFile = imports.some(({ name, source }) => name === "JodsElement" && source === "jods/element");
  const madeWithH = callsOf("h");
  const templates = nodes.filter(
    (node) => ts.isTaggedTemplateExpression(node) && ts.isIdentifier(node.tag) && isJods(node.tag.text, "html")
  );

  for (const element of classes) {
    for (const member of element.members) {
      const name = member.name?.getText() ?? "";
      const isMethod =
        ts.isMethodDeclaration(member) ||
        (ts.isPropertyDeclaration(member) && !!member.initializer && ts.isArrowFunction(member.initializer));
      if (!isMethod || !ELEMENT_METHODS.has(name)) continue;
      // Static methods are not on the element, and one that calls super.remove() means it.
      if (ts.getCombinedModifierFlags(member) & ts.ModifierFlags.Static) continue;
      if (member.getText().includes(`super.${name}(`)) continue;
      findings.push({
        severity: "warning",
        rule: "element-method",
        message: `Every HTML element has ${name} already, and ${name}() in the component replaces it.`,
        suggestion: "Use another name, such as removeItem() for remove().",
      });
    }
    const own = [...nodesIn(element)];
    const render = renderOf(element);
    if (render && returnsBareList(render)) {
      findings.push({
        severity: "error",
        rule: "bare-list-in-render",
        message: "render() returns a list of html templates, which shows as [object Object].",
        suggestion: "Return one template around the list: html`${items.map((item) => html`...`)}`.",
      });
    }
    // json(s.rows) and a store that the element declares are followed.
    const isDeclared = (id: string) =>
      fieldsOf(element, "store", "stores").some(
        ({ initializer }) => initializer && [...nodesIn(initializer)].some((node) => ts.isIdentifier(node) && node.text === id)
      );
    const wholes = [
      ...callsOf("json").map((call) => ({ call, from: call.arguments[0] })),
      ...calls.flatMap((call) => {
        const { expression } = call;
        return ts.isPropertyAccessExpression(expression) && expression.name.text === "getState" ? [{ call, from: expression.expression }] : [];
      }),
    ];
    if (
      render &&
      wholes.some(
        ({ call, from }) =>
          from && ts.isIdentifier(from) && mayBeStore(snippet, from.text) && !isDeclared(from.text) && isIn(call, render) && runsInRender(call, render)
      )
    ) {
      findings.push({
        severity: "warning",
        rule: "json-in-render",
        message: "json(store) and store.getState() in render() read the whole store, so the element renders after every change. Before jods 5.0, it does not follow them and can keep old values.",
        suggestion:
          "Read the keys that you show, or put the call inside a computed() and read that.",
      });
    }
    if (own.some((node) => writtenBy(node)?.getText() === "this.signal")) {
      findings.push({
        severity: "error",
        rule: "assigned-signal",
        message: "this.signal belongs to JodsElement since jods 4. Assigning it throws.",
        suggestion:
          "Pass the built-in one: addEventListener(type, fn, { signal: this.signal }) in onconnect(). It aborts when the element is removed.",
      });
    }

    const inside = element.members.find(
      (member) => ts.isClassStaticBlockDeclaration(member) && /^static\s*\{\s*this\.define\s*\(/.test(member.getText())
    );
    if (inside && fieldsOf(element, "props", "shadow", "hydrate").some((field) => field.pos > inside.pos)) {
      findings.push({
        severity: "error",
        rule: "define-before-static-fields",
        message:
          'static { this.define("..."); } is placed before static props, static shadow, or static hydrate.',
        suggestion:
          "Prefer ClassName.define(\"...\") after the class body. If you register inside the class, declare static props, static shadow, and static hydrate first, then static { this.define(\"...\"); }.",
      });
    }

    // In a whole file, a class that nothing mentions. An exported one can be registered elsewhere.
    const id = element.name?.text;
    const mentions = own.filter((node) => ts.isIdentifier(node) && node.text === id).length;
    if (id && wholeFile && !inside && !element.modifiers?.length && used.get(id) === mentions) {
      findings.push({
        severity: "warning",
        rule: "missing-define",
        message: `${id} is not registered in this file, so its tag stays empty.`,
        suggestion: `After the class: ${id}.define("my-tag"), with a dash in the name.`,
      });
    }

  }

  for (const { local, source } of imports) {
    if (!local || !source.startsWith("jods") || used.has(local)) continue;
    findings.push({
      severity: "warning",
      rule: "unused-jods-import",
      message: `Imported "${local}" from "${source}" is unused.`,
      suggestion: `Remove the unused import or call ${local}().`,
    });
  }

  const madeInRender = classes.some((element) => {
    const render = renderOf(element);
    // reconcileList() keeps the rows, and what is in them.
    if (!render || /\breconcileList\b/.test(render.getText())) return false;
    return madeWithH.some(
      (call) => isIn(call, render) && /^["'](?:input|textarea|select)["']$/.test(call.arguments[0]?.getText() ?? "")
    );
  });
  if (madeInRender) {
    findings.push({
      severity: "warning",
      rule: "h-recreates-form-controls",
      message:
        "render() creates an <input>, <textarea> or <select> with jods/h: a new one each time, so it loses its focus.",
      suggestion:
        "Use jods/html, or create it once in build() and change its properties in render().",
    });
  }
  const mixed = classes.some(
    (element) => madeWithH.some((call) => isIn(call, element)) && templates.some((template) => isIn(template, element))
  );
  if (mixed) {
    findings.push({
      severity: "warning",
      rule: "mixed-h-and-html",
      message: "This component mixes jods/h and jods/html.",
      suggestion:
        "Avoid mixing helpers in one component unless each branch has a clear reason, such as jods/html for a focused editor and jods/h for retained output.",
    });
  }

  if (
    /from\s+["']jods\/persist["']/.test(code) &&
    /\bpersist\s*\(\s*(?:(?:window|globalThis)\.)?(?:(?:local|session)Storage\b|\w+\s*\))/.test(code)
  ) {
    findings.push({
      severity: "info",
      rule: "persist-adapter",
      message: "jods/persist is for storage of your own, such as a server.",
      suggestion:
        'For localStorage, use the smaller jods/persist/local: persist(store, "key"). It also keeps the changes of other tabs. For sessionStorage: jods/persist/session.',
    });
  }

  return {
    findings,
    ok: findings.every((item) => item.severity !== "error"),
    note: "Finds known mistakes only. No finding is no proof that the code works: run it.",
  };
}

function shouldSkipDir(name: string): boolean {
  return SKIP_DIRS.has(name) || name.startsWith(".");
}

/** Collect code files under `root`, skipping node_modules / dist / .git. */
function walkCodeFiles(root: string, out: string[] = []): string[] {
  if (out.length >= MAX_FILES) return out;
  let entries;
  try {
    entries = readdirSync(root, { withFileTypes: true });
  } catch {
    return out;
  }
  for (const entry of entries) {
    if (out.length >= MAX_FILES) break;
    if (entry.isDirectory()) {
      if (shouldSkipDir(entry.name)) continue;
      walkCodeFiles(join(root, entry.name), out);
      continue;
    }
    if (!entry.isFile() || !CODE_EXT.test(entry.name)) continue;
    out.push(join(root, entry.name));
  }
  return out;
}

function missingPathFinding(path: string): Finding {
  return {
    severity: "error",
    rule: "missing-path",
    message: `Path does not exist: ${path}`,
    suggestion: "Pass an existing projectDir or file/directory path.",
  };
}

function resolveCheckTargets(input: {
  paths?: string[];
  projectDir?: string;
}): { root: string; files: string[]; missing: Finding[] } {
  const root = resolve(input.projectDir ?? process.cwd());
  const missing: Finding[] = [];
  if (input.projectDir && !existsSync(root)) {
    missing.push(missingPathFinding(input.projectDir));
    return { root, files: [], missing };
  }
  if (input.paths?.length) {
    const files = input.paths.flatMap((path) => {
      const abs = resolve(root, path);
      if (!existsSync(abs)) {
        missing.push(missingPathFinding(path));
        return [];
      }
      const stat = statSync(abs);
      if (stat.isDirectory()) return walkCodeFiles(abs);
      if (stat.isFile() && CODE_EXT.test(abs)) return [abs];
      return [];
    });
    return { root, files: [...new Set(files)].slice(0, MAX_FILES), missing };
  }
  return { root, files: walkCodeFiles(root).slice(0, MAX_FILES), missing };
}

/**
 * Find common jods mistakes in a code snippet, or across files in a project.
 * Snippet mode stays backwards-compatible. With `paths` and/or `projectDir`,
 * returns per-file findings as well as a flat `findings` list.
 */
export function checkJodsUsage(input: {
  snippet?: string;
  paths?: string[];
  projectDir?: string;
}): CheckJodsUsageResult {
  const hasSnippet = typeof input.snippet === "string";
  const hasScan = Boolean(input.paths?.length || input.projectDir);

  if (!hasSnippet && !hasScan) {
    throw new Error('check_jods_usage needs a "snippet", or "paths" / "projectDir" to scan.');
  }

  if (hasSnippet && !hasScan) {
    return checkSnippet(input.snippet ?? "");
  }

  const { root, files, missing } = resolveCheckTargets(input);
  const fileResults: FileCheckResult[] = [];
  if (missing.length) {
    return {
      findings: missing,
      ok: false,
      note: "One or more scan paths do not exist.",
      files: missing.map((finding) => ({
        path: finding.message.replace(/^Path does not exist: /, ""),
        findings: [finding],
        ok: false,
      })),
    };
  }

  for (const abs of files) {
    let text: string;
    try {
      const size = statSync(abs).size;
      if (size > MAX_FILE_BYTES) {
        fileResults.push({
          path: relative(root, abs) || abs,
          findings: [],
          ok: true,
          note: `Skipped: file larger than ${MAX_FILE_BYTES} bytes.`,
        });
        continue;
      }
      text = readFileSync(abs, "utf8");
    } catch {
      fileResults.push({
        path: relative(root, abs) || abs,
        findings: [],
        ok: true,
        note: "Skipped: could not read file.",
      });
      continue;
    }

    // Optional snippet is checked as an extra virtual file when scanning.
    const result = checkSnippet(text);
    fileResults.push({
      path: relative(root, abs) || abs,
      findings: result.findings,
      ok: result.ok,
      note: result.note,
    });
  }

  if (hasSnippet) {
    const snippetResult = checkSnippet(input.snippet ?? "");
    fileResults.unshift({
      path: "<snippet>",
      findings: snippetResult.findings,
      ok: snippetResult.ok,
      note: snippetResult.note,
    });
  }

  const findings = fileResults.flatMap((file) =>
    file.findings.map((finding) => ({
      ...finding,
      message: `${file.path}: ${finding.message}`,
    }))
  );

  return {
    findings,
    ok: fileResults.every((file) => file.ok),
    note:
      files.length >= MAX_FILES
        ? `Checked ${fileResults.length} file(s) (capped at ${MAX_FILES}). Finds known mistakes only.`
        : `Checked ${fileResults.length} file(s). Finds known mistakes only. No finding is no proof that the code works: run it.`,
    files: fileResults,
  };
}
