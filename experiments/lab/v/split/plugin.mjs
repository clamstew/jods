// Turns a plain render() into holes that run alone. A name that came from a read becomes that read again:
//   const { filter } = s      -> every `filter` becomes `s.filter`
//   const total = <expr>      -> const total = $computed(() => <expr>), every `total` becomes `total()`
//   list.map((row, i) => html`<li key=${row.id}>`) -> $each(() => list, key, (row, i) => ...), `row` becomes `row()`
// What it cannot split it refuses at build time.
import { isHtml, parse, readHtml, source, walk } from "../../shared/compile.mjs";
import { plugin } from "../compiled/plugin.mjs";
const isFn = (n) => /Function/.test(n?.type);
const names = (p, out = []) => { // the names a pattern declares
  if (!p) return out;
  if (p.type === "Identifier") out.push(p.name);
  else if (p.type === "ObjectPattern") p.properties.forEach((x) => names(x.value || x.argument, out));
  else if (p.type === "ArrayPattern") p.elements.forEach((x) => names(x, out));
  else names(p.left || p.argument, out);
  return out;
};
const declared = (n, out = []) => { // names declared anywhere in a function body
  if (Array.isArray(n)) n.forEach((x) => declared(x, out));
  else if (n && typeof n.type === "string") { if (n.type === "VariableDeclarator") names(n.id, out); if (/FunctionD|ClassD/.test(n.type)) out.push(n.id.name); if (n.type === "CatchClause") names(n.param, out); Object.values(n).forEach((x) => typeof x === "object" && declared(x, out)); }
  return out;
};
const split = (code) => {
  const sites = [], tree = parse(code);
  const fail = (n, why) => { throw new Error(`line ${code.slice(0, n.start).split("\n").length}: ${why}`); };
  /** Adds the names of `pattern` to `env`: each one is read again from `from` where it is used. */
  const bindTo = (pattern, from, env) => {
    if (pattern.type === "Identifier") env[pattern.name] = from;
    else if (pattern.type === "ObjectPattern") for (const p of pattern.properties) {
      if (p.type === "RestElement" || p.computed || p.value.type === "AssignmentPattern") fail(p, "a default or ...rest here cannot be split");
      bindTo(p.value, `${from}.${p.key.name}`, env);
    } else fail(pattern, "this pattern cannot be split");
  };
  const gen = (node, env) => {
    const visit = (n) => {
      if (n.type === "ImportDeclaration" && n.source.value === "lib") return code.slice(n.start, n.end).replace(/\bhtml\b/, "$site, $row, $attr, $child, $each, $computed");
      if (n.type === "Identifier") return env[n.name];
      if (n.type === "MemberExpression" && !n.computed) return gen(n.object, env) + code.slice(n.object.end, n.end);
      if (n.type === "Property" && !n.computed) return n.shorthand ? (env[n.key.name] ? `${n.key.name}: ${env[n.key.name]}` : undefined) : n.method ? `${n.key.name}${source(code, n.value, visit)}` : `${code.slice(n.start, n.key.end)}: ${gen(n.value, env)}`;
      if (n.type === "CallExpression" && n.callee.name === "mount" && isFn(n.arguments[1])) return `mount(${gen(n.arguments[0], env)}, ${render(n.arguments[1], env)})`;
      if (isFn(n)) {
        const inner = { ...env };
        [...n.params.flatMap((p) => names(p)), ...declared(n.body)].forEach((x) => delete inner[x]);
        if (inner !== env && Object.keys(inner).length !== Object.keys(env).length) return source(code, n, (k) => (k === n ? null : gen2(k, inner)));
      }
      const each = list(n, env);
      if (each) return each;
      if (isHtml(n)) return html(n, env);
    };
    const gen2 = (k, inner) => gen(k, inner);
    const own = visit(node);
    return own ?? source(code, node, visit);
  };
  const keyOf = (t) => { const i = t.quasi.quasis.findIndex((q, i) => i < t.quasi.expressions.length && /\skey=["']?$/.test(q.value.cooked)); return i < 0 ? null : t.quasi.expressions[i]; };
  const list = (n, env) => {
    const fn = n.type === "CallExpression" && n.callee.type === "MemberExpression" && n.callee.property.name === "map" && n.arguments[0];
    if (!fn || !isFn(fn)) return;
    const block = fn.body.type === "BlockStatement", last = block ? fn.body.body.at(-1)?.argument : fn.body;
    if (!last || !isHtml(last) || !keyOf(last)) return;
    const inner = { ...env };
    bindTo(fn.params[0], "$r()", inner);
    if (fn.params[1]) bindTo(fn.params[1], "$i()", inner);
    // Lists in lists: `$r` of the inner list hides the outer one, so give each level its own name.
    const id = sites.length + "_" + n.start, name = (s) => s.replace(/\$([ri])\(\)/g, `$$$1${id}()`);
    for (const k in inner) if (inner[k] !== env[k]) inner[k] = name(inner[k]);
    const keyEnv = { ...env }; [fn.params[0], fn.params[1]].forEach((p) => names(p).forEach((x) => delete keyEnv[x]));
    const params = code.slice(fn.params[0].start, fn.params[0].end);
    return `$each(() => ${gen(n.callee.object, env)}, (${params}) => ${gen(keyOf(last), keyEnv)}, ($r${id}, $i${id}) => ${block ? body(fn.body, inner) : gen(last, inner)})`;
  };
  const html = (n, env) => {
    const q = n.quasi, kids = readHtml(q.quasis.map((x) => x.value.cooked)), id = "$t" + sites.length;
    sites.push("");
    const thunk = (e) => (e.type === "Literal" ? gen(e, env) : list(e, env) || `() => ${e.type === "ObjectExpression" ? `(${gen(e, env)})` : gen(e, env)}`);
    const values = [], add = (text) => `v[${values.push(text) - 1}]`;
    const w = walk(kids, {
      child: (parent, anchor, hole) => `$child(${anchor},${add(thunk(q.expressions[hole]))},${parent});`,
      attr(el, name, b) {
        if (name === "key") return "";
        const e = q.expressions[b[1]], one = b.length === 3 && !b[0] && !b[2];
        const text = !one ? "() => `" + b.map((x, i) => (i % 2 ? `\${${gen(q.expressions[x], env)} ?? ""}` : x.replace(/[`\\$]/g, "\\$&"))).join("") + "`"
          : name[0] !== "@" ? thunk(e) : isFn(e) ? gen(e, env) : `(e) => (${gen(e, env)})(e)`;
        return `$attr(${el},${JSON.stringify(name)},${add(text)});`;
      },
    });
    sites[id.slice(2)] = `const ${id}=$site(${JSON.stringify(w.html)},(f,v)=>{${w.walk}${w.code}});`;
    return `$row(${id},[${values}])`;
  };
  /** Only `const` lines and one `return` at the end can be split: a branch would have to run again as a whole. */
  const body = (block, outer) => {
    const env = { ...outer };
    let out = "{";
    for (const st of block.body) {
      if (st.type === "ReturnStatement" && st === block.body.at(-1)) isHtml(st.argument) || fail(st, "return one html`...` and put the choice in it"), out += `return ${gen(st.argument, env)};`;
      else if (st.type === "VariableDeclaration" && st.kind === "const") for (const d of st.declarations) {
        if (d.id.type !== "Identifier") {
          const from = gen(d.init, env);
          if (/^[\w$.()]+$/.test(from)) bindTo(d.id, from, env); else { const n = `$c${d.start}`; out += `const ${n}=$computed(() => ${from});`; bindTo(d.id, `${n}()`, env); }
        } else if (isFn(d.init)) { delete env[d.id.name]; out += `const ${d.id.name}=${gen(d.init, env)};`; }
        else { const from = gen(d.init, env); env[d.id.name] = `${d.id.name}()`; out += `const ${d.id.name}=$computed(() => ${from});`; }
      }
      else fail(st, `a ${st.type} in render() cannot be split; use const and ?: in the template`);
    }
    return out + "}";
  };
  const render = (fn, env) => `() => ${fn.body.type === "BlockStatement" ? body(fn.body, env) : isHtml(fn.body) ? gen(fn.body, env) : fail(fn.body, "return one html`...` and put the choice in it")}`;
  const out = gen(tree, {});
  return sites.join("\n") + "\n" + out;
};
export default plugin(split);
export { split };
