// What a person can see, hear of, and do on a page. Not how it is made: another tag or another class is no difference.
const clean = (t) => t.replace(/\s+/g, " ").trim();
const kids = (n) => (n.localName === "slot" && n.assignedNodes().length ? n.assignedNodes() : (n.shadowRoot ?? n).childNodes);
const role = (n) => {
  const r = n.getAttribute("role"); if (r) return r;
  const t = n.localName;
  if (t === "button" || t === "summary") return "button"; if (t === "a" && n.hasAttribute("href")) return "link"; if (t === "select") return "choice"; if (t === "textarea") return "field";
  if (t === "input") return { checkbox: "checkbox", radio: "radio", submit: "button", button: "button", range: "slider", hidden: "" }[n.type] ?? "field";
  return "";
};
let labels = new WeakMap();
/** The labels of a field. The browser's own `labels` looks through the whole page for each field. */
const labelsOf = (n, root) => { let all = labels.get(root); if (!all) { labels.set(root, (all = new Map())); for (const l of root.querySelectorAll?.("label") ?? []) if (l.control) all.set(l.control, [...(all.get(l.control) ?? []), l]); } return all.get(n); };
export const name = (n) => {
  const by = n.getAttribute("aria-labelledby"), root = n.getRootNode();
  const t = by ? by.split(" ").map((id) => root.getElementById?.(id)?.textContent ?? "").join(" ") : n.getAttribute("aria-label") ?? (labelsOf(n, root) ? labelsOf(n, root).map((l) => own(l, n)).join(" ") : /^(input|select|textarea)$/.test(n.localName) ? (/submit|button/.test(n.type) ? n.value : n.placeholder || n.name || "") : n.textContent);
  return clean(t) || n.title || n.getAttribute("alt") || "";
};
const own = (l, field) => [...l.childNodes].map((c) => (c === field || (c.nodeType === 1 && c.contains(field)) ? (c === field ? "" : own(c, field)) : /^(input|select|textarea)$/.test(c.localName) ? "" : c.textContent)).join(" ");
/** Whoever walks from the top down has seen the parents already. (`checkVisibility` needs 0.6 ms for each element.) */
const shown = (n) => { const c = n.ownerDocument.defaultView.getComputedStyle(n); return c.display !== "none" && c.visibility === "visible" && !(n.parentNode?.localName === "details" && !n.parentNode.open && n.localName !== "summary"); };
const off = (n) => n.matches(":disabled") || n.getAttribute("aria-disabled") === "true" || n.closest("[inert]");
const canvases = (c) => { let h = 0; try { const { data } = c.getContext("2d").getImageData(0, 0, c.width, c.height); for (let i = 0; i < data.length; i += 4) h = (h * 31 + data[i] + data[i + 1] * 3 + data[i + 2] * 7 + data[i + 3] * 11) | 0; } catch { h = c.toDataURL().length; } return h; };

/** The page as lines of text. looks: how each line looks, as far as it says something: crossed out, colour, weight. */
export function see(win) {
  labels = new WeakMap();
  const doc = win.document, lines = [], looks = [], active = (() => { let a = doc.activeElement; while (a?.shadowRoot?.activeElement) a = a.shadowRoot.activeElement; return a; })();
  let line = "", look = "", controls = 0;
  const cut = () => { const t = clean(line); if (t) lines.push(t), looks.push(look); line = look = ""; };
  const walk = (n) => {
    if (lines.length > 600) return;
    if (n.nodeType === 3) { if (n.data.trim()) { const c = win.getComputedStyle(n.parentNode.host ?? n.parentNode); const s = `${c.textDecorationLine} ${c.color} ${c.fontWeight} ${c.backgroundColor}`; if (!look.includes(s)) look += s + ";"; } line += n.data; return; }
    if (n.nodeType !== 1 || /^(script|style|template|noscript)$/.test(n.localName)) return;
    if (n.localName !== "slot" && !shown(n)) return;
    const r = role(n), t = n.localName;
    if (t === "canvas") return cut(), lines.push("picture " + canvases(n)), looks.push("");
    if (r && r !== "list" && r !== "listitem" && /^(button|link|choice|field|checkbox|radio|slider|tab|menuitem|option|switch)$/.test(r)) {
      cut(); let s = `${r} "${name(n)}"`;
      if (r === "field" || r === "slider") { s += ` = ${JSON.stringify(n.value)}`; if (n === active && n.selectionStart != null) s += ` caret ${n.selectionStart}`; }
      if (r === "choice") s += ` = ${[...n.selectedOptions].map((o) => clean(o.text)).join(", ")} of ${[...n.options].map((o) => clean(o.text)).join("|")}`;
      if (r === "checkbox" || r === "radio") s += n.checked ? " on" : " off";
      for (const a of ["aria-pressed", "aria-expanded", "aria-selected", "aria-checked", "aria-current", "aria-invalid"]) if (n.hasAttribute(a)) s += ` ${a.slice(5)}=${n.getAttribute(a)}`;
      if (off(n)) s += " disabled"; else if (n === active) s += " FOCUS"; // a button that goes off loses the focus some time later
      if (controls++ < 60) { const q = n.getBoundingClientRect(), x = q.left + q.width / 2, y = q.top + q.height / 2, top = q.width && x > 0 && y > 0 && x < win.innerWidth && y < win.innerHeight && n.getRootNode().elementFromPoint(x, y); if (q.width < 4 || q.height < 4) s += " TOO SMALL to hit"; else if (top && !n.contains(top) && !top.contains(n) && !top.closest?.("label")) s += " BEHIND something else"; }
      const c = win.getComputedStyle(n); lines.push(s); looks.push(`${c.color} ${c.fontWeight} ${c.backgroundColor} ${c.textDecorationLine}`); return;
    }
    if (t === "img") { cut(); lines.push(`picture "${n.alt}"`); looks.push(""); return; }
    const alone = !win.getComputedStyle(n).display.startsWith("inline") || t === "br"; if (alone) cut();
    if (n instanceof win.SVGElement && n.getAttributeNames().length && t !== "svg") line += ` <${t} ${n.getAttributeNames().filter((a) => a !== "class" && a !== "id").map((a) => n.getAttribute(a)).join(" ")}>`;
    for (const k of kids(n)) walk(k);
    if (alone) cut();
  };
  walk(doc.body); cut();
  // A very large page: the first 600 lines, and of the rest only whether it is the same
  if (lines.length > 600) { let h = 0; const t = doc.body.textContent; for (let i = 0; i < t.length; i++) h = (h * 31 + t.charCodeAt(i)) | 0; lines.push("… more, " + (h >>> 0)), looks.push(""); }
  lines.unshift(`${doc.title} ${win.location.search}${window.anyIds ? win.location.hash.replace(/\b[a-z0-9]{8,}\b/g, "#") : win.location.hash}`); looks.unshift("");
  return { lines, looks };
}

/** React keeps the handlers of an element in a property of its own. */
const fromReact = (n) => { for (const k in n) if (k.startsWith("__reactProps$")) return new Set(Object.keys(n[k]).filter((x) => /^on[A-Z]/.test(x)).map((x) => x.slice(2).toLowerCase())); };
/** What can be done here now: [what, name, number, element] */
export function acts(win, tab) {
  labels = new WeakMap();
  const all = [], count = new Map(), doc = win.document, modal = doc.querySelector("dialog:modal");
  const walk = (n) => {
    if (all.length > 300 || n.nodeType !== 1 || /^(script|style|template)$/.test(n.localName)) return;
    if (n.localName !== "slot" && !shown(n)) return;
    // The element of a whole React app listens to everything: that is no button
    const r = role(n), on = tab.seen.get(n)?.size > 20 ? undefined : tab.seen.get(n) ?? fromReact(n), is = (what) => { const k = `${what} ${name(n).slice(0, 60)}`, i = count.get(k) ?? 0; count.set(k, i + 1); all.push({ what, name: name(n).slice(0, 60), nth: i, el: n }); };
    if (!off(n) && (!modal || modal.contains(n))) {
      if (r === "field" && !n.readOnly) is("type"); else if (r === "choice") is("choose"); else if (r === "slider") is("type"); else if (r || on?.has("click") || on?.has("dblclick")) is(on?.has("dblclick") && !on.has("click") && !r ? "dblclick" : "click");
      if (on?.has("pointerdown") || on?.has("mousedown") || n.draggable === true && n.localName !== "a" && n.localName !== "img") is("drag");
    }
    for (const k of kids(n)) walk(k);
  };
  walk(doc.body); return all;
}
