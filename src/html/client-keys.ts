/**
 * Client-only extras for `jods/html`. Hydrate skips this module.
 * Remounts nested `key=`, defers nested mounts, `value=` follow-until-typed.
 */
import {
  NO_VAL,
  X,
  attrText as txt,
  getCompiled,
  isSvgContext,
  keyOf,
  mountInst,
  setValue,
  walkFrom,
  type HtmlResult,
  type Inst,
} from "./runtime";

export function installClient(): void {
  const lean = X.c;
  X.n = (item: HtmlResult, svg: boolean) => {
    // Leave the static root nodes from mount. An early custom element commits
    // before insert, and a root hole's children must not join this list.
    const nested = mountInst(item, svg, () => {});
    nested.k = keyOf(item);
    return nested;
  };
  X.c = (inst: Inst, values: readonly unknown[]) => {
    const parts = inst.ps;
    if (!parts.some((p) => p.t == 1 && p.c.w && (p.c.nm == "key" || p.c.nm == "value")))
      return lean(inst, values);
    const swaps: [Element, Element][] = [],
      old = parts.map((p) => p.pr),
      compiled = getCompiled(inst.st);
    for (let p = 0; p < parts.length; p++) {
      const part = parts[p];
      if (part.t != 1 || part.c.nm != "key" || !part.c.w) continue;
      if (part.pr == NO_VAL) {
        part.pr = values[part.i];
        continue;
      }
      if (Object.is(values[part.i], part.pr)) continue;
      const was = part.el!,
        // The template was parsed for the instance's parent, not for the keyed
        // element's parent: a <g key> sits in <svg> inside an HTML template.
        proto =
          compiled.tp![+isSvgContext(inst.n[0]?.parentNode)] || compiled.tp![0] || compiled.tp![1]!,
        found: any[] = [],
        w = walkFrom(proto.root.cloneNode(true));
      for (let n = 0; n < proto.n; n++) found.push(w.nextNode());
      const el = found[proto.at[p * 2]];
      el.remove();
      if (compiled.e && document.adoptNode) {
        document.adoptNode(el);
        (customElements as any).initialize?.(el);
        customElements.upgrade(el);
      }
      for (let k = 0; k < parts.length; k++) {
        const o = parts[k],
          node = o.t ? o.el : o.a;
        if (!node || !was.contains(node)) continue;
        o.el = found[proto.at[k * 2]];
        o.a = found[proto.at[k * 2]];
        o.z = found[proto.at[k * 2 + 1]];
        o.pr = NO_VAL;
        o.s = [];
        o.h = null;
      }
      for (let i = 0; i < inst.n.length; i++) if (inst.n[i] == was) inst.n[i] = el;
      swaps.push([was, el]);
      part.pr = values[part.i];
    }
    lean(inst, values);
    for (const s of swaps) s[0].replaceWith(s[1]);
    for (let i = 0; i < parts.length; i++) {
      const p = parts[i],
        el = p.el as any,
        was = old[i];
      if (el && p.t == 1 && p.c.w && p.c.nm == "value" && /^(input|textarea|select)$/.test(el.localName)) {
        const t = txt(values[p.i]);
        if (was == NO_VAL || el.value === txt(was)) {
          if (el.localName == "textarea") el.defaultValue = t;
          if (el.value !== t) setValue(el, t);
        }
      }
    }
  };
}
