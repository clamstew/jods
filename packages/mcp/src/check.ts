import ts from "typescript";
import { JODS_VERSION, SUBPATHS } from "./constants.js";
import { EXPORTS } from "./exports.js";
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

/** `x === "a" ? html`...` : ...`, or `if (x === "a") return html`...`;`: what is compared, and with which text. */
function textStep(test: ts.Expression, view?: ts.Expression): { of: string; text: string } | undefined {
  test = bare(test);
  if (!view || !isTemplate(view) || !ts.isBinaryExpression(test) || !/^===?$/.test(test.operatorToken.getText())) return;
  const { left, right } = test;
  if (!ts.isStringLiteralLike(right) || !(ts.isIdentifier(left) || isMember(left))) return;
  return { of: left.getText(), text: right.text };
}

/** Three steps or more below each other that compare the same value. An object with a view for each text does the same. */
function viewsByText({ nodes, isJods }: Snippet): { of: string; text: string } | undefined {
  if (!isJods("html", "html")) return;
  for (const node of nodes) {
    const steps: ReturnType<typeof textStep>[] = [];
    if (ts.isConditionalExpression(node)) {
      if (ts.isConditionalExpression(node.parent) && node.parent.whenFalse === node) continue;
      for (let at: ts.Expression = node; ts.isConditionalExpression(at); at = bare(at.whenFalse)) {
        steps.push(textStep(at.condition, at.whenTrue));
      }
    } else if (ts.isBlock(node)) {
      for (const at of node.statements) {
        const then = ts.isIfStatement(at) && !at.elseStatement ? at.thenStatement : undefined;
        const only = then && ts.isBlock(then) && then.statements.length === 1 ? then.statements[0] : then;
        steps.push(only && ts.isReturnStatement(only) ? textStep((at as ts.IfStatement).expression, only.expression) : undefined);
      }
    }
    let texts: string[] = [];
    let of = "";
    for (const step of steps) {
      if (step?.of !== of || texts.includes(step.text)) texts = [];
      of = step?.of ?? "";
      if (step && texts.push(step.text) === 3) return { of, text: texts[0] };
    }
  }
}

/** The parts of `form.name = e.target.value`, when `e => ...` does nothing else. */
function fieldWrite(handler: ts.Expression): { store: string; key: string; reads: string } | undefined {
  if (!ts.isArrowFunction(handler) || handler.parameters.length !== 1) return;
  let body: ts.Node = handler.body;
  if (ts.isBlock(body) && body.statements.length === 1) body = body.statements[0];
  if (ts.isExpressionStatement(body)) body = body.expression;
  const write = bare(body as ts.Expression);
  if (!ts.isBinaryExpression(write) || write.operatorToken.kind !== ts.SyntaxKind.EqualsToken) return;
  const { left, right } = write;
  const [, event, reads] = /^(\w+)\.(?:target|currentTarget)\.(value|checked)$/.exec(right.getText()) ?? [];
  if (!event || event !== handler.parameters[0].name.getText() || !ts.isPropertyAccessExpression(left)) return;
  const store = left.expression.getText();
  // `this[name]` could be anything of the element.
  return /^(?!this$)[\w$.]+$/.test(store) ? { store, key: left.name.text, reads } : undefined;
}

/**
 * Three fields or more in one template that each write their own key of one store. One handler
 * around them does the same only when nothing else in there sends an input event. So another
 * field, a component, or a call that can bring one means no.
 */
function fieldsWithOwnHandler({ nodes, isJods }: Snippet): { store: string; hasCheckbox: boolean } | undefined {
  for (const node of nodes) {
    if (!ts.isTaggedTemplateExpression(node) || !ts.isTemplateExpression(node.template)) continue;
    if (!ts.isIdentifier(node.tag) || !isJods(node.tag.text, "html")) continue;
    const { head, templateSpans } = node.template;
    // The text of the template, with a number for each value.
    const text = cutBetween(head.text + templateSpans.map(({ literal }, i) => `\0${i}\0${literal.text}`).join(""), "<!--", "-->");
    const aTag = /<[a-z](?:[^<>"']|"[^"]*"|'[^']*')*>/gi;
    const tags = text.match(aTag) ?? [];
    const fields = tags.filter((tag) => /^<(?:input|textarea|select)\b/i.test(tag));
    if (fields.length < 3) continue;
    if (tags.some((tag) => /^<(?:slot|\w+-)|\scontenteditable|\.innerHTML=/i.test(tag))) continue;
    if (tags.some((tag) => /\s@(?:input|change)=/.test(tag) && !fields.includes(tag))) continue;
    const valueAt = (i: string) => bare(templateSpans[+i].expression);
    const between = [...text.replace(aTag, "").matchAll(/\0(\d+)\0/g)].map(([, i]) => valueAt(i).getText());
    if (between.some((value) => /<(?:input|textarea|select|slot|\w+-)|contenteditable|innerHTML|\w\((?<!\.(?:map|filter)\()/i.test(value))) continue;

    const writes = fields.map((tag) => {
      const events = [...tag.matchAll(/\s@(input|change)=["']?\0(\d+)\0/g)];
      const write = events.length === 1 ? fieldWrite(valueAt(events[0][2])) : undefined;
      const type = /\stype=["']?([\w-]+|\0)/.exec(tag)?.[1] ?? "";
      const name = /\sname=["']?([^\s"'>]+)/.exec(tag)?.[1];
      const isBox = type === "checkbox";
      // Radios share a key, a file is not its text, and a list with `multiple` has several values.
      if (!write || /^(?:radio|file|\0)$/.test(type) || /\smultiple\b/.test(tag)) return;
      // For text, "change" comes only at the end.
      if (events[0][1] === "change" && !isBox && !/^<select/i.test(tag)) return;
      if ((write.reads === "checked") !== isBox || (name && name !== write.key)) return;
      return { ...write, isBox };
    });
    const store = writes[0]?.store;
    if (!store || writes.some((write) => write?.store !== store)) continue;
    if (new Set(writes.map((write) => write?.key)).size < writes.length) continue;
    return { store, hasCheckbox: writes.some((write) => write?.isBox) };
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

/** Methods of every element whose names also fit a method for a list. */
const ELEMENT_METHODS = new Set(["after", "animate", "append", "before", "closest", "matches", "prepend", "remove", "toggleAttribute"]);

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
      severity: "warning",
      rule: "key-inside-markup",
      message: "key=${...} only works on the first element of a template. Here it is a plain attribute, so typed text can end up in another item.",
      suggestion: "Give the element its own template: <main>${html`<todo-edit key=${todo.id} .todo=${todo}></todo-edit>`}</main>.",
    });
  }

  const views = viewsByText(snippet);
  if (views) {
    findings.push({
      severity: "info",
      rule: "view-by-text",
      message: `${views.of} is compared with one text after another, each for its own template. One object is shorter.`,
      suggestion: `const views = { ${JSON.stringify(views.text)}: () => html\`...\`, ... }; then (views[${views.of}] ?? other)(), where other is the view for the rest. In TypeScript, views is a Record<string, () => unknown>.`,
    });
  }

  const fields = fieldsWithOwnHandler(snippet);
  if (fields) {
    const { store, hasCheckbox } = fields;
    const value = hasCheckbox ? 'e.target.type === "checkbox" ? e.target.checked : e.target.value' : "e.target.value";
    findings.push({
      severity: "info",
      rule: "handler-for-each-field",
      message: `Each field has its own handler that writes to ${store}. One around them is enough.`,
      suggestion: `Give each field its key as a name, name="email", and replace their handlers by one on the element around them: @input=\${e => ${store}[e.target.name] = ${value}}. In TypeScript: (${store} as any)[e.target.name].`,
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
      message: `${place} is the same object as one in ${from}. After loading, sync or undo they are two, or one keeps an old value.`,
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
