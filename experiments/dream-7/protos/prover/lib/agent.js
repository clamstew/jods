// Runs in the page before the app. It only looks: what the page shows, what can be used, and with the hook in jods what is in the stores.
(() => {
  if (window.__c) return;
  const C = (window.__c = { full: false, loaded: false });
  addEventListener("load", () => (C.loaded = true));
  const start = window.name.startsWith("check:") ? JSON.parse(window.name.slice(6), (k, v) => (v === "\u0001inf" ? Infinity : v === "\u0001nan" ? NaN : v)) : { now: Date.now() }, inject = start.inject;
  // ---- a clock that stands still until somebody lets time pass
  const RealDate = Date, t0 = start.now; let now = start.now, last = 0, frame = 0; const timers = new Map();
  window.Date = new Proxy(RealDate, { construct: (T, a, N) => Reflect.construct(T, a.length ? a : [now], N), apply: () => new RealDate(now).toString(), get: (T, k) => (k === "now" ? () => now : Reflect.get(T, k)) }); window.name = "check:" + JSON.stringify({ now });
  performance.now = () => now - t0 + 1;
  const add = (f, ms, args, every) => { timers.set(++last, { f: typeof f === "function" ? f : () => (0, eval)(f), args, at: now + Math.max(every ? 4 : 0, +ms || 0), every: every && Math.max(4, +ms || 0), n: last }); return last; };
  window.setTimeout = (f, ms, ...a) => add(f, ms, a); window.setInterval = (f, ms, ...a) => add(f, ms, a, true); window.clearTimeout = window.clearInterval = (n) => void timers.delete(n);
  window.requestAnimationFrame = (f) => { frame ||= now + 16; return add((...a) => { frame = 0; f(now - t0); }, frame - now, []); }; window.cancelAnimationFrame = window.clearTimeout; window.requestIdleCallback = (f) => add(() => f({ didTimeout: false, timeRemaining: () => 10 }), 1, []); window.cancelIdleCallback = window.clearTimeout;
  const channel = new MessageChannel(), waiting = []; channel.port1.onmessage = () => waiting.shift()?.(); const turn = () => new Promise((r) => { waiting.push(r); channel.port2.postMessage(0); });
  let flying = 0; const follow = (p) => { flying++; const end = () => void flying--; p.then(end, end); return p; }, realFetch = window.fetch; window.fetch = (...a) => follow(realFetch(...a)); for (const k of ["json", "text", "blob", "arrayBuffer"]) { const f = Response.prototype[k]; Response.prototype[k] = function () { return follow(f.call(this)); }; }
  C.settle = async (held = 0) => { const real = RealDate.now(); for (let i = 0; i < 3 || (flying > held && RealDate.now() - real < 1500); i++) await turn(); };
  C.run = async (held, ms) => { const end = now + ms; for (let i = 0; i < 20000; i++) { let t; for (const x of timers.values()) if (x.at <= end && (!t || x.at < t.at || (x.at === t.at && x.n < t.n))) t = x; if (!t) break; now = Math.max(now, t.at); if (t.every) t.at = now + t.every; else timers.delete(t.n); try { t.f.apply(window, t.args); } catch (e) { reportError(e); } await null; await null; if (i % 8 === 7) await turn(); } now = end; window.name = "check:" + JSON.stringify({ now }); await C.settle(held); };
  // The computer slept: every timer that was due rings once
  C.jump = async (held, ms) => { now += ms; for (const t of [...timers.values()].filter((t) => t.at <= now).sort((a, b) => a.at - b.at)) { if (t.every) t.at = now + t.every; else timers.delete(t.n); try { t.f.apply(window, t.args); } catch (e) { reportError(e); } await turn(); } window.name = "check:" + JSON.stringify({ now }); await C.settle(held); };
  // The same each time, but not the same in two tabs or after a reload.
  let seed = Date.now() % 2147483648;
  const random = () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  Math.random = random;
  crypto.randomUUID = () => "xxxxxxxx-xxxx-4xxx-8xxx-xxxxxxxxxxxx".replace(/x/g, () => Math.floor(random() * 16).toString(16));
  const set = Storage.prototype.setItem;
  Storage.prototype.setItem = function (k, v) { if (C.full) throw new DOMException("The storage is full (check-app)", "QuotaExceededError"); return set.call(this, k, v); };

  // ---- the hook of jods: a list of stores, histories and what is saved
  const list = [], hist = [], saved = [];
  const isStore = (x) => list.some((e) => e.s === x);
  const copy = (v, deep = 0) => {
    if (typeof v === "function" || typeof v === "symbol") return undefined;
    if (!v || typeof v !== "object") return v;
    if (deep > 20 || (v.nodeType && v.ownerDocument)) return "[…]";
    if (v instanceof Date) return +v;
    if (Array.isArray(v)) return v.map((x) => copy(x, deep + 1));
    const out = {}; for (const k of Object.keys(v)) { const x = copy(v[k], deep + 1); if (x !== undefined) out[k] = x; } return out;
  };
  let own = false, n = -1;
  window.__jods = {
    start(initial) {
      own = /instance_members_initializer|\bnew /.test(new Error().stack.split("\n").slice(3).join("\n")) || C.loaded;
      if (own) return; n++;
      const data = inject?.stores[n]; if (!data) return;
      const out = Object.defineProperties({}, Object.getOwnPropertyDescriptors(initial));
      for (const k in data) if (typeof initial[k] !== "function" && !Object.getOwnPropertyDescriptor(initial, k)?.get) out[k] = data[k];
      return out;
    },
    store(s) { list.push({ s, own, n }); },
    history(h, s) { const i = hist.push({ h, s }) - 1, was = inject?.hist[i]; if (was) { h.ents = was.ents.map((state) => ({ state, timestamp: 0 })); h.idx = was.idx; } },
    persist(s, key) { saved.push({ s, key }); },
  };
  const ownStores = () => { const out = [], seen = {}; for (const el of all(document)) if (el.localName.includes("-")) { const nth = (seen[el.localName] = (seen[el.localName] ?? -1) + 1); for (const k of Object.keys(el)) { const v = el[k]; if (v && typeof v === "object" && isStore(v)) out.push({ tag: el.localName, nth, key: k, data: copy(v) }); } } return out; };
  C.stores = () => ({ hooked: list.length > 0, stores: list.filter((e) => !e.own).map((e) => copy(e.s)), own: ownStores(), saved: Object.fromEntries(saved.map(({ s, key }) => [key, copy(s)])), hist: hist.map(({ h, s }) => ({ ents: h.ents.map((e) => e.state), idx: h.idx, now: copy(s) })) });
  C.undo = (i) => hist[i].h.undo(); C.redo = (i) => hist[i].h.redo();
  C.putOwn = (wanted) => { const seen = {}; for (const el of all(document)) if (el.localName.includes("-")) { const nth = (seen[el.localName] = (seen[el.localName] ?? -1) + 1); for (const w of wanted) if (w.tag === el.localName && w.nth === nth && el[w.key]) for (const k in w.data) if (typeof el[w.key][k] !== "function") try { el[w.key][k] = w.data[k]; } catch {} } };

  // ---- what a person sees
  const all = function* (root) { for (const el of root.querySelectorAll("*")) { yield el; if (el.shadowRoot) yield* all(el.shadowRoot); } };
  const flat = (t) => (t ?? "").replace(/\s+/g, " ").trim();
  const plain = (t) => t.replace(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/g, "#");
  const seen = (el) => el.getClientRects().length > 0 && getComputedStyle(el).visibility !== "hidden";
  const textOf = (el) => flat(el.innerText ?? el.textContent);
  const nameOf = (el) => flat(el.getAttribute("aria-label") || (el.getAttribute("aria-labelledby") || "").split(" ").map((id) => id && el.getRootNode().getElementById?.(id)?.textContent).filter(Boolean).join(" ") || [...(el.labels ?? [])].map((l) => { const c = l.cloneNode(true); c.querySelectorAll("input,select,textarea,button").forEach((x) => x.remove()); return c.textContent; }).join(" ") || (/^(input|textarea|select)$/.test(el.localName) ? (/^(submit|button|reset)$/.test(el.type) ? el.value : "") : textOf(el)) || el.querySelector?.("img[alt],svg title")?.getAttribute("alt") || el.querySelector?.("svg title")?.textContent || el.title || el.placeholder || "");
  const ROW = "li,tbody tr,[role=listitem],[role=row],[role=option]";
  const rowEls = () => [...all(document)].filter((el) => el.matches(ROW) && seen(el) && !el.querySelector(ROW));
  const fieldsIn = (el) => [...all(el)].filter((x) => /^(input|textarea|select)$/.test(x.localName));
  const labelOf = (el) => flat(fieldsIn(el).find((x) => /^(text|search|textarea)$/.test(x.type) && x.value)?.value ?? textOf(el)).slice(0, 40);
  const rowText = (el) => { const out = []; for (const l of lines(el)) if (!/^<(?!field|check)/.test(l.s)) out.push(l.s); return out.join(" | "); };
  const typed = new WeakMap(); C.typed = typed;
  const isTyped = (el) => typed.has(el) && typed.get(el) === (/checkbox|radio/.test(el.type) ? el.checked : el.value);
  addEventListener("input", (e) => { const el = e.composedPath()[0]; if (el.localName) typed.set(el, /checkbox|radio/.test(el.type) ? el.checked : el.value); }, true);
  const lines = (root) => {
    const out = [];
    const walk = (node) => {
      if (node.nodeType === 3) { const t = flat(node.data); if (t) { const last = out.at(-1); if (last?.text && last.parent === node.parentNode) { last.s += " " + t; last.h = `the text "${last.s}"`; } else out.push({ s: t, h: `the text "${t}"`, text: 1, parent: node.parentNode }); } return; }
      if (node.nodeType !== 1 || /^(script|style|template|noscript|link|meta)$/.test(node.localName)) return;
      const tag = node.localName, field = /^(input|textarea|select)$/.test(tag);
      const attrs = [...node.attributes].filter((a) => !/^(value|checked|style|disabled|selected|open|placeholder)$/.test(a.name)).map((a) => plain(`${a.name}=${a.value}`)).sort().join(" ");
      if (field) {
        const check = /checkbox|radio/.test(node.type), is = check ? node.checked : node.value, name = nameOf(node), bare = `field "${name}"${node.disabled ? " disabled" : ""}`;
        out.push({ s: `${bare} = ${JSON.stringify(is)} ${attrs}`, h: check ? `"${name}" ${is ? "is" : "is not"} checked${node.disabled ? " (disabled)" : ""}` : `field "${name}" has "${is}"${node.disabled ? " (disabled)" : ""}`, typed: isTyped(node), bare: bare + attrs });
        return;
      }
      if (tag === "br") return;
      out.push({ s: `<${tag} ${attrs}${node.disabled ? " disabled" : ""}${node.open ? " open" : ""}>`, h: tag === "button" ? `the button "${nameOf(node)}"${node.disabled ? " is disabled" : " can be used"}` : `<${tag}${attrs ? " " + attrs : ""}>`, tag });
      for (const c of (node.shadowRoot ?? node).childNodes) walk(c);
      out.push({ s: `</${tag}>`, h: `the end of <${tag}>` });
    };
    for (const c of root.childNodes) walk(c);
    for (const l of out) delete l.parent;
    return out;
  };
  const deepFocus = () => { let el = document.activeElement; while (el?.shadowRoot?.activeElement) el = el.shadowRoot.activeElement; return el; };
  const SEL = "button,input,textarea,select,a[href],summary,[role=button],[role=checkbox],[role=switch],[role=menuitem],[role=tab],[contenteditable='']";
  const kindOf = (el) => (el.matches("input[type=checkbox],[role=checkbox],[role=switch]") ? "check" : el.matches("input[type=radio]") ? "radio" : el.localName === "select" ? "select" : el.matches("input[type=submit],input[type=button],input[type=reset],button,[role=button],summary,[role=menuitem],[role=tab]") ? "button" : el.localName === "a" ? "link" : "field");
  const controls = () => {
    const rows = rowEls(), forms = [...document.forms], count = {}, out = [];
    for (const el of all(document)) {
      if (!el.matches(SEL) || !seen(el) || /^(hidden|file|image)$/.test(el.type)) continue;
      const kind = kindOf(el), name = nameOf(el), id = kind + ":" + name, nth = (count[id] = (count[id] ?? -1) + 1), row = rows.findIndex((r) => r.contains(el) || (el.getRootNode().host && r.contains(el.getRootNode().host)));
      out.push({ el, kind, name, nth, row, rowLabel: row < 0 ? "" : labelOf(rows[row]), type: el.type ?? "", disabled: !!el.disabled || el.getAttribute("aria-disabled") === "true" || !!el.readOnly, value: el.value, checked: el.checked, form: el.form ? forms.indexOf(el.form) : -1, min: el.min, max: el.max, options: kind === "select" ? [...el.options].filter((o) => !o.disabled).map((o) => o.value) : undefined });
    }
    return out;
  };
  const bare = ({ el, ...c }) => c;
  C.controls = () => controls().map(bare);
  const find = (w) => controls().find((c) => c.kind === w.kind && c.name === w.name && c.nth === w.nth);
  C.at = (w) => { const c = find(w); if (!c) return null; c.el.scrollIntoView({ block: "center" }); const b = c.el.getBoundingClientRect(), x = b.x + Math.min(b.width / 2, 200), y = b.y + b.height / 2, hit = document.elementFromPoint(x, y); return { ...bare(c), x, y, covered: !(hit && (hit === c.el || c.el.contains(hit) || hit.contains(c.el) || hit.shadowRoot || c.el.labels?.[0]?.contains(hit))) }; };
  C.choose = (w, value) => { const { el } = find(w); el.focus(); const p = Object.getPrototypeOf(el); Object.getOwnPropertyDescriptor(p, "value").set.call(el, value); el.dispatchEvent(new Event("input", { bubbles: true, composed: true })); el.dispatchEvent(new Event("change", { bubbles: true })); };
  C.focus = () => { const el = deepFocus(); if (!el || el === document.body || el === document.documentElement) return null; const c = controls().find((c) => c.el === el); C.focused = el; let sel = null; try { sel = [el.selectionStart, el.selectionEnd]; } catch {} return { ...(c ? bare(c) : { kind: "other", name: el.localName, nth: 0, row: -1, rowLabel: "" }), value: el.value, sel }; };
  C.sameFocus = () => { const el = C.focused; return { same: deepFocus() === el, there: el?.isConnected, disabled: el?.disabled }; };
  C.caret = (at) => { const el = deepFocus(); try { el.setSelectionRange(at, at); return el.selectionStart === at; } catch { return false; } };
  // What the field shows after each letter, when the app had time to draw.
  C.watch = () => { C.letters = []; const el = (C.focused = deepFocus()); C.off?.(); const on = () => { const c = new MessageChannel(); let n = 0; c.port1.onmessage = () => (++n < 3 ? c.port2.postMessage(0) : C.letters.push({ value: el.value, same: deepFocus() === el, disabled: el.disabled })); c.port2.postMessage(0); }; addEventListener("input", on, true); C.off = () => removeEventListener("input", on, true); };
  C.see = () => {
    const l = lines(document.body), junk = [];
    for (const x of l) if (x.text ? /\b(undefined|NaN)\b|\[object \w+\]|Invalid Date/.test(x.s) : x.typed === false && /= "(undefined|NaN|null|\[object \w+\])"/.test(x.s)) junk.push(x.h);
    const rows = rowEls().map((el) => ({ label: labelOf(el), text: rowText(el), list: el.parentElement?.localName === "item-row" ? 0 : [...document.querySelectorAll("ul,ol,tbody,[role=list],[role=listbox],[role=grid]")].indexOf(el.closest("ul,ol,tbody,[role=list],[role=listbox],[role=grid]")) }));
    const s = C.stores(), bad = [];
    const look = (v, path) => { if (Number.isNaN(v)) bad.push({ rule: "nan", say: `${path} is NaN` }); if (v && typeof v === "object") { if (Array.isArray(v) && v.length > 1 && v.every((x) => x && typeof x === "object" && "id" in x)) { const ids = v.map((x) => x.id), twice = ids.find((id, i) => ids.indexOf(id) !== i); if (twice !== undefined) bad.push({ rule: "same id twice", say: `${path} has two entries with the id ${JSON.stringify(twice)}` }); } for (const k in v) look(v[k], path ? (Array.isArray(v) ? `${path}[${k}]` : `${path}.${k}`) : k); } };
    s.stores.forEach((d) => look(d, ""));
    if (document.querySelector("x-injected")) junk.push("HTML from a text field became part of the page");
    return { lines: l, rows, junk, bad, storage: JSON.stringify(Object.entries(localStorage).sort()), ...s, now: Date.now() };
  };
  C.a11y = () => controls().filter((c) => !c.name).map((c) => (c.kind === "field" || c.kind === "select" || c.kind === "check" || c.kind === "radio" ? `a field has no name for a screen reader: ${c.el.outerHTML.slice(0, 90)}` : `a ${c.kind} has no text for a screen reader: ${c.el.outerHTML.slice(0, 90)}`)).concat([...document.images].filter((i) => !i.hasAttribute("alt")).map((i) => "an image has no alt: " + i.outerHTML.slice(0, 80)));
})();
