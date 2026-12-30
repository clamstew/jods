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

/** The entry to suggest for a name that several entries export. */
const HOME: Record<string, string> = { persist: "jods/persist", diff: "jods/diff" };

/** What does the same in jods 7. `from "jods/persist/local"` is in most code an agent has seen. */
const KEEP = 'For this device: import { persist } from "jods/persist", and persist(store, "key"). For everybody: import { persist, sync } from "jods/live", and next to it sync(store, "/live"). https://jods.run/upgrading#save-and-share';

const CLASS_FORM =
  'import { JodsElement } from "jods/element"; class MyApp extends JodsElement { render() { return html`...`; } } and then MyApp.define("my-app").';

const SHORT_FORM =
  'A component that only shows something: import { define } from "jods/element"; define("my-app", () => html`...`), or with props define("my-app", { size: 40 }, ({ size }) => html`...`).';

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

/** Surely a store: the snippet makes `id` with store(). */
function isMade({ declared, isJods }: Snippet, id: string): boolean {
  return !!declared.get(id)?.every(
    (value) => value && ts.isCallExpression(value) && ts.isIdentifier(value.expression) && isJods(value.expression.text, "store")
  );
}

/** Functions of jods that take a store. */
const TAKES_STORE = ["onUpdate", "json", "persist", "history", "sync", "serve", "batch"];

/**
 * The names that are surely a store of jods: made with its store(), or given to one of its
 * functions. Other libraries have subscribe() and setState() too, so any other name is not enough.
 */
function storesOf(snippet: Snippet): Set<string> {
  const { nodes, declared, isJods } = snippet;
  const stores = new Set([...declared.keys()].filter((id) => isMade(snippet, id)));
  for (const node of nodes) {
    if (!ts.isCallExpression(node) || !ts.isIdentifier(node.expression)) continue;
    const [made] = node.arguments;
    const called = node.expression.text;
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
    } else if (/^jods\/(?:persist\/|sync(?:\/|$))/.test(source)) {
      findings.set(source, {
        severity: "error",
        rule: "wrong-import",
        message: `"${source}" is gone since jods 7.0.`,
        suggestion: KEEP,
      });
    } else if (!entry) {
      findings.set(source, {
        severity: "error",
        rule: "wrong-import",
        message: `"${source}" does not exist.`,
        suggestion: id === "defineComponent" ? `${SHORT_FORM} Or ${CLASS_FORM}` : `The entries are: ${SUBPATHS.join(", ")}.`,
      });
    } else if (id !== "*" && !entry.includes(id)) {
      const home = HOME[id] ?? SUBPATHS.find((subpath) => EXPORTS[subpath].includes(id));
      findings.set(`${source} ${id}`, {
        severity: "error",
        rule: "wrong-import",
        message: `"${source}" does not export ${id === "default" ? "a default" : id} (jods ${JODS_VERSION}).`,
        suggestion: id === "defineComponent" ? `${SHORT_FORM} Or ${CLASS_FORM}` : id === "usePersist" ? KEEP : home ? `import { ${id} } from "${home}"` : `It exports: ${entry.join(", ")}.`,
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

export function checkJodsUsage(
  input: { snippet: string }
): { findings: Finding[]; ok: boolean; note: string } {
  const snippet = readSnippet(input.snippet ?? "");
  const { code, nodes, imports, reexports, declared, used, isJods } = snippet;
  const sources = [...imports, ...reexports].map(({ source }) => source);
  if (sources.some((source) => !source.startsWith(".")) && !/["'`](?:[^"'`\s]*\/)?jods(?:[@/][^"'`]*)?["'`]/.test(code)) {
    return { findings: [], ok: true, note: "Not checked: this file does not import jods." };
  }
  const findings = wrongImports(snippet);
  const calls = nodes.filter(ts.isCallExpression);
  /** Calls of jods' own function: `history(...)`. */
  const callsOf = (id: string) =>
    calls.filter(({ expression }) => ts.isIdentifier(expression) && isJods(expression.text, id));

  /** The functions of components without a class: define("my-app", () => ...), or with props before the function. */
  const renders: Fn[] = [];
  for (const { expression, arguments: args } of calls) {
    const isStatic = expression.getText() === "JodsElement.define";
    if (!isStatic && !imports.some(({ local, name, source }) => local === expression.getText() && name === "define" && source.startsWith("jods"))) continue;
    const given = args.slice(1).map(bare);
    const functions = given.map((one) => (isFn(one) ? one : ts.isIdentifier(one) ? declared.get(one.text)?.find(isFn) : undefined));
    const last = functions.at(-1);
    const wrong =
      isStatic && given.length ? "JodsElement.define() is for a class and takes only the name, so this shows nothing."
      : functions[0] && given.length > 1 ? "define() takes the props before the function."
      : given.length && ts.isObjectLiteralExpression(given.at(-1)!) ? "define() takes a class or a function, not an object."
      : "";
    if (last && !wrong) renders.push(last);
    if (wrong) findings.push({ severity: "error", rule: "function-component", message: wrong, suggestion: `${SHORT_FORM} Or ${CLASS_FORM}` });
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

  for (const [method, instead] of [
    ["subscribe", (id: string) => `import { onUpdate } from "jods": onUpdate(${id}, () => ...)`],
    ["getState", (id: string) => `Read what you need, such as ${id}.count. For all of it as plain data: json(${id}).`],
  ] as const) {
    const call = calls.find(({ expression }) => isMethodOf(expression, method));
    if (!call) continue;
    findings.push({
      severity: "error",
      rule: "store-method",
      message: `A store has no ${method}() since jods 7.0. It has only your data.`,
      suggestion: instead(rootOf(call.expression)),
    });
  }

  const setState = calls.find(({ expression }) => isMethodOf(expression, "setState"));
  if (setState) {
    const id = rootOf(setState.expression);
    findings.push({
      severity: "error",
      rule: "set-state",
      message: "A store has no setState() since jods 5.0.",
      suggestion: `Write the keys, or several with Object.assign(${id}, { ... }). It is one onUpdate run and one undo step; across turns use history(${id}, { throttleMs }).`,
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
    findings.push({
      severity: "info",
      rule: "key-inside-markup",
      message: `Before jods 5.0, key=\${...} only works on the first element of a template. Further inside it is a plain attribute, so typed text can end up in another item.`,
      suggestion: "Give the element its own template: <main>${html`<todo-edit key=${todo.id} .todo=${todo}></todo-edit>`}</main>.",
    });
  }

  // The order of jods 6 and of other libraries: persist("todos", s), persist(localStorage, s), sync(socket, s).
  const NO_STORE =
    /^(?:["'`[]|new (?:WebSocket|BroadcastChannel)\b|(?:(?:window|globalThis)\.)?(?:local|session)Storage$)/;
  for (const [name, call] of [
    ["persist", 'persist(store, "key")'],
    ["sync", 'sync(store, "/live")'],
    ["serve", "serve(store, socket, { canWrite })"],
  ]) {
    for (const { arguments: args } of callsOf(name)) {
      const [first, second, third] = args.map(bare);
      if (!first) continue;
      const isTurned = ts.isIdentifier(first) && !isMade(snippet, first.text) && !!second && isMade(snippet, second.getText());
      if (isTurned || NO_STORE.test(first.getText())) {
        findings.push({
          severity: "error",
          rule: "live-arguments",
          message: `${name}() takes one store, and it comes first.`,
          suggestion: `${call}. For several stores, one call for each.`,
        });
      } else if (name === "persist" && [second, third].some((arg) => arg && ts.isObjectLiteralExpression(arg))) {
        findings.push({
          severity: "error",
          rule: "live-arguments",
          message: "persist() has no options since jods 7.0. With an object as an argument, nothing is saved.",
          suggestion: `${call}. What should not be saved goes in a store of its own. For another shape, change the data after persist(). https://jods.run/guides/save-and-share`,
        });
      }
    }
  }

  // Each saves in its own way, and jods/persist does not know what the server has.
  const from = (name: string, source: string) => imports.some((one) => one.name === name && one.source === source);
  if (from("persist", "jods/persist") && from("sync", "jods/live")) {
    const shared = new Set(callsOf("sync").map((call) => call.arguments[0]?.getText()));
    if (callsOf("persist").some((call) => shared.has(call.arguments[0]?.getText()))) {
      findings.push({
        severity: "error",
        rule: "persist-and-sync",
        message: "This store is saved with jods/persist and shared with jods/live. What was changed without a connection would be gone after a reload.",
        suggestion: 'Take both from one: import { persist, sync } from "jods/live". The calls stay the same.',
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
  const copied = callsOf("history").flatMap(({ parent }) =>
    ts.isVariableDeclaration(parent) && ts.isObjectBindingPattern(parent.name)
      ? parent.name.elements
          .map(({ name, propertyName }) => (propertyName ?? name).getText())
          .filter((name) => /^(?:canUndo|canRedo|canBack|canForward|entries|currentIndex|length)$/.test(name))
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

  // `s.open = s.rows.find((row) => row.id === id)`: one row in two places. In a store that is saved
  // or shared they are two, so only when the snippet does that and changes the row.
  const keepers = [...callsOf("persist"), ...callsOf("sync"), ...callsOf("serve")];
  for (const node of nodes) {
    if (!ts.isBinaryExpression(node) || node.operatorToken.kind !== ts.SyntaxKind.EqualsToken) continue;
    const { left } = node;
    const found = bare(node.right);
    if (!ts.isPropertyAccessExpression(left) || !ts.isIdentifier(left.expression)) continue;
    const id = left.expression.text;
    const key = left.name.text;
    const isKept = keepers.some(({ arguments: [arg] }) => arg && ts.isIdentifier(arg) && arg.text === id);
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
      message: `${place} is the same object as one in ${from}. In a store that is saved or shared they are two, and a change to one does not show in the other.`,
      suggestion: `Keep the id, ${id}.${key}Id, and find the object when you need it: computed(() => ${from}.find((item) => item.id === ${id}.${key}Id)).`,
    });
    break;
  }

  const wholeFile = imports.some(({ name, source }) => name === "JodsElement" && ["jods/element", "jods/web"].includes(source));
  const madeWithH = callsOf("h");
  const templates = nodes.filter(
    (node) => ts.isTaggedTemplateExpression(node) && ts.isIdentifier(node.tag) && isJods(node.tag.text, "html")
  );

  const drawn: { render: Fn; element?: ts.ClassLikeDeclaration }[] = [
    ...classes.flatMap((element) => [renderOf(element)].filter((render) => !!render).map((render) => ({ render: render!, element }))),
    ...renders.map((render) => ({ render })),
  ];
  for (const { render, element } of drawn) {
    if (returnsBareList(render)) {
      findings.push({
        severity: "error",
        rule: "bare-list-in-render",
        message: "render() returns a list of html templates, which shows as [object Object].",
        suggestion: "Return one template around the list: html`${items.map((item) => html`...`)}`.",
      });
    }
    // json(s.rows) and a store that the element declares are followed.
    const isDeclared = (id: string) =>
      !!element && fieldsOf(element, "store", "stores").some(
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
  }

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
    if (inside && fieldsOf(element, "props", "shadow").some((field) => field.pos > inside.pos)) {
      findings.push({
        severity: "error",
        rule: "define-before-static-fields",
        message:
          'static { this.define("..."); } is placed before static props or static shadow.',
        suggestion:
          "Prefer ClassName.define(\"...\") after the class body. If you register inside the class, declare static props and static shadow first, then static { this.define(\"...\"); }.",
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

  const madeInRender = drawn.some(({ render }) => {
    // reconcileList() keeps the rows, and what is in them.
    if (/\breconcileList\b/.test(render.getText())) return false;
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
  const mixed = [...classes, ...renders].some(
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

  return {
    findings,
    ok: findings.every((item) => item.severity !== "error"),
    note: "Finds known mistakes only. No finding is no proof that the code works: run it.",
  };
}
