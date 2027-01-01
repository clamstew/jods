// a page of components from a server; they are defined in any order, at any time; somebody types first
import { html as H0, render as R0 } from "jods-src/html/runtime"; import { html as HY } from "jods-src/html/hydrate"; import { JodsElement, define } from "jods-src/element/index"; import { store } from "jods-src/index"; import { rng } from "./gen.js";
const wait = (ms) => new Promise((r) => setTimeout(r, ms)); let uid = 0; const S = (...a) => { a.raw = a; return a; };
const comps = (r0, n, H, s, cfg) => { // the same components with names of their own
  const t = (x) => `${x}-${n}`, C = {}, T = {}; const tag = (x, a = "") => `<${t(x)}${a}`, end = (x) => `></${t(x)}>`;
  T.leaf = S("<b class=\"", "\">", "</b>", ""); T.item = S("<label>", ": <input value=", "></label>", "", ""); T.sub = S(tag("leaf", " .row="), " k=\"", `"${end("leaf")}`); T.li = S("<li key=", ">" + tag("item", " .row="), `${end("item")}</li>`);
  T.box = S("<header>", "</header><slot></slot>"); T.app = S("<h1>", "</h1><ul>", "</ul>", "", "<p>", "</p>"); T.appBox = S(tag("box", " title2=\""), "\"><i>in ", `</i></${t("box")}>`); T.row2 = S("<tr><td>", "</td></tr>"); T.tab = S("<table>", "</table>");
  C.leaf = { props: { row: null, k: 0 }, render: ({ row, k }) => H(T.leaf, row ? "r" + row.id : "", k, s.flag ? H(S.flag ||= S("<u>flag</u>")) : null) };
  C.item = { props: { row: null }, render: ({ row }) => H(T.item, row?.name, row?.name, row?.tags.map((x) => H(S.tag ||= S("<em key=", ">", "</em>"), x, x)), cfg.sub ? H(T.sub, row, row?.id) : null) };
  C.box = { props: { title2: "" }, shadow: cfg.shadow, render: ({ title2 }) => H(T.box, title2 + s.n) };
  C.app = { props: {}, render: () => H(T.app, s.title, s.rows.map((x) => H(T.li, x.id, x)), cfg.box ? H(T.appBox, s.title, ...(cfg.shadow ? [s.n] : [])) : s.flag && "text", cfg.table ? H(T.tab, s.rows.map((x) => H(T.row2, x.name))) : s.n) };
  if (!cfg.shadow) { C.box.render = ({ title2 }) => H(S.nb ||= S("<header>", "</header>"), title2 + s.n); T.appBox = S(tag("box", " title2=\""), `"${end("box")}`); }
  return { C, def: (k) => { const c = C[k]; define(t(k), class extends JodsElement { static props = c.props; static shadow = c.shadow ? { mode: "open", serializable: true } : undefined; render(el) { return c.render(el); } }); }, tag: t("app") };
};
const data = (r) => ({ title: r.pick(["Title", "a b", "", "1 < 2"]), n: r.int(3), flag: r.chance(.5), rows: Array.from({ length: r.int(4) }, (_, i) => ({ id: i + 1, name: r.pick(["Ann", "Bob", "", "x & y", " sp "]), tags: ["p", "q", "r"].filter(() => r.chance(.4)) })) });
const see = (n) => [...n.childNodes].map((c) => c.nodeType === 3 ? c.data : c.nodeType === 1 ? `<${c.localName.replace(/-\d+$/, "")}${["class", "value", "k"].map((a) => c.hasAttribute(a) ? " " + a + "=" + c.getAttribute(a) : "").join("")}${c.localName === "input" ? " v=" + c.value : ""}>${c.shadowRoot ? "{" + see(c.shadowRoot) + "}" : ""}${see(c)}</>` : "<!>").join("");
const deepAll = (n) => [...n.querySelectorAll("*")].flatMap((e) => [e, ...(e.shadowRoot ? deepAll(e.shadowRoot) : [])]);
async function run8(seed) {
  const r = rng(seed), cfg = { shadow: r.chance(.5), sub: r.chance(.6), box: r.chance(.6), table: r.chance(.4) }, d = data(r), errs = [], ce = console.error; console.error = (e) => errs.push(String(e?.stack || e).slice(0, 400)); const boxes = []; const B = () => { const b = document.createElement("div"); document.body.append(b); boxes.push(b); return b; };
  try {
    const sv = comps(r, ++uid, H0, store(structuredClone(d)), cfg); ["leaf", "item", "box", "app"].forEach(sv.def); const a = B(); a.innerHTML = `<${sv.tag}></${sv.tag}>`; await wait(0);
    let code = a.getHTML({ serializableShadowRoots: true }); const n = ++uid; code = code.replaceAll(`-${n - 1}`, `-${n}`); const c = B(); c.setHTMLUnsafe(code);
    const same = r.chance(.6), d2 = same ? d : { ...data(r) }, s = store(structuredClone(d2)), cl = comps(r, n, HY, s, cfg);
    const els = deepAll(c), typed = new Map(); for (const e of els) if (e.localName === "input" && r.chance(.4)) { e.value = "typed"; typed.set(e, e.value); } const foc = r.chance(.5) && els.find((e) => e.localName === "input"); foc && foc.focus();
    const order = ["leaf", "item", "box", "app"].sort(() => r() - .5); const gaps = []; for (const k of order) { cl.def(k); const g = order.slice(order.indexOf(k)).includes("app") && k !== "app" && same ? 0 : r.int(3); gaps.push(k + g); if (g === 1) await null; else if (g === 2) await wait(0); } await wait(0); await wait(0);
    const fr = comps(r, ++uid, H0, s, cfg); ["leaf", "item", "box", "app"].forEach(fr.def); const f = B(); f.innerHTML = `<${fr.tag}></${fr.tag}>`; await wait(0);
    const info = { seed, cfg, same, gaps: gaps.join(" ") };
    if (errs.length) return { ...info, why: errs[0] };
    const strip = (x) => x.replace(/ v=[^>]*/g, "").replace(/<tbody>((?:<tr>.*?<\/><\/>)*)<\/>/g, "$1"); const x = see(c), y = see(f); if (strip(x) !== strip(y)) { let j = 0; while (x[j] === y[j]) j++; return { ...info, why: "page", a: x.slice(Math.max(0, j - 80), j + 80), b: y.slice(Math.max(0, j - 80), j + 80), code: code.slice(0, 400) }; }
    if (same && !(cfg.table && code.includes("<table>") && 0)) { const now = new Set(deepAll(c)), gone = els.filter((e) => !now.has(e)); if (gone.length) return { ...info, why: `${gone.length} of ${els.length} are new, first ${gone[0].outerHTML.slice(0, 100)}`, code: code.slice(0, 600) }; for (const [e, v] of typed) if (e.value !== v) return { ...info, why: "typed text is gone" }; if (foc && document.activeElement !== foc) return { ...info, why: "focus" }; }
    for (let i = 0; i < 3; i++) { const q = r.int(6); if (q === 0) s.title += "!"; else if (q === 1) s.flag = !s.flag; else if (q === 2) s.rows.push({ id: 9 + i, name: "new", tags: ["z"] }); else if (q === 3) s.rows.reverse(); else if (q === 4 && s.rows[0]) s.rows[0].name += "x"; else s.n++; await wait(0); if (strip(see(c)) !== strip(see(f))) return { ...info, why: "later " + i + " " + q, a: see(c).slice(0, 600), b: see(f).slice(0, 600) }; }
    return null;
  } finally { console.error = ce; for (const b of boxes) b.remove(); }
}
window.many8 = async (from, n) => { const bad = []; const end = performance.now() + 20000; let q = from; for (; q < from + n && bad.length < 5 && performance.now() < end; q++) { let x; try { x = await run8(q); } catch (e) { x = { seed: q, threw: e.stack.slice(0, 400) }; } if (x) bad.push(x); } return { programs: q - from, bad }; };
