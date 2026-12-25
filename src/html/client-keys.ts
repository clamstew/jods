/**
 * Client-only extras for `jods/html`. Hydrate skips this module.
 * Remounts nested `key=`, defers nested mounts, `value=` follow-until-typed.
 */
import {
  NO_VAL,
  X,
  getCompiled,
  isSvgContext,
  keyOf,
  mountInst,
  parse,
  setValue,
  walkFrom,
  type HtmlResult,
  type Inst,
} from "./runtime";

const FIELD = /^(input|textarea|select)$/; // FIELD: typed fields

function remountKeyed(inst: Inst, values: readonly unknown[]): [Element, Element][] {
  const out: [Element, Element][] = [];
  for (let p = 0; p < inst.parts.length; p++) {
    const part = inst.parts[p];
    // Nested whole `key=${id}`: remount when it changes.
    if (part.t !== 1 || part.c.name !== "key" || !part.c.whole || Object.is(values[part.i], part.prev))
      continue;
    const was = part.el!,
      c = getCompiled(inst.strings),
      svg = isSvgContext(was.parentNode),
      proto = (c.tpl![+svg] ||= parse(c, svg)),
      found: (Node | null)[] = [],
      w = walkFrom(proto.root.cloneNode(true));
    for (let n = 0; n < proto.n; n++) found.push(w.nextNode());
    const el = found[proto.at[p * 2]] as Element;
    el.remove();
    if (c.e && document.adoptNode) {
      document.adoptNode(el);
      (customElements as any).initialize?.(el);
      customElements.upgrade(el);
    }
    for (let k = 0; k < inst.parts.length; k++) {
      const o = inst.parts[k],
        node = o.t ? o.el : o.start;
      if (!node || !was.contains(node)) continue;
      o.el = found[proto.at[k * 2]] as Element;
      o.start = found[proto.at[k * 2]] as Comment;
      o.end = found[proto.at[k * 2 + 1]] as Comment;
      o.prev = NO_VAL;
      o.slots = [];
      o.handler = null;
    }
    for (let i = 0; i < inst.nodes.length; i++) if (inst.nodes[i] === was) inst.nodes[i] = el;
    out.push([was, el]);
    part.prev = values[part.i];
  }
  return out;
}

export function installClient(): void {
  const lean = X.c;
  X.n = (item: HtmlResult, svg: boolean) => {
    const nested = mountInst(item, svg, (nodes, made) => {
      made.nodes =
        nodes.length === 1 && nodes[0].nodeType === 11
          ? Array.from(nodes[0].childNodes)
          : (nodes as Node[]);
    });
    nested.key = keyOf(item);
    return nested;
  };
  X.c = (inst: Inst, values: readonly unknown[]) => {
    const swaps = remountKeyed(inst, values),
      old = inst.parts.map((p) => p.prev);
    lean(inst, values);
    for (const s of swaps) s[0].replaceWith(s[1]);
    for (let i = 0; i < inst.parts.length; i++) {
      const p = inst.parts[i],
        el = p.el as any;
      if (p.t !== 1 || !el || p.c.name !== "value" || !FIELD.test(el.localName)) continue;
      const v = values[p.i],
        t = v == null || v === false ? "" : String(v),
        was = old[i];
      if (
        (was === NO_VAL || el.value === (was == null || was === false ? "" : String(was))) &&
        el.value !== t
      )
        setValue(el, t);
    }
  };
}
