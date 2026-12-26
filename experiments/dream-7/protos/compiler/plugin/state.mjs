// Stores without proxies: each place in the app that changes an object says so. compileState() writes that into the source, or throws
// Unsure with the place it could not follow. Then the whole app keeps the Proxy: half of each would only be more code.
import { ts, Unsure, isPure, partsOf } from "./templates.mjs";
const K = ts.SyntaxKind, F = ts.TypeFlags;
const ALLOWED = new Set(["jods:store", "jods:computed", "jods/element:JodsElement", "jods/element:define", "jods/html:html", "jods/html:render", "jods/batch:batch", "jods/history:history", "jods/persist/local:persist"]);
const MUTATORS = new Set(["push", "pop", "shift", "unshift", "splice", "sort", "reverse", "fill", "copyWithin"]);
const FRESH = new Set(["map", "filter", "slice", "concat", "flat", "flatMap", "toSorted", "toReversed", "toSpliced", "with", "split", "match", "keys", "values", "entries", "fromEntries", "from", "of", "parse", "structuredClone", "assign", "json"]);
const bareOf = (n) => { while (ts.isParenthesizedExpression(n) || ts.isNonNullExpression(n) || ts.isAsExpression(n) || ts.isSatisfiesExpression?.(n)) n = n.expression; return n; };
const isMember = (n) => ts.isPropertyAccessExpression(n) || ts.isElementAccessExpression(n);
const functionOf = (n) => { for (n = n.parent; n && !ts.isFunctionLike(n) && !ts.isSourceFile(n); ) n = n.parent; return n; };
const isAssign = (n) => ts.isBinaryExpression(n) && n.operatorToken.kind >= K.FirstAssignment && n.operatorToken.kind <= K.LastAssignment;

/** Types only help when they are true: JavaScript has guesses (store({ rows: [] }) is never[]), and a file with a type error can be anything. */
export const typesLie = (app) => (app.lie ??= app.files.some((f) => /\.[cm]?jsx?$/.test(f.fileName) || [...app.program.getSyntacticDiagnostics(f), ...app.program.getSemanticDiagnostics(f)].some((d) => d.category === ts.DiagnosticCategory.Error && !(d.code >= 7000 && d.code < 7100) && !/^(2307|6133|6192|6196)$/.test(d.code))));

export function tools(app) {
  const { program, checker, files } = app;
  const inApp = new Set(files), isLib = (d) => program.isSourceFileDefaultLibrary(d.getSourceFile());
  const symbolOf = (id) => {
    let s = checker.getSymbolAtLocation(id);
    if (s && s.flags & ts.SymbolFlags.Alias) s = checker.getAliasedSymbol(s);
    return s;
  };
  /** Could an object of this type be in a store? Only lists and plain objects can. */
  const canBeState = (type, depth = 0) => {
    if (type.flags & (F.Any | F.Unknown | F.TypeParameter | F.NonPrimitive | F.IndexedAccess | F.Conditional)) return true;
    if (type.isUnionOrIntersection()) return type.types.some((t) => canBeState(t, depth + 1));
    if (!(type.flags & F.Object)) return false;
    if (checker.isArrayType(type) || checker.isTupleType(type)) return true;
    const s = type.symbol ?? type.aliasSymbol;
    if (!s) return true;
    // A plain object fits the type of a class with the same fields, so only elements are safe to leave out.
    if (s.flags & ts.SymbolFlags.Class) return !(isElementType(type) || s.declarations.every(isLib));
    if (type.getCallSignatures().length) return false;
    // HTMLElement, Date or Map: there is a value with this name too. RequestInit and the like are plain objects.
    if (s.flags & ts.SymbolFlags.Interface && s.declarations?.every(isLib) && !/^(Array|ReadonlyArray|Object)$/.test(s.name)) return !s.valueDeclaration;
    return true;
  };
  const isElementType = (type, depth = 0) => depth < 9 && (/^(JodsElement|HTMLElement)/.test(type.symbol?.name) || (type.types ?? type.getBaseTypes?.() ?? []).some((x) => isElementType(x, depth + 1)));
  /** A list or object that this function made and nobody else has. */
  const isFresh = (n) => {
    n = bareOf(n);
    if (ts.isObjectLiteralExpression(n) || ts.isArrayLiteralExpression(n) || ts.isNewExpression(n)) return true;
    if (ts.isCallExpression(n)) {
      const f = bareOf(n.expression);
      if (isMember(f) && MUTATORS.has(f.name?.text) && /^(sort|reverse|fill)$/.test(f.name.text)) return isFresh(f.expression);
      return FRESH.has(isMember(f) ? f.name?.text : f.text) && !(f.name?.text === "assign");
    }
    if (!ts.isIdentifier(n)) return false;
    const s = checker.getSymbolAtLocation(n), d = s?.valueDeclaration;
    if (!d || !ts.isVariableDeclaration(d) || !d.initializer || !ts.isIdentifier(d.name) || !isFresh(d.initializer) || functionOf(d) !== functionOf(n) || ts.isSourceFile(functionOf(d) ?? d.getSourceFile())) return false;
    let ok = true;
    const look = (x) => {
      if (ts.isIdentifier(x) && x !== d.name && x.text === n.text && checker.getSymbolAtLocation(x) === s) {
        const p = x.parent;
        const fine = (isMember(p) && p.expression === x) || ts.isReturnStatement(p) || ts.isSpreadElement(p) || (ts.isForOfStatement(p) && p.expression === x) || (ts.isCallExpression(p) && /^(JSON\.stringify|console\.\w+)$/.test(p.expression.getText()));
        if (!fine) ok = false;
      }
      ts.forEachChild(x, look);
    };
    look(functionOf(d));
    return ok;
  };
  /** Does a class extend JodsElement, also as JodsElement<Props> or through another class? */
  const isJodsClass = (c) => {
    const look = (type, depth = 0) => !!type && depth < 9 && (/^JodsElement/.test(type.symbol?.name) || (type.types ?? type.getBaseTypes?.() ?? []).some((x) => look(x, depth + 1)));
    return (c.heritageClauses || []).some((x) => x.types.some((e) => /^JodsElement\b/.test(e.expression.getText()))) || look(checker.getTypeAtLocation(c));
  };
  const NOTHING = F.Never | F.Undefined | F.Null | F.Void | F.StringLike | F.NumberLike | F.BooleanLike | F.BigIntLike | F.ESSymbolLike;
  /** Nobody can write into a value of this type, but here someone does: so the type is wrong. */
  const impossible = (type) => typesLie(app) ? !isElementType(type) : !!(type.flags & NOTHING);
  const isObjectOfState = (n) => {
    n = bareOf(n);
    if (n.kind === K.ThisKeyword && inConstructor(n)) return false; // nobody has it yet
    if (n.kind === K.ThisKeyword || n.kind === K.SuperKeyword) return canBeState(checker.getTypeAtLocation(n)) && !isElementClass(functionOfClass(n));
    const type = checker.getTypeAtLocation(n);
    return (canBeState(type) || impossible(type)) && !isFresh(n);
  };
  const inConstructor = (n) => { for (n = n.parent; n; n = n.parent) { if (ts.isConstructorDeclaration(n)) return true; if (ts.isFunctionLike(n)) return false; } };
  const functionOfClass = (n) => { for (n = n.parent; n; n = n.parent) { if (ts.isClassLike(n)) return n; if (ts.isFunctionDeclaration(n) || ts.isFunctionExpression(n) || ts.isObjectLiteralExpression(n)) return; } };
  const isElementClass = (c) => !!c && isJodsClass(c);
  const isListType = (t) => !!(t.flags & (F.Any | F.Unknown | NOTHING)) || (t.isUnion() ? t.types.some(isListType) : checker.isArrayType(t) || checker.isTupleType(t));
  /** All places in a node that change an object: { node, object, kind }. */
  const changeOf = (n) => {
    if (ts.isIdentifier(n) && n.text === "eval") throw new Unsure("eval()", n);
    // list.push as a value: who calls it later?
    if (ts.isPropertyAccessExpression(n) && MUTATORS.has(n.name.text) && !(ts.isCallExpression(n.parent) && n.parent.expression === n) && !(isAssign(n.parent) && n.parent.left === n) && isListType(checker.getTypeAtLocation(n.expression)) && !(checker.getTypeAtLocation(n.expression).flags & (F.Any | F.Unknown | NOTHING))) throw new Unsure(`${n.name.text} of a list is taken as a value`, n);
    if (ts.isBindingElement(n) && ts.isObjectBindingPattern(n.parent) && MUTATORS.has((n.propertyName ?? n.name).getText()) && isListType(checker.getTypeAtLocation(n.parent))) throw new Unsure("a method of a list is taken as a value", n);
    if (isAssign(n)) {
      const left = bareOf(n.left);
      if (isMember(left)) return isObjectOfState(left.expression) && { node: n, object: left.expression, left, kind: n.operatorToken.kind === K.EqualsToken ? "set" : "other" };
      if (ts.isArrayLiteralExpression(left) || ts.isObjectLiteralExpression(left)) {
        let inside = false;
        const look = (x) => { if (isMember(x) && isObjectOfState(x.expression)) inside = true; ts.forEachChild(x, look); };
        look(left);
        return inside && { node: n, kind: "other" };
      }
      return;
    }
    if ((ts.isPrefixUnaryExpression(n) || ts.isPostfixUnaryExpression(n)) && (n.operator === K.PlusPlusToken || n.operator === K.MinusMinusToken)) {
      const at = bareOf(n.operand);
      return isMember(at) && isObjectOfState(at.expression) && { node: n, object: at.expression, kind: "other" };
    }
    if (ts.isDeleteExpression(n)) {
      const at = bareOf(n.expression);
      return isMember(at) && isObjectOfState(at.expression) && { node: n, object: at.expression, kind: "other" };
    }
    if (ts.isCallExpression(n)) {
      const f = bareOf(n.expression);
      if (!isMember(f)) return;
      const name = ts.isPropertyAccessExpression(f) ? f.name.text : undefined, on = f.expression, text = on.getText();
      if (name === undefined && canBeState(checker.getTypeAtLocation(on)) && !(checker.getTypeAtLocation(f).getCallSignatures()[0]?.declaration?.getSourceFile() && inApp.has(checker.getTypeAtLocation(f).getCallSignatures()[0].declaration.getSourceFile()))) throw new Unsure("a method is called by a computed name", n);
      if (text === "Object" && name === "assign") return n.arguments[0] && isObjectOfState(n.arguments[0]) && { node: n, object: n.arguments[0], kind: "other" };
      if ((text === "Object" && /^(define|setProto)/.test(name)) || (text === "Reflect" && /^(set|define|delete)/.test(name))) throw new Unsure(`${text}.${name}() changes an object`, n);
      if (/\.prototype(\.|$)/.test(text) || (/^(call|apply|bind)$/.test(name) && isMember(bareOf(on)) && MUTATORS.has(bareOf(on).name?.text))) throw new Unsure("a method is borrowed from a prototype", n);
      const type = checker.getTypeAtLocation(on);
      if (MUTATORS.has(name) && (isListType(type) || typesLie(app)) && isObjectOfState(on)) return { node: n, object: on, kind: "other" };
    }
    if ((ts.isForOfStatement(n) || ts.isForInStatement(n)) && isMember(bareOf(n.initializer))) throw new Unsure("a loop writes into an object", n);
  };
  return { inApp, isLib, symbolOf, canBeState, isFresh, isJodsClass, isObjectOfState, changeOf };
}

/** Attribute or property of the hole that `value` fills, such as ".value" or "@click". "" in the content. */
export const holeOf = (tagged, value) => {
  const { strings, values } = partsOf(tagged), before = strings[values.indexOf(value)].text;
  return /([^\s=]+)\s*=\s*["']?$/.exec(before)?.[1] ?? (/<[^>]*$/.test(before) ? /([^\s=]+)\s*=\s*["'][^"']*$/.exec(before)?.[1] ?? "" : "");
};
const isHtml = (n) => ts.isTaggedTemplateExpression(n) && n.tag.getText() === "html";

/** Every function that a drawing or a computed value may run. visit(node) sees each node in them. */
export function reach(app, t, roots, visit) {
  const seen = new Set();
  const go = (n) => {
    if (!n) return;
    if (visit(n) === false) return;
    if (isHtml(n)) {
      const { values } = partsOf(n);
      for (const v of values) {
        const at = holeOf(n, v);
        // Not run while drawing. Is it something that gives the handler? Then that runs.
        if (at[0] === "@" || (at[0] === "." && ts.isFunctionLike(bareOf(v)))) { if (!ts.isFunctionLike(bareOf(v)) && !ts.isIdentifier(bareOf(v)) && !isMember(bareOf(v))) go(v); continue; }
        go(v);
      }
      return;
    }
    if (ts.isPropertyAssignment(n) && /^on[a-z]+$/i.test(n.name.getText()) && ts.isFunctionLike(bareOf(n.initializer))) return; // h("button", { onclick: () => ... })
    if (ts.isIdentifier(n) && !ts.isDeclaration(n.parent) || (ts.isIdentifier(n) && ts.isShorthandPropertyAssignment(n.parent))) {
      const s = ts.isShorthandPropertyAssignment(n.parent) ? app.checker.getShorthandAssignmentValueSymbol(n.parent) : t.symbolOf(n);
      for (let d of s?.declarations || []) {
        if (!t.inApp.has(d.getSourceFile())) continue;
        if (ts.isVariableDeclaration(d) || ts.isPropertyDeclaration(d) || ts.isPropertyAssignment(d)) d = d.initializer && bareOf(d.initializer);
        if (!d || !(ts.isFunctionLike(d) || (ts.isCallExpression(d) && /computed$/.test(d.expression.getText())))) continue;
        if (seen.has(d)) continue;
        seen.add(d);
        go(ts.isCallExpression(d) ? d.arguments[0] : d.body);
      }
    }
    ts.forEachChild(n, go);
  };
  for (const r of roots) if (!seen.has(r)) seen.add(r), go(ts.isFunctionLike(r) ? r.body : r);
}
/** render() of each element, and the result of a computed(). */
export function drawings(app, all, origin) {
  const roots = [];
  for (const { sf } of all) {
    const visit = (n) => {
      if (ts.isMethodDeclaration(n) && n.name.getText() === "render" && ts.isClassLike(n.parent) && n.body) roots.push(n);
      if (ts.isCallExpression(n) && origin(app.checker, n.expression) === "jods:computed" && n.arguments[0]) roots.push(n.arguments[0]);
      if (ts.isCallExpression(n) && origin(app.checker, n.expression) === "jods/html:render" && n.arguments[1]) roots.push(n.arguments[1]);
      ts.forEachChild(n, visit);
    };
    visit(sf);
  }
  return roots;
}
/** Code whose result is another one each time, though nothing in a store is. */
export const clockIn = (n) => {
  if (ts.isCallExpression(n)) { const c = n.expression.getText(); if (/^(Date\.now|Math\.random|performance\.now|crypto\.\w+)$/.test(c)) return c + "()"; }
  if (ts.isNewExpression(n) && n.expression.getText() === "Date" && !n.arguments?.length) return "new Date()";
};

export function compileState(app, all, out, { origin }) {
  const t = tools(app), { checker } = app, need = { heard: false, within: false, props: false, styles: false, shadow: false, list: false, signal: false, deps: new Map() }, stores = new Map(), named = [];
  const roots = drawings(app, all, origin), fields = new Set();
  // 1. Only parts of jods that work without a Proxy, and no code from packages that could change a store behind our back
  for (const { sf } of all) {
    if (/\bstatic\s+hydrate\b/.test(sf.text)) throw new Unsure("static hydrate");
    for (const st of sf.statements) {
      const from = (ts.isImportDeclaration(st) || ts.isExportDeclaration(st)) && st.moduleSpecifier?.text;
      if (!from || from[0] === "." || st.importClause?.isTypeOnly || st.isTypeOnly) continue;
      if (!/^jods(\/|$)/.test(from)) throw new Unsure(`the package "${from}" may change a store`, st);
      const names = ts.isImportDeclaration(st) ? st.importClause?.namedBindings : st.exportClause;
      if (!names || !names.elements) throw new Unsure(`all of ${from}`, st);
      for (const e of names.elements) if (!e.isTypeOnly && !ALLOWED.has(`${from}:${(e.propertyName ?? e.name).text}`)) {
        const s = checker.getAliasedSymbol(checker.getSymbolAtLocation(e.name));
        if (s.flags & ts.SymbolFlags.Value) throw new Unsure(`${(e.propertyName ?? e.name).text} from ${from} needs the Proxy`, e);
      }
      if (/history|persist/.test(from)) need.heard = true;
    }
  }
  const changes = [];
  for (const { sf } of all) {
    const visit = (n) => {
      if (ts.isImportDeclaration(n) || ts.isTypeNode(n) || ts.isInterfaceDeclaration(n) || ts.isTypeAliasDeclaration(n)) return;
      if (ts.isIdentifier(n) && /^jods:(store|computed)$/.test(origin(checker, n) || "") && !ts.isTypeQueryNode(n.parent)) {
        const call = n.parent, arg = call.arguments?.[0] && bareOf(call.arguments[0]);
        if (!ts.isCallExpression(call) || call.expression !== n) throw new Unsure(`${n.text} is used as a value`, n);
        if (n.text === "computed" && arg && !ts.isArrowFunction(arg) && /\bthis\b/.test(arg.getText())) throw new Unsure("a computed value with this", n);
        if (n.text === "store") {
          if (!arg || !ts.isObjectLiteralExpression(arg)) throw new Unsure("store() of something that is not written there", n);
          const inside = arg.properties.some((p) => ts.isGetAccessor(p) || ts.isSetAccessor(p) || (p.initializer && t.symbolOf && /computed/i.test(checker.typeToString(checker.getTypeAtLocation(p.initializer))) && !ts.isArrowFunction(p.initializer)));
          if (inside) { need.within = true; named.push(n); }
        }
      }
      if (ts.isPropertyAccessExpression(n) && /^(subscribe|getState|toJSON)$/.test(n.name.text) && t.canBeState(checker.getTypeAtLocation(n.expression))) throw new Unsure(`${n.name.text}() of a store hears of each change`, n);
      if (ts.isClassLike(n) && t.isJodsClass(n)) for (const m of n.members) {
        const name = m.name?.getText();
        if (name === "onrender") throw new Unsure("onrender() runs after each drawing, and there are more of them", m);
        if (/^(update|connectedCallback|disconnectedCallback|attributeChangedCallback|observedAttributes)$/.test(name)) throw new Unsure(`${name}() of the element is replaced`, m);
        if (name === "props") need.props = true;
        if (name === "styles") need.styles = true;
        if (name === "shadow") need.shadow = true;
        if (name === "render") {
          const type = m.body && checker.getReturnTypeOfSignature(checker.getSignatureFromDeclaration(m)), parts = type ? (type.isUnion() ? type.types : [type]) : [];
          if (parts.some((p) => p.flags & (F.Any | F.Unknown) || (p.flags & F.Object && (!p.getProperty("strings") || p.getProperty("nodeType"))))) need.list = true;
        }
      }
      if (ts.isPropertyAccessExpression(n) && n.name.text === "signal" && n.expression.kind === K.ThisKeyword) need.signal = true;
      if (isAssign(n) && ts.isPropertyAccessExpression(n.left) && n.left.expression.kind === K.ThisKeyword) fields.add(checker.getSymbolAtLocation(n.left.name));
      const c = t.changeOf(n);
      if (c) changes.push(c);
      ts.forEachChild(n, visit);
    };
    visit(sf);
  }
  if (need.within && need.heard) throw new Unsure("a computed value or a getter inside of a store, together with persist() or history()", named[0]);
  // 2. While it draws, the app must not write, and what it shows must come from stores
  const written = new Set(changes.map((c) => c.node));
  reach(app, t, roots, (n) => {
    if (written.has(n)) throw new Unsure("something is written while an element draws or a computed value runs", n);
    const clock = clockIn(n);
    if (clock) throw new Unsure(`${clock} in a drawing`, n);
    if (ts.isIdentifier(n) && !isDeclName(n)) {
      if (/^(document|localStorage|sessionStorage|location|history|navigator|window|globalThis|matchMedia)$/.test(n.text) && t.symbolOf(n)?.declarations?.every(t.isLib)) throw new Unsure(`${n.text} is read in a drawing`, n);
      const d = t.symbolOf(n)?.valueDeclaration;
      if (d && ts.isVariableDeclaration(d) && t.inApp.has(d.getSourceFile()) && !(d.parent.flags & ts.NodeFlags.Const) && ts.isSourceFile(d.parent.parent.parent)) throw new Unsure(`"${n.text}" is not in a store and can change`, n);
    }
    if (ts.isPropertyAccessExpression(n) && n.expression.kind === K.ThisKeyword) {
      const s = checker.getSymbolAtLocation(n.name), d = s?.valueDeclaration;
      if (/^(querySelector|querySelectorAll|children|childNodes|innerHTML|textContent|shadowRoot|root|isConnected)$/.test(n.name.text)) throw new Unsure(`this.${n.name.text} is read in a drawing`, n);
      if (fields.has(s) && d && ts.isPropertyDeclaration(d)) throw new Unsure(`"this.${n.name.text}" is not in a store and can change`, n);
    }
    if (isHtml(n)) properties(n, need, checker);
  });
  // 3. Write it down
  const has = { ...need, attrs: true };
  for (const { node, object, left, kind } of changes.reverse()) { // from the inside out
    const ms = out.get(node.getSourceFile().fileName), sf = node.getSourceFile();
    if (kind === "set" && isPure(left.expression)) {
      const o = left.expression, key = ts.isPropertyAccessExpression(left) ? JSON.stringify(left.name.text) : left.argumentExpression;
      ms.prependRight(node.getStart(sf), "$s(");
      if (typeof key === "string") ms.overwrite(o.getEnd(), node.right.getFullStart(), `, ${key}, `);
      else { ms.overwrite(o.getEnd(), key.getStart(sf), ", "); ms.overwrite(key.getEnd(), node.right.getFullStart(), ", "); }
      if (node.left !== left) { ms.remove(node.left.getStart(sf), left.getStart(sf)); }
      ms.appendLeft(node.getEnd(), ")");
    } else {
      const about = need.heard && object && isPure(object) ? `, ${object.getText(sf)}` : "";
      ms.prependRight(node.getStart(sf), "$t(");
      ms.appendLeft(node.getEnd(), about + ")");
    }
  }
  for (const f of new Set(changes.map((c) => c.node.getSourceFile()))) out.get(f.fileName).prepend('import { $s, $t } from "jods-state";\n');
  return has;
}
const isDeclName = (n) => (ts.isDeclaration(n.parent) && n.parent.name === n && !ts.isShorthandPropertyAssignment(n.parent)) || (ts.isPropertyAccessExpression(n.parent) && n.parent.name === n) || (ts.isPropertyAssignment(n.parent) && n.parent.name === n);
/** `.value=${short(s.amount)}` can stay the same when s.amount does not. jods sets the field again then, so the compiled app has to know. */
function properties(tagged, need, checker) {
  for (const v of partsOf(tagged).values) {
    if (holeOf(tagged, v)[0] !== "." || ts.isFunctionLike(bareOf(v))) continue;
    const reads = new Set();
    let exact = true;
    const look = (n) => {
      n = bareOf(n);
      if (isPure(n)) { if (!ts.isLiteralExpression(n)) reads.add(n.getText()); return; }
      if (ts.isCallExpression(n)) {
        if (ts.isIdentifier(n.expression) && /^(String|Number|Boolean)$/.test(n.expression.text)) return n.arguments.forEach(look);
        const type = checker.getTypeAtLocation(n);
        if (type.flags & (F.StringLike | F.NumberLike | F.BooleanLike) || type.isUnion()) throw new Unsure(`the property gets the result of a call`, n);
        return;
      }
      if (ts.isBinaryExpression(n)) { look(n.left); look(n.right); if (n.operatorToken.kind !== K.QuestionQuestionToken) exact = false; return; }
      if (ts.isConditionalExpression(n)) { exact = false; look(n.condition); look(n.whenTrue); look(n.whenFalse); return; }
      if (ts.isPrefixUnaryExpression(n)) { exact = false; return look(n.operand); }
      if (isMember(n)) return look(n.expression);
      if (n.kind === K.NullKeyword || n.kind === K.TrueKeyword || n.kind === K.FalseKeyword) return;
      throw new Unsure("a property whose value is hard to follow", n);
    };
    look(v);
    if (!exact || reads.size > 1) need.deps.set(tagged, [...(need.deps.get(tagged) || []), ...reads]);
  }
}
