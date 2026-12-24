// Tagged templates: each call site is parsed once, then cloned. Rows are matched by `key`.
const templates = new WeakMap(), M = "j" + Math.random().toString(36).slice(2, 7);
class Result {
  constructor(s, v) {
    this.s = s;
    this.v = v;
  }
}
export const html = (s, ...v) => new Result(s, v);
const IN_TAG = /<[a-z](?:[^"'>]|"[^"]*(?:"|$)|'[^']*(?:'|$))*$/i;

const parse = (strings, svg) => {
  let code = "", key;
  const names = [];
  strings.forEach((str, i) => {
    code += str;
    if (i === strings.length - 1) return;
    if (IN_TAG.test(code)) {
      // The browser makes attribute names lower case, so they are kept here.
      names[i] = /([^\s"'<>=]+)\s*=\s*(?:"[^"]*|'[^']*|[^\s"'>]*)$/.exec(code)[1];
      if (names[i] === "key") key = i;
      code += M + i + ";";
    } else code += `<!--${M}${i}-->`;
  });
  code = code.trim();
  const t = document.createElement("template");
  t.innerHTML = svg ? `<svg>${code}</svg>` : code;
  const root = svg ? t.content.firstChild : t.content, parts = [], walk = document.createTreeWalker(root, 129);
  // The content of a hole stands in front of its comment. So a template never starts with one.
  if (root.firstChild?.data?.startsWith(M)) root.prepend("");
  for (let n = 0, node; (node = walk.nextNode()); n++) {
    if (node.nodeType === 8) {
      if (node.data.startsWith(M)) parts.push({ n, i: +node.data.slice(M.length), t: 0 }), (node.data = "");
    } else
      for (const { name: at, value } of [...node.attributes]) {
        const bits = value.split(M);
        if (bits.length < 2) continue;
        node.removeAttribute(at);
        if (at === "key") continue;
        const h = bits.slice(1).map((b) => parseInt(b)), name = names[h[0]], t = ".?@".indexOf(name[0]) + 2;
        const s = bits.map((b, i) => (i ? b.slice(b.indexOf(";") + 1) : b));
        // t: 0 content, 1 attribute, 2 property, 3 boolean, 4 event
        parts.push({ n, i: h[0], t, name: t > 1 ? name.slice(1) : name, h, s: s.join("") || h.length > 1 ? s : 0 });
      }
  }
  // Properties go last: `.value` of a <select> needs its options.
  return { root, key, parts, order: [...parts.keys()].sort((a, b) => (parts[a].t === 2) - (parts[b].t === 2)) };
};
const template = (s, svg) => {
  let t = templates.get(s);
  if (!t) templates.set(s, (t = []));
  return (t[+svg] ||= parse(s, svg));
};

class Inst {
  constructor({ s, v }, svg) {
    const t = (this.t = template(s, svg)), root = (this.root = document.importNode(t.root, true)), walk = document.createTreeWalker(root, 129);
    this.s = s;
    this.k = v[t.key];
    this.v = [];
    this.first = root.firstChild;
    this.last = root.lastChild;
    let n = -1, node;
    this.at = t.parts.map((p) => {
      while (n < p.n) (node = walk.nextNode()), n++;
      const el = node;
      if (p.t === 4) el.addEventListener(p.name, (e) => this.v[p.i]?.call(el, e));
      return p.t ? el : { m: el, c: [] };
    });
    this.set(v);
  }
  set(v) {
    const old = this.v, { parts, order } = this.t;
    this.v = v;
    for (const i of order) {
      const p = parts[i], el = this.at[i];
      let x = v[p.i];
      if (p.t === 4) continue;
      if (p.t === 2) {
        if (el[p.name] !== x) el[p.name] = x;
      } else if (p.s) {
        if (p.h.some((h) => v[h] !== old[h])) el.setAttribute(p.name, p.s.reduce((out, str, h) => out + (v[p.h[h - 1]] ?? "") + str));
      } else if (!p.t) {
        if (x !== old[p.i] || typeof x === "object") children(el, x);
      } else if (x !== old[p.i]) {
        if (p.t === 3) x = !!x;
        if (x == null || x === false) el.removeAttribute(p.name);
        else el.setAttribute(p.name, x === true ? "" : x);
      }
    }
  }
}

const same = (c, v) => (v instanceof Result ? c.s === v.s && c.k === v.v[c.t.key] : v.nodeType ? c.first === v : c.text);
const update = (c, v) => {
  if (c.s) c.set(v.v);
  else if (c.text && c.d !== v) c.first.data = c.d = v;
  return c;
};
const each = (c, fn) => {
  for (let n = c.first, next; n; n = next) (next = n === c.last ? 0 : n.nextSibling), fn(n);
};
const place = (c, before) => {
  const p = before.parentNode;
  if (c.root) before.before(c.root), (c.root = 0);
  // moveBefore() keeps focus, frames and animations.
  else each(c, (n) => (p.moveBefore && n.parentNode === p ? p.moveBefore(n, before) : p.insertBefore(n, before)));
  return c;
};
const make = (v, before) => {
  const p = before.parentNode;
  let c;
  if (v instanceof Result) c = new Inst(v, !!p.namespaceURI?.endsWith("svg") && p.localName !== "foreignObject");
  else {
    const first = v.nodeType ? v : new Text(v);
    c = { first, last: first, d: v, text: first !== v };
  }
  return place(c, before);
};
const nothing = (v) => v == null || v === false || v === true;

/** Makes the content in front of the comment `part.m` equal to `value`. */
const children = (part, value) => {
  const list = Array.isArray(value) ? value.flat(9).filter((v) => !nothing(v)) : nothing(value) ? [] : [value];
  const old = part.c, next = (part.c = []);
  let a = 0, b = old.length - 1, i = 0, j = list.length - 1, map;
  const after = () => next[j + 1]?.first || part.m;
  while (a <= b || i <= j) {
    if (a > b) next[i] = make(list[i++], after());
    else if (!old[a]) a++;
    else if (!old[b]) b--;
    else if (i > j) each(old[a++], (n) => n.remove());
    else if (same(old[a], list[i])) next[i] = update(old[a++], list[i++]);
    else if (same(old[b], list[j])) next[j] = update(old[b--], list[j--]);
    else if (same(old[a], list[j])) (next[j] = place(update(old[a++], list[j]), after())), j--;
    else if (same(old[b], list[i])) next[i] = place(update(old[b--], list[i++]), old[a].first);
    else {
      if (!map) for (map = new Map(), n = a; n <= b; n++) if (old[n]?.k != null) map.set(old[n].k, n);
      const v = list[i];
      var n = v.s && map.get(v.v[template(v.s, false).key]);
      if (n >= a && old[n] && same(old[n], v)) (next[i] = place(update(old[n], v), old[a].first)), (old[n] = 0);
      else next[i] = make(v, old[a].first);
      i++;
    }
  }
  // Rows of a store's list can be drawn again one by one.
  if (value?.g) value.g.p = (n) => {
    const c = part.c[n], v = value[n];
    if (list.length === value.length && v?.s && same(c, v)) update(c, v);
    else children(part, value);
  };
};

const roots = new WeakMap();
export const render = (result, root) => {
  let part = roots.get(root);
  if (!part) roots.set(root, (part = { m: new Comment(), c: [] })), root.append(part.m);
  children(part, result);
};
