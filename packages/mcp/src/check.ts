import ts from "typescript";
import { JODS_VERSION, SUBPATHS } from "./constants.js";
import { EXPORTS } from "./exports.js";
import { newNames, type Target } from "./released.js";
import {
  bare,
  calledName,
  cutBetween,
  isFn,
  isMember,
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

/** The entry to suggest for a name that several entries export. */
const HOME: Record<string, string> = { persist: "jods/persist/local" };

const MUTATORS = new Set(["push", "splice", "pop", "shift", "unshift", "sort", "reverse"]);

/** They call their function at once, so what is in it runs in render() too. */
const AT_ONCE = new Set(["map", "flatMap", "filter", "find", "some", "every", "forEach", "reduce", "sort"]);

const DOM_EVENT =
  /\son(?:click|dblclick|input|change|submit|reset|focus|blur|key\w+|mouse\w+|pointer\w+|touch\w+|drag\w*|drop|scroll|wheel|toggle|close|load|error)=["']?$/i;

const name = (id: string) => id.replace(/\$/g, "\\$");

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
    const read = (text: string) => {
      const start = text.lastIndexOf("<");
      tag = (start < 0 ? tag + text : text.slice(start)).slice(-1000);
    };
    read(head.text);
    for (const { expression, literal } of templateSpans) {
      yield { value: bare(expression), before: tag, after: literal.text.split(">", 1)[0] };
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

const readsValue = (node: ts.Node) =>
  [...nodesIn(node)].some((inner) => ts.isPropertyAccessExpression(inner) && inner.name.text === "value");

/** Does typing in a field with this handler write to the store `id` on every key? */
function typesInto(id: string, handler: ts.Expression, { functions, imports }: Snippet): boolean {
  handler = bare(handler);
  const writes = (fn: Fn, theText: boolean) =>
    [...nodesIn(fn)].some((node) => {
      const target = writtenBy(node);
      if (!target || !isMember(target) || rootOf(target) !== id) return false;
      return !theText || (ts.isBinaryExpression(node) && readsValue(node.right));
    });
  const nameOf = (node: ts.Expression) => {
    node = bare(node);
    if (ts.isIdentifier(node)) return node.text;
    if (!ts.isPropertyAccessExpression(node)) return "";
    return node.expression.kind === ts.SyntaxKind.ThisKeyword ? node.name.text : "";
  };
  if (!isFn(handler)) {
    // A handler from outside the snippet may do the same. Of an imported one, nothing is known.
    const passed = nameOf(handler);
    return !!passed && !imports.some(({ local }) => local === passed) && (functions.get(passed)?.some((fn) => writes(fn, true)) ?? true);
  }
  return (
    writes(handler, true) ||
    // It hands the text to a function of the snippet that writes it: `e => setTitle(e.target.value)`.
    [...nodesIn(handler)].some(
      (node) =>
        ts.isCallExpression(node) &&
        node.arguments.some(readsValue) &&
        !!functions.get(nameOf(node.expression))?.some((fn) => writes(fn, false))
    )
  );
}

/** The handlers that run on every key: not those of a <select>, a radio button or a checkbox. */
function typingHandlers(snippet: Snippet): ts.Expression[] {
  const found: ts.Expression[] = [];
  const byChoice = (tag: string) => /^<select\b|\stype=["']?(?:radio|checkbox)/i.test(tag);
  for (const { value, before, after } of templateValues(snippet)) {
    if (/\s@input=["']?$/.test(before) && !byChoice(before + after)) found.push(value);
  }
  for (const node of snippet.nodes) {
    if (ts.isJsxAttribute(node) && /^on(?:input|change)$/i.test(node.name.getText())) {
      const value = node.initializer && ts.isJsxExpression(node.initializer) && node.initializer.expression;
      const others = node.parent.properties.filter((other) => other !== node).map((other) => other.getText());
      if (value && !byChoice(`<${node.parent.parent.tagName.getText()} ${others.join(" ")}`)) found.push(value);
    } else if (ts.isCallExpression(node) && calledName(node) === "addEventListener") {
      const [type, handler] = node.arguments;
      if (handler && ts.isStringLiteralLike(type) && type.text === "input") found.push(handler);
    } else if (ts.isPropertyAssignment(node) && /^(?:oninput|onChange)$/i.test(node.name.getText())) {
      found.push(node.initializer);
    } else if (ts.isBinaryExpression(node) && writtenBy(node) && ts.isPropertyAccessExpression(node.left)) {
      if (node.left.name.text === "oninput") found.push(node.right);
    }
  }
  return found;
}

function wrongImports({ imports, reexports }: Snippet): Finding[] {
  const findings = new Map<string, Finding>();
  for (const { name: id, source } of [...imports, ...reexports]) {
    if (!/^jods(?:\/|$)/.test(source) || source === "jods/package.json") continue;
    const entry = Object.hasOwn(EXPORTS, source) ? EXPORTS[source] : undefined;
    if (!entry) {
      findings.set(source, {
        severity: "error",
        rule: "wrong-import",
        message: `"${source}" does not exist.`,
        suggestion: `The entries are: ${SUBPATHS.join(", ")}.`,
      });
    } else if (id !== "*" && !entry.includes(id)) {
      const home = HOME[id] ?? SUBPATHS.find((subpath) => EXPORTS[subpath].includes(id));
      findings.set(`${source} ${id}`, {
        severity: "error",
        rule: "wrong-import",
        message: `"${source}" does not export ${id === "default" ? "a default" : id} (jods ${JODS_VERSION}).`,
        suggestion: home ? `import { ${id} } from "${home}"` : `It exports: ${entry.join(", ")}.`,
      });
    }
  }
  return [...findings.values()];
}

/** Reads of a computed in a store as `store.total()` or `store.total.value`. */
function wrongReads(snippet: Snippet): Set<string> {
  const { nodes, declared, isJods } = snippet;
  const computeds = new Map<string, ts.CallExpression>();
  for (const [id, [made, ...others]] of declared) {
    if (others.length || !made || !ts.isCallExpression(made) || !mayBeStore(snippet, id)) continue;
    const [start] = made.arguments;
    if (!start || !ts.isObjectLiteralExpression(start)) continue;
    for (const field of start.properties) {
      if (!ts.isPropertyAssignment(field)) continue;
      const value = bare(field.initializer);
      if (!ts.isCallExpression(value) || !ts.isIdentifier(value.expression)) continue;
      if (isJods(value.expression.text, "computed")) computeds.set(`${id}.${field.name.getText()}`, value);
    }
  }
  const wrong = new Set<string>();
  if (!computeds.size) return wrong;
  for (const node of nodes) {
    if (!ts.isCallExpression(node) && !ts.isPropertyAccessExpression(node)) continue;
    const read = bare(node.expression);
    if (!ts.isPropertyAccessExpression(read) || !ts.isIdentifier(read.expression)) continue;
    const id = `${read.expression.text}.${read.name.text}`;
    const made = computeds.get(id);
    if (!made) continue;
    const [compute] = made.arguments;
    if (ts.isCallExpression(node)) {
      // The value can be a function.
      if (isFn(compute) && !returnsOf(compute).some((value) => isFn(bare(value)))) wrong.add(id);
    } else if (node.name.text === "value" && !/\bvalue\b/.test(made.getText())) {
      wrong.add(id);
    }
  }
  return wrong;
}

export function checkJodsUsage(
  input: { snippet: string },
  target: Target = "npm"
): { findings: Finding[]; ok: boolean; note: string } {
  const snippet = readSnippet(input.snippet ?? "");
  const { raw, code, nodes, imports, declared, used, isJods } = snippet;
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
    return isFn(component) || (ts.isIdentifier(component) && !!declared.get(component.text)?.some(isFn));
  });
  if (takesFunction) {
    findings.push({
      severity: "error",
      rule: "function-component",
      message: "define() takes a class, not a function.",
      suggestion:
        'class MyApp extends JodsElement { render() { return html`...`; } } and then MyApp.define("my-app").',
    });
  }

  for (const { expression, arguments: args } of calls) {
    const [listener] = args;
    if (!ts.isPropertyAccessExpression(expression) || expression.name.text !== "subscribe" || !isFn(listener)) continue;
    // Other libraries have subscribe() too.
    const owner = rootOf(expression.expression);
    if (!mayBeStore(snippet, owner) || (!declared.has(owner) && /["']rxjs/.test(code))) continue;
    for (const { name: param } of listener.parameters) {
      if (!ts.isIdentifier(param)) continue;
      const isPart = (place: ts.Expression) => isMember(place) && rootOf(place) === param.text;
      const changes = [...nodesIn(listener)].some((node) => {
        const place = writtenBy(node);
        if (place) return isPart(place);
        if (!ts.isCallExpression(node) || !ts.isPropertyAccessExpression(node.expression)) return false;
        return MUTATORS.has(node.expression.name.text) && isPart(node.expression.expression);
      });
      if (!changes) continue;
      findings.push({
        severity: "error",
        rule: "subscribe-snapshot-mutation",
        message: `subscribe() callback mutates snapshot argument "${param.text}".`,
        suggestion:
          "Treat (state, prevState) as read-only JSON snapshots. Mutate the live store proxy instead.",
      });
    }
  }

  // Two writes to one store on lines that follow each other, while something
  // that runs on every write listens to that store. Components render once per
  // event anyway. Blank lines (comments are gone by now) do not separate writes.
  const lines = code.split(/\r?\n/).filter((line) => line.trim());
  const written = lines.map(
    (line) =>
      /^\s*([A-Za-z_$][\w$]*)(?:\.[A-Za-z_$][\w$]*|\[[^\]]+\])+\s*(?:[-+*/%]?=(?!=)|\+\+|--)/.exec(
        line
      )?.[1]
  );
  const heard = new Map<string, number>();
  const heardAt = (root: string) => {
    const known = heard.get(root);
    if (known !== undefined) return known;
    const listener = new RegExp(
      `\\bonUpdate\\s*\\(\\s*${name(root)}\\b|\\bhistory\\s*\\(\\s*${name(root)}\\s*\\)|(?<![\\w$.])${name(root)}\\.subscribe\\s*\\(`
    );
    const at = lines.findIndex((line) => listener.test(line));
    heard.set(root, at);
    return at;
  };
  const inARow = written.some((root, i) => {
    if (!root || root !== written[i + 1]) return false;
    const at = heardAt(root);
    // Writes at the top level that run before the listener exists do not reach it.
    return at >= 0 && !(/^\S/.test(lines[i]) && at > i);
  });
  if (inARow && !/\bbatch\s*\(/.test(code)) {
    findings.push({
      severity: "warning",
      rule: "missing-batch",
      message: "Several store writes in a row, and a listener here runs on each one.",
      suggestion:
        'Import { batch } from "jods/batch" and wrap the consecutive writes: batch(store, () => { ... }).',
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

  const tooNew = newNames(target);
  if (tooNew && histories.length) {
    const made = histories.flatMap(({ call: { parent } }) =>
      ts.isVariableDeclaration(parent) && ts.isIdentifier(parent.name) ? parent.name.text : []
    );
    const names = nodes.flatMap((node) =>
      ts.isPropertyAccessExpression(node) &&
      ts.isIdentifier(node.expression) &&
      made.includes(node.expression.text) &&
      Object.hasOwn(tooNew, node.name.text)
        ? node.name.text
        : []
    );
    for (const id of new Set(names)) {
      findings.push({
        severity: "warning",
        rule: "newer-name",
        message: `${id} of jods/history is new in jods 4.6. jods ${JODS_VERSION} does not have it.`,
        suggestion: `With ${JODS_VERSION}: ${tooNew[id]}.`,
      });
    }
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

  const recorded = histories.filter(({ call }) => call.arguments.length === 1);
  if (recorded.length) {
    const handlers = typingHandlers(snippet);
    if (recorded.some(({ id }) => handlers.some((handler) => typesInto(id, handler, snippet)))) {
      findings.push({
        severity: "warning",
        rule: "undo-step-per-key",
        message: "history(store) records every write, so typing makes one undo step per key.",
        suggestion:
          "Use history(store, { throttleMs: 300 }), and call flush() on blur to end a step.",
      });
    }
  }

  const wholeFile = imports.some(({ name, source }) => name === "JodsElement" && source === "jods/element");
  const madeWithH = callsOf("h");
  const templates = nodes.filter(
    (node) => ts.isTaggedTemplateExpression(node) && ts.isIdentifier(node.tag) && isJods(node.tag.text, "html")
  );

  for (const element of classes) {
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
    if (render && callsOf("json").some((call) => isIn(call, render) && runsInRender(call, render))) {
      findings.push({
        severity: "warning",
        rule: "json-in-render",
        message: "json() in render() returns a plain copy, so later nested changes are not shown.",
        suggestion:
          "Read the store directly, or put json() inside a computed() and read that.",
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

    // In a list from a store, push() is right. The default list is shared by all elements, and frozen in development.
    for (const { initializer } of fieldsOf(element, "props")) {
      const defaults = initializer && bare(initializer);
      if (!defaults || !ts.isObjectLiteralExpression(defaults)) continue;
      for (const prop of defaults.properties) {
        if (!ts.isPropertyAssignment(prop) || !ts.isArrayLiteralExpression(bare(prop.initializer))) continue;
        const key = prop.name.getText();
        const changed = own.some(
          (node) =>
            ts.isCallExpression(node) &&
            ts.isPropertyAccessExpression(node.expression) &&
            MUTATORS.has(node.expression.name.text) &&
            node.expression.expression.getText() === `this.${key}`
        );
        if (!changed || raw.includes(`.${key}=\${`)) continue;
        findings.push({
          severity: "info",
          rule: "static-props-inplace-mutation",
          message: `this.${key} is changed in place. That is right for a list from a store, and wrong for the default list: all elements share that one.`,
          suggestion: `From a store: leave it. The element's own list: this.${key} = [...this.${key}, item], or keep it in a store().`,
        });
      }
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

  if (/from\s+["']jods\/(sync|stream)["']/.test(code) && /\bthrottle\s*:/.test(code)) {
    findings.push({
      severity: "warning",
      rule: "sync-throttle",
      message: "throttle is the old name of this option.",
      suggestion: "Use throttleMs, as in jods/history. Before jods 4, only throttle works.",
    });
  }

  if (/from\s+["']jods\/stream["']/.test(code)) {
    if (!/\b(WebSocket|EventSource|BroadcastChannel|ReadableStream|into|parseJson)\b/.test(code)) {
      findings.push({
        severity: "info",
        rule: "stream-transport",
        message: "jods/stream is imported. Confirm the event source and destination.",
        suggestion:
          "Pass a WebSocket, EventSource, BroadcastChannel, ReadableStream, async iterable, or function source. Use into, parseJson, and throttleMs as needed.",
      });
    }
  }
  if (/from\s+["']jods\/sync["']/.test(code)) {
    if (!/\b(syncWithBroadcastChannel|WebSocket|BroadcastChannel|send)\b/.test(code)) {
      findings.push({
        severity: "info",
        rule: "sync-transport",
        message: "jods/sync needs a socket-like transport.",
        suggestion:
          "Pass an object with send/onmessage, or call syncWithBroadcastChannel(store, channelName).",
      });
    }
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

  if (
    /class\s+\w+\s+extends\s+JodsElement/.test(code) &&
    /shadowrootmode\s*=\s*["']open["']/.test(code) &&
    !/static\s+shadow\s*=/.test(code)
  ) {
    findings.push({
      severity: "warning",
      rule: "open-dsd-without-shadow",
      message:
        "Open Declarative Shadow DOM markup is present without static shadow = true.",
      suggestion:
        "Add static shadow = true so render() targets the reused shadowRoot. Optionally set static hydrate = true to keep the static DSD until the first update.",
    });
  }

  return {
    findings,
    ok: findings.every((item) => item.severity !== "error"),
    note: "Finds known mistakes only. No finding is no proof that the code works: run it.",
  };
}
