/** Closest ancestor (constructor or selector), crossing Shadow DOM. */
export function ancestor<T extends Element>(
  el: Node,
  match: abstract new (...args: any[]) => T,
  opt?: { optional?: false }
): T;
export function ancestor<T extends Element = Element>(
  el: Node,
  selector: string,
  opt?: { optional?: false }
): T;
export function ancestor<T extends Element>(
  el: Node,
  match: abstract new (...args: any[]) => T,
  opt: { optional: true } // opt: { optional: true } returns null
): T | null;
export function ancestor<T extends Element = Element>(
  el: Node,
  selector: string,
  opt: { optional: true }
): T | null;
export function ancestor<T extends Element>(
  el: Node,
  match: abstract new (...args: any[]) => T,
  opt: { optional?: boolean }
): T | null;
export function ancestor<T extends Element = Element>(
  el: Node,
  selector: string,
  opt: { optional?: boolean }
): T | null;
export function ancestor(
  el: Node,
  match: (abstract new (...args: any[]) => Element) | string,
  opt?: { optional?: boolean }
): Element | null {
  for (let n: any = el; (n = n.assignedSlot || n.parentNode || n.host); ) // n: current node in the walk
    if ((match as any).call ? n instanceof (match as any) : n.matches?.(match as string))
      return n; // call: constructor vs selector
  if (opt?.optional) return null;
  const t = (el as Element).localName || "node"; // t: el tag, lowercase
  throw Error(
    (match as any).call
      ? `<${t}> must be inside <${customElements.getName?.(match as any) || (match as any).name || "anonymous"}>`
      : `<${t}> has no ancestor matching "${match}"`
  );
}
