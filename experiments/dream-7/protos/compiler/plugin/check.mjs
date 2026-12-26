// What a run would only show later, or never, as an error with file and line. A wrong alarm is worse than none: when a check can be
// wrong for code that works, it says nothing.
import { ts, partsOf, readTemplate } from "./templates.mjs";
import { clockIn, drawings, holeOf, reach, tools } from "./state.mjs";
const K = ts.SyntaxKind, F = ts.TypeFlags;
const bareOf = (n) => { while (ts.isParenthesizedExpression(n) || ts.isNonNullExpression(n) || ts.isAsExpression(n)) n = n.expression; return n; };
const kebab = (s) => s.replace(/[A-Z]/g, "-$&").toLowerCase();
const far = (a, b) => { // letters to change to get from a to b
  const row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) for (let j = 1, diag = row[0]++, up; j <= b.length; j++, diag = up) (up = row[j]), (row[j] = Math.min(up + 1, row[j - 1] + 1, diag + (a[i - 1] !== b[j - 1])));
  return row[b.length];
};
const VOID = /^(area|base|br|col|embed|hr|img|input|link|meta|source|track|wbr)$/;
const near = (name, all) => { let best, d = Math.max(2, name.length / 3) + 0.1; for (const x of all) { const n = x.toLowerCase() === name.toLowerCase() ? 0 : far(name.toLowerCase(), x.toLowerCase()); if (n < d) (d = n), (best = x); } return best ? ` Did you mean ${best}?` : ""; };
const ATTRS = new Set("abbr accept accept-charset accesskey action align allow allowfullscreen alt async autocapitalize autocomplete autocorrect autofocus autoplay capture charset checked cite class color cols colspan command commandfor content contenteditable controls controlslist coords crossorigin data datetime decoding default defer dir dirname disabled disablepictureinpicture disableremoteplayback download draggable enctype enterkeyhint exportparts fetchpriority for form formaction formenctype formmethod formnovalidate formtarget headers height hidden high href hreflang http-equiv id imagesizes imagesrcset inert inputmode integrity is ismap itemid itemprop itemref itemscope itemtype kind label lang list loading loop low max maxlength media method min minlength multiple muted name nomodule nonce novalidate open optimum part pattern ping placeholder playsinline popover popovertarget popovertargetaction poster preload readonly referrerpolicy rel required reversed role rows rowspan sandbox scope selected shape size sizes slot span spellcheck src srcdoc srclang srcset start step style summary tabindex target title translate type usemap value virtualkeyboardpolicy width wrap writingsuggestions border cellpadding cellspacing bgcolor valign frameborder scrolling marginheight marginwidth key xmlns".split(" "));

export function check(app, all, { origin, where }) {
  const { checker } = app, t = tools(app), found = [], said = new Set();
  const say = (node, rule, text, at) => {
    const place = at != null ? spot(node, at) : where(node), id = place.file + place.line + rule;
    if (!said.has(id)) said.add(id), found.push({ rule, text, at: place });
  };
  /** Line and column of a character of a template. */
  const spot = (tagged, at) => {
    const sf = tagged.getSourceFile(), { strings } = partsOf(tagged);
    let i = 0, rest = at;
    for (; i < strings.length; i++) { const size = strings[i].text.length; if (rest <= size) break; rest -= size + `jHOLE${i}_`.length; }
    const node = strings[Math.min(i, strings.length - 1)], pos = node.getStart(sf) + 1 + rest, { line, character } = sf.getLineAndCharacterOfPosition(pos);
    return { file: sf.fileName, line: line + 1, column: character + 1 };
  };
  const lib = (name) => { const s = checker.resolveName(name, undefined, ts.SymbolFlags.Interface, false); return s && checker.getDeclaredTypeOfSymbol(s); };
  const keys = (name) => new Set(lib(name)?.getProperties().map((p) => p.name) ?? []);
  const html = lib("HTMLElementTagNameMap"), svg = keys("SVGElementTagNameMap"), math = keys("MathMLElementTagNameMap"), tags = keys("HTMLElementTagNameMap"), old = keys("HTMLElementDeprecatedTagNameMap");
  const events = new Set([...keys("HTMLElementEventMap"), ...keys("HTMLMediaElementEventMap"), ...keys("WindowEventMap"), ...keys("SVGElementEventMap"), "focusin", "focusout", "DOMContentLoaded", "command"]);
  const element = lib("HTMLElement");
  const typeOf = (n) => checker.getTypeAtLocation(n), parts = (type) => (type.isUnion() ? type.types : [type]);
  const loose = (type) => !!(type.flags & (F.Any | F.Unknown | F.TypeParameter));
  const callable = (type) => type.getCallSignatures().length > 0;
  const isResult = (type) => !!(type.flags & F.Object) && !!type.getProperty("strings") && !!type.getProperty("values");
  const isNode = (type) => !!type.getProperty?.("nodeType");
  const isList = (type) => checker.isArrayType(type) || checker.isTupleType(type);
  const empty = (type) => !!(type.flags & (F.Null | F.Undefined | F.Void | F.BooleanLike | F.Never));
  const simple = (type) => !!(type.flags & (F.StringLike | F.NumberLike | F.BigIntLike)) || empty(type) || !!(type.flags & F.Intersection && type.types.some(simple));

  // Components of the app
  const components = new Map(), classes = [], sent = new Set();
  let foreign = false; // foreign: a package that may define tags of its own
  for (const { sf } of all) {
    const visit = (n) => {
      if (ts.isImportDeclaration(n) && !/^(\.|jods(\/|$))/.test(n.moduleSpecifier.text) && !n.importClause?.isTypeOnly) foreign = true;
      if (ts.isClassLike(n) && t.isJodsClass(n)) classes.push(n);
      if (ts.isNewExpression(n) && /Event$/.test(n.expression.getText())) { const a = n.arguments?.[0]; if (a && ts.isStringLiteralLike(a)) sent.add(a.text); else sent.add("*"); }
      if (ts.isCallExpression(n)) {
        const f = n.expression, args = n.arguments, name = ts.isPropertyAccessExpression(f) ? f.name.text : f.getText();
        const [tag, c] = name !== "define" ? [] : (args.length > 1 ? [args[0], args[1]] : [args[0], ts.isPropertyAccessExpression(f) && f.expression]);
        if (tag && c && ts.isStringLiteralLike(tag)) {
          const s = t.symbolOf(ts.isPropertyAccessExpression(c) ? c.name : c), d = c.kind === K.ThisKeyword ? undefined : s?.declarations?.find(ts.isClassLike);
          let k = d; if (c.kind === K.ThisKeyword) for (k = n; k && !ts.isClassLike(k); ) k = k.parent;
          components.set(tag.text, k ?? null);
        } else if (name === "define" && tag && c) foreign = true;
      }
      ts.forEachChild(n, visit);
    };
    visit(sf);
  }
  const defined = new Set(components.values());
  const propsOf = (c) => {
    const props = new Map();
    for (let k = c, i = 0; k && i < 9; i++) {
      const p = k.members.find((m) => ts.isPropertyDeclaration(m) && m.name.getText() === "props" && m.modifiers?.some((x) => x.kind === K.StaticKeyword));
      if (p) for (const s of typeOf(p).getProperties()) if (!props.has(s.name)) props.set(s.name, checker.getTypeOfSymbolAtLocation(s, p));
      const base = k.heritageClauses?.[0]?.types[0]?.expression;
      k = base && t.symbolOf(base)?.declarations?.find(ts.isClassLike);
    }
    return props;
  };

  // Classes
  for (const c of classes) {
    const name = c.name?.text ?? "A component";
    if (!defined.has(c) && !c.modifiers?.some((m) => m.kind === K.AbstractKeyword) && !classes.some((o) => o !== c && o.heritageClauses?.some((h) => h.getText().includes(name)))) say(c.name ?? c, "missing-define", `${name} is never defined as a tag, so the page never shows it. Add ${name}.define("${kebab(name).replace(/^-/, "")}");`);
    for (const m of c.members) {
      const key = m.name?.getText();
      if (!key || m.modifiers?.some((x) => x.kind === K.StaticKeyword) || ts.isConstructorDeclaration(m)) continue;
      const own = element?.getProperty(key);
      if (own && !/^(connectedCallback|disconnectedCallback|toString)$/.test(key)) say(m.name, "element-name", `${key} is already part of every HTML element, and the browser or jods uses it. Call it ${key}${ts.isMethodDeclaration(m) ? "Item()" : "Value"} or something else.`);
      if (key === "render" && m.body) {
        const type = checker.getReturnTypeOfSignature(checker.getSignatureFromDeclaration(m));
        for (const p of parts(type)) if (isList(p) && parts(checker.getTypeArguments(p)[0] ?? p).some(isResult)) {
          let at = m.name; const look = (n) => { if (ts.isFunctionLike(n)) return; if (ts.isReturnStatement(n) && n.expression && parts(typeOf(n.expression)).some(isList)) at = n; ts.forEachChild(n, look); }; ts.forEachChild(m.body, look);
          say(at, "bare-list", "render() returns a list, which shows as [object Object]. Write: return html`${list}`;");
        }
        for (const p of parts(type)) if (p.flags & F.StringLike) say(m.name, "string-from-render", "render() returns a text, which is not shown. Return html`...`.");
      }
    }
  }

  // Templates
  for (const { sf, found: templates } of all) for (const tagged of templates) {
    const { strings, values } = partsOf(tagged);
    let tpl;
    try { tpl = readTemplate(strings.map((s) => s.text), { whitespace: "keep" }); } catch (e) { say(tagged, "template", e.message); continue; }
    const forms = [];
    for (const tag of tpl.tags) {
      if (tag.name === "/form") forms.pop();
      if (tag.close) continue;
      if (tag.name === "form") forms.push(tag);
      const isOwn = tag.name.includes("-"), c = components.get(tag.name), known = tags.has(tag.name) || svg.has(tag.name) || math.has(tag.name) || old.has(tag.name);
      if (isOwn && !components.has(tag.name)) { if (!foreign) say(tagged, "unknown-tag", `No component has the tag <${tag.name}>, or its file is not imported.${near(tag.name, components.keys())}`, tag.at); continue; }
      if (!isOwn && !known && ![...svg].some((s) => s.toLowerCase() === tag.name)) { say(tagged, "unknown-tag", `HTML has no <${tag.name}>.${near(tag.name, tags)}`, tag.at); continue; }
      if (!tag.svg && !svg.has(tag.name) && !VOID.test(tag.name) && tag.self) say(tagged, "self-closing", `HTML has no <${tag.name} />: the browser puts everything behind it into it. Write <${tag.name}></${tag.name}>`, tag.at);
      const props = c ? propsOf(c) : new Map(), self = c ? typeOf(c) : html?.getProperty(tag.name) && checker.getTypeOfSymbol(html.getProperty(tag.name));
      const has = (name) => tag.attrs.find((a) => a.name.toLowerCase() === name);
      for (const a of tag.attrs) {
        const value = a.ids && values[a.ids[0]], type = value && typeOf(value), kinds = type && parts(type), kind = a.static ? "attribute" : a.kind;
        const show = value && value.getText().length < 40 ? value.getText() : "...";
        if (kind === "attribute") {
          const name = a.name.toLowerCase(), ev = /^on([a-z]+)$/i.exec(a.name)?.[1].toLowerCase();
          if (a.static && /^[.?@]/.test(a.name)) { say(tagged, "no-value", `${a.name} needs a value: ${a.name}=\${...}`, a.at); continue; }
          if (ev && !a.static) { say(tagged, "on-attribute", `${a.name}=\${...} writes the code of the function into the page and never runs it. Write @${ev}=\${${show}}`, a.at); continue; }
          const own = [...props].find(([k]) => kebab(k) === name || k.toLowerCase() === name);
          if (kinds?.some((p) => !loose(p) && !simple(p) && p.flags & F.Object)) { say(tagged, "object-in-attribute", `An attribute is a text, so this ${callable(type) ? "function" : "object"} becomes ${callable(type) ? "its code" : "[object Object]"}. ${name === "style" ? "Write style=${`width: ${n}px`}" : `Write .${own?.[0] ?? a.name}=\${${show}}`}`, a.at); continue; }
          if (c && own && !simple(own[1])) { say(tagged, "object-in-attribute", `The prop ${own[0]} is no text, so an attribute cannot set it. Write .${own[0]}=\${...}`, a.at); continue; }
          if (ATTRS.has(name) || /^(data|aria|xml|xlink)[-:]/.test(name) || tag.svg || svg.has(tag.name) || own || name.startsWith("on") || name === "/") continue;
          if (name === "classname" || name === "htmlfor") { say(tagged, "unknown-attribute", `HTML calls it ${name === "classname" ? "class" : "for"}, not ${a.name}`, a.at); continue; }
          if (c || (!isOwn && !name.includes("-"))) say(tagged, "unknown-attribute", `<${tag.name}> has no ${c ? "prop" : "attribute"} ${a.name}.${near(name, c ? [...props.keys()].map(kebab) : ATTRS)}`, a.at);
        } else if (kind === "property") {
          const p = props.get(a.name), s = self?.getProperty(a.name), want = p ?? (s && checker.getTypeOfSymbol(s));
          if (self && !want && !loose(self)) { say(tagged, "unknown-prop", `<${tag.name}> has no property ${a.name}.${near(a.name, [...props.keys(), ...(c ? [] : self.getProperties().map((p) => p.name))])}`, a.at); continue; }
          if (want && type && !loose(type) && !loose(want) && checker.isTypeAssignableTo && !/^(value|textContent|innerHTML|innerText|max|min)$/.test(a.name) && !checker.isTypeAssignableTo(type, want) && !(checker.isTypeAssignableTo(checker.getNonNullableType(type), want))) say(tagged, "wrong-type", `${a.name} of <${tag.name}> is ${checker.typeToString(want)}, not ${checker.typeToString(type)}`, a.at);
          if (type && callable(type) && want && !callable(checker.getNonNullableType(want)) && !loose(want)) say(tagged, "not-called", `This is a function, not its result. Write \${${show}()}`, a.at);
        } else if (kind === "event") {
          const name = a.name;
          if (!events.has(name) && !sent.has(name) && !sent.has("*") && !(isOwn && !near(name, events))) say(tagged, "unknown-event", `No element sends the event "${name}".${near(/^on/i.test(name) ? name.slice(2) : name, events)}`, a.at);
          if (kinds && !kinds.some((p) => loose(p) || callable(p) || p.getProperty?.("handleEvent"))) say(tagged, "called-at-once", `This runs while the page is drawn, not on ${name}. Write @${name}=\${() => ${show}}`, a.at);
          const m = value && bareOf(value), d = m && ts.isPropertyAccessExpression(m) && checker.getSymbolAtLocation(m.name)?.valueDeclaration;
          if (d && ts.isMethodDeclaration(d) && t.isJodsClass(d.parent) && usesThis(d.body)) say(tagged, "lost-this", `Inside of ${m.name.text}(), "this" is then the <${tag.name}>, not the component. Write @${name}=\${() => ${m.getText()}()}`, a.at);
        } else if (kind === "key") continue;
        if (kind === "boolean" && !ATTRS.has(a.name.toLowerCase()) && !c && !isOwn && !tag.svg) say(tagged, "unknown-attribute", `<${tag.name}> has no attribute ${a.name}.${near(a.name, ATTRS)}`, a.at);
        if (kind === "boolean" && type && kinds.some(callable)) say(tagged, "not-called", `This is a function, not its result, so it is always on. Write \${${show}()}`, a.at);
      }
      // A field that shows something of the app has to give back what someone types
      const shown = tag.attrs.find((a) => a.kind === "property" && /^(value|checked)$/.test(a.name)), kindOf = has("type")?.value ?? "text", box = /^(checkbox|radio)$/.test(kindOf);
      if (shown && /^(input|textarea|select)$/.test(tag.name) && !has("readonly") && !has("disabled") && !/^(hidden|button|submit|reset|image|file)$/.test(kindOf) && (shown.name === "checked") === box) {
        const on = tag.attrs.filter((a) => a.kind === "event").map((a) => a.name), typed = !box && tag.name !== "select" && !/^(range|color|date|time|month|week|datetime-local)$/.test(kindOf);
        if (typed ? !on.some((e) => /^(input|beforeinput|keydown|keyup)$/.test(e)) : !on.some((e) => /^(input|change|click)$/.test(e)))
          say(tagged, "typed-text-lost", typed ? `What someone types here is stored nowhere until ${on.includes("change") || on.includes("blur") ? "the field is left" : "never"}, and the next drawing puts the old text back. Add @input=\${(e) => (state.text = e.target.value)}` : `What someone chooses here is not stored. Add @change=\${...}`, shown.at);
      }
      if (tag.name === "button" && !has("type") && forms.at(-1)?.attrs.some((a) => a.kind === "event" && a.name === "submit") && has("click")?.kind === "event") say(tagged, "button-sends-form", `This button also sends the form around it. Add type="button"`, tag.at);
    }
    // Values in the content
    tpl.holes.forEach((h, i) => {
      const v = bareOf(values[i]), type = typeOf(v);
      if (h.kind === "raw") return say(values[i], "not-shown", `A value cannot stand inside of <${h.tag}>, so it is not shown.${h.tag === "textarea" ? " Write <textarea .value=${...}>" : ""}`);
      if (!/event|key/.test(h.kind)) uncalled(v);
      if (h.kind !== "content") return;
      for (const p of parts(type)) {
        if (loose(p) || simple(p) || isResult(p) || isNode(p) || isList(p) || p.flags & (F.NonPrimitive | F.Conditional | F.IndexedAccess)) continue;
        if (callable(p)) { say(values[i], "not-called", `This is a function, not its result. Write \${${values[i].getText().slice(0, 40)}()}`); break; }
        if (p.flags & F.Object && !p.getProperty("toLocaleDateString") && !/^(Promise)$/.test(p.symbol?.name ?? "")) { say(values[i], "object-shown", `This shows [object Object]: it is ${checker.typeToString(p).slice(0, 80)}. Show one of its values.`); break; }
        if (p.symbol?.name === "Promise") { say(values[i], "object-shown", "This shows [object Promise]. Await it, put the result into a store, and show that."); break; }
      }
      rows(v);
    });
  }
  function usesThis(n) { let yes = false; const look = (x) => { if (x.kind === K.ThisKeyword) yes = true; if (!ts.isFunctionLike(x) || ts.isArrowFunction(x)) ts.forEachChild(x, look); }; if (n) look(n); return yes; }
  /** `!total`, `total && ...` and `total ? ...` where total is a function: always the same. */
  function uncalled(n) {
    n = bareOf(n);
    const test = (x) => { x = bareOf(x); const type = typeOf(x); if (!loose(type) && callable(type) && !parts(type).some(empty)) say(x, "not-called", `This is a function, not its result, so it is always true. Write ${x.getText()}()`); };
    if (ts.isPrefixUnaryExpression(n) && n.operator === K.ExclamationToken) { test(n.operand); uncalled(n.operand); }
    else if (ts.isConditionalExpression(n)) { test(n.condition); [n.condition, n.whenTrue, n.whenFalse].forEach(uncalled); }
    else if (ts.isBinaryExpression(n) && /^(&&|\|\|)$/.test(n.operatorToken.getText())) { test(n.left); uncalled(n.left); if (!callable(typeOf(n.right))) uncalled(n.right); }
  }
  /** list.map(...) that makes rows with something to lose, without a key. */
  function rows(n) {
    n = bareOf(n);
    if (ts.isConditionalExpression(n)) return rows(n.whenTrue), rows(n.whenFalse);
    if (ts.isBinaryExpression(n)) return rows(n.right);
    if (!ts.isCallExpression(n) || !ts.isPropertyAccessExpression(n.expression) || n.expression.name.text !== "map" || !n.arguments[0]) return;
    const fnOf = (x) => { x = bareOf(x); if (ts.isFunctionLike(x)) return x; const s = ts.isIdentifier(x) ? t.symbolOf(x) : ts.isPropertyAccessExpression(x) ? t.symbolOf(x.name) : undefined, d = s?.declarations?.find((d) => t.inApp.has(d.getSourceFile())); return d && (ts.isFunctionLike(d) ? d : ts.isVariableDeclaration(d) && d.initializer && ts.isFunctionLike(bareOf(d.initializer)) ? bareOf(d.initializer) : undefined); };
    const made = (x, depth = 0) => { x = x && bareOf(x); if (!x || depth > 4) return [];
      if (ts.isTaggedTemplateExpression(x)) return [x];
      if (ts.isConditionalExpression(x)) return [...made(x.whenTrue, depth), ...made(x.whenFalse, depth)];
      if (ts.isCallExpression(x)) return results(fnOf(x.expression), depth + 1);
      return []; };
    const results = (f, depth = 0) => { if (!f?.body) return []; if (!ts.isBlock(f.body)) return made(f.body, depth); const out = []; const look = (x) => { if (ts.isFunctionLike(x)) return; if (ts.isReturnStatement(x)) out.push(...made(x.expression, depth)); ts.forEachChild(x, look); }; ts.forEachChild(f.body, look); return out; };
    const item = checker.getIndexTypeOfType(checker.getNonNullableType(typeOf(n.expression.expression)), ts.IndexKind.Number);
    if (item && !loose(item) && parts(item).every(simple)) return; // names of a fixed list have no id, and mostly do not move
    const f = fnOf(n.arguments[0]), index = f?.parameters[1]?.name.getText();
    for (const tagged of results(f)) {
      const { strings, values } = partsOf(tagged); let tpl; try { tpl = readTemplate(strings.map((s) => s.text)); } catch { continue; }
      const holds = tpl.tags.find((x) => !x.close && (x.name.includes("-") || /^(input|textarea|select|details|dialog|video|audio|iframe|button)$/.test(x.name)));
      if (tpl.key < 0 && holds) say(tagged, "missing-key", `A row with <${holds.name}> needs a key on its first element, or what is typed, the focus and its state stay behind when rows move: key=\${item.id}`);
      else if (tpl.key >= 0 && index && bareOf(values[tpl.key]).getText() === index) say(values[tpl.key], "index-as-key", "The place in the list is no key: it changes when rows move. Use an id of the item");
    }
  }

  // Values that a drawing reads, but that never make it draw again
  const isStore = (n) => { n = bareOf(n); while (ts.isPropertyAccessExpression(n) || ts.isElementAccessExpression(n)) n = bareOf(n.expression); const d = ts.isIdentifier(n) && t.symbolOf(n)?.valueDeclaration; return !!d && ts.isVariableDeclaration(d) && !!d.initializer && ts.isCallExpression(bareOf(d.initializer)) && origin(checker, bareOf(d.initializer).expression) === "jods:store" && n.text; };
  const readsStore = (n) => { let name; const look = (x) => { if (ts.isFunctionLike(x)) return; if (ts.isPropertyAccessExpression(x) && isStore(x)) name ??= x.getText(); if (ts.isCallExpression(x) && callsComputed(x)) name ??= x.getText(); ts.forEachChild(x, look); }; look(n); return name; };
  const callsComputed = (x) => { const d = ts.isIdentifier(x.expression) && t.symbolOf(x.expression)?.valueDeclaration; return !!d && ts.isVariableDeclaration(d) && !!d.initializer && ts.isCallExpression(bareOf(d.initializer)) && origin(checker, bareOf(d.initializer).expression) === "jods:computed"; };
  const flat = (type) => !loose(type) && parts(type).every(simple);
  const written = new Map(); // `let` of a module and fields of a component that are written somewhere
  const plains = new Map(); // const page = { text: "" }: which of its values change
  const plainAt = (x) => { const d = ts.isIdentifier(bareOf(x.expression)) && t.symbolOf(bareOf(x.expression))?.valueDeclaration; return d && ts.isVariableDeclaration(d) && atModule(d) && d.initializer && ts.isObjectLiteralExpression(bareOf(d.initializer)) && t.inApp.has(d.getSourceFile()) ? d : undefined; };
  /** Does the function around this change nothing else? If it also writes a store, the page draws anyway. */
  const alone = (n) => {
    let f = n.parent; while (f && !ts.isFunctionLike(f)) f = f.parent;
    if (!f?.body) return false;
    let only = true; const seen = new Set(), look = (x) => {
      const c = quietly(() => t.changeOf(x)); if (c?.object && isStore(c.object)) only = false;
      if (ts.isCallExpression(x)) { let d = t.symbolOf(ts.isPropertyAccessExpression(x.expression) ? x.expression.name : x.expression)?.valueDeclaration; if (d && ts.isVariableDeclaration(d)) d = d.initializer && bareOf(d.initializer); if (d?.body && t.inApp.has(d.getSourceFile()) && !seen.has(d)) seen.add(d), look(d.body); }
      ts.forEachChild(x, look); };
    look(f.body); return only;
  };
  let updates = false;
  const drawn = (n) => { for (n = n.parent; n; n = n.parent) if (ts.isMethodDeclaration(n)) return n.name.getText() === "render"; }; // a field that render() itself fills
  for (const { sf } of all) {
    const visit = (n) => {
      if (ts.isPropertyAccessExpression(n) && n.name.text === "update" && ts.isCallExpression(n.parent)) updates = true;
      const target = ts.isBinaryExpression(n) && n.operatorToken.kind >= K.FirstAssignment && n.operatorToken.kind <= K.LastAssignment ? bareOf(n.left) : (ts.isPrefixUnaryExpression(n) || ts.isPostfixUnaryExpression(n)) && n.operator !== K.ExclamationToken && n.operator !== K.MinusToken && n.operator !== K.PlusToken ? bareOf(n.operand) : undefined;
      if (target && ts.isIdentifier(target)) written.set(t.symbolOf(target)?.valueDeclaration, n);
      if (target && ts.isPropertyAccessExpression(target) && target.expression.kind === K.ThisKeyword) written.set(checker.getSymbolAtLocation(target.name)?.valueDeclaration, n);
      if (target && ts.isPropertyAccessExpression(target)) { const d = plainAt(target); if (d && !(alone(n) === false)) written.set(d, n), (plains.get(d) ?? plains.set(d, new Map()).get(d)).set(target.name.text, n); }
      if (ts.isCallExpression(n)) calls(n);
      const c = quietly(() => t.changeOf(n));
      if (c?.object) behind(c);
      ts.forEachChild(n, visit);
    };
    visit(sf);
  }
  reach(app, t, drawings(app, all, origin), (n) => {
    if (ts.isIdentifier(n) && !(ts.isPropertyAccessExpression(n.parent) && n.parent.name === n) && !(ts.isPropertyAssignment(n.parent) && n.parent.name === n)) {
      const d = t.symbolOf(n)?.valueDeclaration;
      if (d && t.inApp.has(d.getSourceFile()) && (ts.isVariableDeclaration(d) || ts.isBindingElement(d)) && atModule(d) && flat(typeOf(n))) {
        let v = d; while (v && !ts.isVariableDeclaration(v)) v = v.parent;
        const from = v.initializer && (ts.isBindingElement(d) ? isStore(v.initializer) : readsStore(v.initializer));
        if (from) say(n, "read-once", `"${n.text}" was read once, when the page started, so this never changes. Read ${ts.isBindingElement(d) ? `${from}.${(d.propertyName ?? d.name).getText()}` : from} here.`);
        else if (!updates && written.has(d)) say(n, "not-in-store", `"${n.text}" changes in line ${where(written.get(d)).line}, but it is not in a store, so the page does not follow. Put it into a store().`);
      }
    }
    if (ts.isPropertyAccessExpression(n) && n.expression.kind === K.ThisKeyword) {
      const d = checker.getSymbolAtLocation(n.name)?.valueDeclaration;
      if (d && ts.isPropertyDeclaration(d) && d.initializer && t.inApp.has(d.getSourceFile())) {
        const from = flat(typeOf(n)) && readsStore(d.initializer);
        if (from) say(n, "read-once", `"this.${n.name.text}" was read once, when the element was made, so this never changes. Read ${from} here.`);
        else if (!updates && written.has(d) && !drawn(written.get(d)) && !propsOf(d.parent).has(n.name.text)) say(n, "not-in-store", `"this.${n.name.text}" changes in line ${where(written.get(d)).line}, but it is not in a store, so the page does not follow. Write: state = store({ ${n.name.text}: ... })`);
      }
    }
    if (ts.isPropertyAccessExpression(n) && !updates) {
      const w = plains.get(plainAt(n))?.get(n.name.text);
      if (w) say(n, "not-in-store", `"${n.getText()}" changes in line ${where(w).line}, but ${n.expression.getText()} is no store, so the page does not follow. Write: const ${n.expression.getText()} = store({ ... })`);
    }
    const clock = clockIn(n);
    if (clock && !/crypto/.test(clock)) say(n, "clock-in-drawing", `${clock} gives another value each time, and nothing draws again when it does. Put it into a store and change it in a setInterval().`);
    const c = t.changeOf(n);
    if (c) say(n, "write-while-drawing", "This changes a store while the page is drawn. Move it into a handler, or into a computed value.");
  });
  function atModule(d) { while (d && !ts.isVariableStatement(d)) d = d.parent; return !!d && ts.isSourceFile(d.parent); }

  function quietly(fn) { try { return fn(); } catch { /* the compiler is not sure here, and keeps the Proxy */ } }
  /** const row = {...}; list.push(row); row.name = "x": the store does not see the last one. */
  function behind({ node, object }) {
    let id = bareOf(object); while (ts.isPropertyAccessExpression(id) || ts.isElementAccessExpression(id)) id = bareOf(id.expression);
    const d = ts.isIdentifier(id) && t.symbolOf(id)?.valueDeclaration, made = d && ts.isVariableDeclaration(d) && d.initializer && bareOf(d.initializer);
    if (!made || !(ts.isObjectLiteralExpression(made) || ts.isArrayLiteralExpression(made)) || atModule(d)) return;
    let block = d; while (block && !ts.isBlock(block) && !ts.isSourceFile(block)) block = block.parent;
    let into; const look = (x) => {
      if (ts.isIdentifier(x) && x.text === id.text && x.pos < node.pos && t.symbolOf(x)?.valueDeclaration === d) {
        const p = x.parent, target = ts.isCallExpression(p) && p.arguments.includes(x) && ts.isPropertyAccessExpression(p.expression) && /^(push|unshift|splice)$/.test(p.expression.name.text) ? p.expression.expression : ts.isBinaryExpression(p) && p.right === x && p.operatorToken.kind === K.EqualsToken ? bareOf(p.left) : undefined;
        if (target && isStore(target)) into ??= target.getText();
      } ts.forEachChild(x, look); };
    look(block);
    if (into) say(node, "changed-behind", `"${id.text}" is already in ${into}, and the store does not see a change through this name. Change it before, or read it from ${into} again.`);
  }
  // Calls whose order or arguments matter
  function calls(n) {
    const what = origin(checker, n.expression);
    if (what === "jods/batch:beginBatch") {
      let f = n.parent; while (f && !ts.isFunctionLike(f) && !ts.isSourceFile(f)) f = f.parent;
      if (!/\bcommitBatch\s*\(/.test(f.getText())) say(n, "open-batch", "This batch stays open after the handler, and nobody sees a change until it ends: no other tab, no undo, no save. Write batch(store, () => { ... }).");
    }
    if (what === "jods/history:history" && n.arguments[0]) {
      const s = t.symbolOf(bareOf(n.arguments[0]));
      for (const st of n.getSourceFile().statements) { const look = (x) => { if (ts.isCallExpression(x) && x.pos > n.pos && /^jods\/persist.*:persist$/.test(origin(checker, x.expression) || "") && x.arguments[0] && t.symbolOf(bareOf(x.arguments[0])) === s) say(n, "history-before-persist", "history() starts before persist() has loaded, so the first undo empties the page. Call persist() first."); ts.forEachChild(x, look); }; look(st); }
    }
    if (/^jods\/persist.*:persist$/.test(what || "")) for (const o of n.arguments) if (ts.isObjectLiteralExpression(o)) for (const p of o.properties) if (/^(include|exclude)$/.test(p.name?.getText()) && p.initializer && ts.isArrayLiteralExpression(p.initializer)) for (const e of p.initializer.elements) {
      const names = typeOf(n.arguments[0]).getProperties().map((x) => x.name);
      if (ts.isStringLiteral(e) && !names.includes(e.text)) say(e, "unknown-key", `The store has no "${e.text}".${near(e.text, names)}`);
    }
  }
  return found.sort((a, b) => (a.at.file + a.at.file < b.at.file ? -1 : a.at.line - b.at.line));
}
