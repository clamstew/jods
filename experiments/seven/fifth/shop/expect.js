// Plain expectations. Knows nothing of jods. Runs in the page and in Node.
const cents = n => Math.round((Number(n) || 0) * 100);
export const lineNet = l => Math.round((Number(l.qty) || 0) * cents(l.price) * (1 - (Number(l.discount) || 0) / 100));
export function totals(doc) {
  const by = new Map(); let net = 0;
  for (const l of doc.lines) { net += lineNet(l); by.set(l.tax, (by.get(l.tax) || 0) + lineNet(l)); }
  const taxes = [...by].filter(([r]) => +r).sort((a, b) => a[0] - b[0]).map(([rate, n]) => ({ rate: +rate, amount: Math.round((n * rate) / 100) / 100 }));
  const tax = taxes.reduce((s, t) => s + cents(t.amount), 0);
  return { net: net / 100, taxes, tax: tax / 100, gross: (net + tax) / 100 };
}
export const parse = hash => { const [path, query = ""] = hash.replace(/^#\/?/, "").split("?"); const [page = "", id = ""] = path.split("/"); return { page, id, query: Object.fromEntries(new URLSearchParams(query)) }; };
const cmp = (a, b) => (a > b ? 1 : a < b ? -1 : 0);
export function rowsOf(list, q, loc, per, text, all) {
  const k = q.trim().toLowerCase();
  let rows = list.filter(r => !k || text(r).toLowerCase().includes(k));
  const { sort, dir = "1", page = "0" } = loc.query;
  if (sort) rows = rows.map((r, i) => [r, i]).sort((x, y) => cmp(x[0][sort], y[0][sort]) * dir || x[1] - y[1]).map(x => x[0]);
  const pages = all ? 1 : Math.max(1, Math.ceil(rows.length / per));
  const at = Math.min(Number(page) || 0, pages - 1);
  return { all: rows, pages, at, rows: all ? rows : rows.slice(at * per, (at + 1) * per) };
}
export const custRows = M => rowsOf(M.shop.customers, M.view.customers.q, M.loc, M.settings.perPage, c => `${c.name} ${c.email} ${c.city}`);
export const prodRows = M => rowsOf(M.shop.products, M.view.products.q, M.loc, M.settings.perPage, c => c.name, M.loc.query.all === "1");
export const docRows = M => { const { kind, status } = M.loc.query; const q = M.view.docs.q.toLowerCase(); const who = id => M.shop.customers.find(c => c.id === id)?.name ?? "";
  return M.shop.docs.filter(d => (!kind || d.kind === kind) && (!status || d.status === status) && (!q || `${d.number} ${who(d.customerId)} ${d.note}`.toLowerCase().includes(q))); };
export const fresh = () => ({ name: "", email: "", city: "", since: "", status: "lead", tags: [], news: false, limit: 0, contact: "email", note: "", file: "" });
export const errorsOf = c => ({ name: c.name.trim() ? "" : "required", email: !c.email || /^\S+@\S+\.\S+$/.test(c.email) ? "" : "wrong", limit: c.limit >= 0 && c.limit !== "" ? "" : "wrong" });

export function expected(M, texts) {
  const { shop, settings, loc } = M, lang = M.locale;
  const t = key => key.split(".").reduce((o, k) => o?.[k], texts[lang]) ?? key.split(".").reduce((o, k) => o?.[k], texts.en) ?? key;
  const money = n => new Intl.NumberFormat(lang, { style: "currency", currency: settings.currency }).format(n);
  const n = (key, count) => t(key)[new Intl.PluralRules(lang).select(count)].replace("{count}", count);
  const who = id => shop.customers.find(c => c.id === id)?.name;
  const out = { nav: loc.page in { customers: 1, products: 1, docs: 1, board: 1, desk: 1, settings: 1 } || loc.page === "" ? t(`nav.${loc.page || "home"}`) : "", undo: [M.hist[0] > 0, M.hist[0] < M.hist[1], `${M.hist[0]} / ${M.hist[1]}`], lang: settings.locale, theme: settings.theme };
  const head = f => t(`field.${f}`) + (loc.query.sort === f ? ((loc.query.dir ?? "1") === "1" ? " ▲" : " ▼") : "");
  if (loc.page === "customers" && !loc.id) {
    const { all, rows, pages, at } = custRows(M), sel = M.view.customers.selected;
    Object.assign(out, { q: M.view.customers.q, count: n("rows", all.length), heads: ["name", "email", "city", "since", "status"].map(head),
      all: [all.length > 0 && all.every(c => sel.includes(c.id)), sel.length > 0 && sel.length < all.length],
      rows: rows.map(c => [c.id, sel.includes(c.id), sel.includes(c.id) ? "picked" : "", c.name, c.email, c.city, c.since ? new Intl.DateTimeFormat(lang, { timeZone: "UTC" }).format(new Date(c.since)) : "", t(`status.${c.status}`)]),
      pages: [pages, at + 1], bulk: sel.length ? n("picked", sel.length) : null, empty: all.length ? null : t("empty") });
  } else if (loc.page === "customers") {
    const own = loc.id === "new" ? fresh() : shop.customers.find(c => c.id === loc.id), c = M.drafts.customers[loc.id] ?? own;
    if (!c) out.empty = t("missing");
    else { const e = errorsOf(c); Object.assign(out, { title: c.name ? c.name.replace(/\s+/g, " ").trim() : t("act.add"), f: ["name", "email", "city", "since", "limit"].map(k => String(c[k])), status: c.status, tags: settings.tags.map(x => c.tags.includes(x)), tagNames: settings.tags, news: c.news, contact: ["email", "phone", "post"].map(w => c.contact === w), note: c.note, file: c.file,
      invalid: [!!e.name, !!e.email, !!e.limit], errors: M.tried ? [e.name, e.email, e.limit].filter(Boolean).map(t) : [], cancel: !M.drafts.customers[loc.id],
      papers: loc.id === "new" ? null : shop.docs.filter(d => d.customerId === loc.id).map(d => `${t(`kind.${d.kind}`)} ${d.number} ${money(totals(d).gross)}`) }); }
  } else if (loc.page === "products") {
    const { all, rows, pages, at } = prodRows(M), sel = M.view.products.selected;
    Object.assign(out, { q: M.view.products.q, count: n("rows", all.length), heads: ["name", "price", "tax", "group"].map(head), pages: [pages, at + 1], sum: String(shop.products.reduce((s, p) => s + p.stock, 0)), bulk: sel.length ? n("picked", sel.length) : null,
      rows: rows.map(p => [p.id, sel.includes(p.id), p.name, String(p.price), String(p.tax), p.group, p.active, p.stock <= 0, String(p.stock), money(p.price)]) });
  } else if (loc.page === "docs" && !loc.id) {
    const rows = docRows(M), sel = M.view.docs.selected;
    Object.assign(out, { q: M.view.docs.q, tab: ["all", "quote", "invoice"].map(k => (loc.query.kind || "all") === k), empty: rows.length ? null : t("empty"),
      rows: rows.map(d => [d.id, sel.includes(d.id), `${t(`kind.${d.kind}`)} ${d.number}`, who(d.customerId) ?? "-", t(`status.${d.status}`), money(totals(d).gross), d.rush]) });
  } else if (loc.page === "docs") {
    const d = shop.docs.find(x => x.id === loc.id);
    if (!d) out.empty = t("missing");
    else { const s = totals(d); Object.assign(out, { title: `${t(`kind.${d.kind}`)} ${d.number}`, tone: `head ${d.status}`, customer: shop.customers.some(c => c.id === d.customerId) ? d.customerId : "", customers: ["-", ...shop.customers.map(c => c.name)], date: d.date, status: ["draft", "sent", "paid"].map(x => d.status === x), tags: settings.tags.map(x => d.tags.includes(x)), rush: d.rush, note: d.note,
      lines: d.lines.map((l, i) => { const prods = shop.products.filter(p => p.active || p.id === l.productId); return [l.id, String(i + 1), prods.some(p => p.id === l.productId) ? l.productId : "", prods.map(p => p.name).join("|"), l.text, String(l.qty), String(l.price), String(l.tax), String(l.discount), money(lineNet(l) / 100), i === 0, i === d.lines.length - 1]; }),
      sums: [money(s.net), ...s.taxes.flatMap(x => [`${x.rate}%`, money(x.amount)]), money(s.gross)], toInvoice: d.kind === "quote" }); }
  } else if (loc.page === "board") {
    out.sections = shop.board.map((s, i) => [s.id, s.name, String(s.cards.length), s.open ? s.cards.map(c => [c.id, c.text, c.done, `${c.subs.filter(x => x.done).length}/${c.subs.length}`, !shop.board[i + 1], c.subs.map(u => [u.id, u.done, u.text])]) : s.cards.map(c => c.text).join(", ").replace(/\s+/g, " ").trim()]);
  } else if (loc.page === "desk") {
    const k = shop.desk, E = Object.entries(k.budget), most = Math.max(1, ...E.flatMap(([, b]) => [b.plan, b.real])), d = shop.docs[0];
    Object.assign(out, { panels: k.order, swaps: k.order.length - 1, chart: E.map(([name, b], i) => [`translate(${i * 30} 0)`, `${(b.plan / most) * 70}`, `${(b.real / most) * 70}`, b.real > b.plan ? "red" : "green", b.hint || null, "http://www.w3.org/2000/svg"]), budget: E.map(([name, b]) => [name, name, String(b.plan), String(b.real), b.hint ?? null]),
      grid: k.grid.map(r => [...r.map(String), `=${r.reduce((a, b) => a + b, 0)}`]), flags: k.flags.map((f, i) => `${i + 1} ${f}`), notes: Object.entries(k.notes).flatMap(([w, l]) => [`${w} ${l.length}`, ...l.map(n => `${n.id}:${n.text}`)]),
      plan: k.plan && k.plan.steps.map(s => `${s.text} ${s.after ? `after ${k.plan.steps.find(x => x.id === s.after)?.text ?? "?"}` : ""}after`), print: d ? [String(d.number), ...d.lines.map(l => `${l.text}|${l.qty}`), money(totals(d).gross)] : M.printOld });
  } else if (loc.page === "settings") {
    Object.assign(out, { form: [settings.company.name, settings.company.vat, String(settings.perPage), settings.currency, settings.showNet], themes: ["light", "dark"].map(x => settings.theme === x), tags: settings.tags, transfer: M.transfer });
  } else {
    Object.assign(out, { hello: t("hello").replace("{name}", settings.company.name).trim(), owed: `${t("owed")}: ${money(shop.docs.reduce((s, d) => s + (d.kind === "invoice" && d.status === "sent" ? totals(d).gross : 0), 0))}`, counts: ["customers", "products", "docs"].map(p => `${t(`nav.${p}`)}: ${shop[p].length}`),
      latest: shop.docs.map((d, i) => [d, i]).sort((a, b) => b[0].number - a[0].number || a[1] - b[1]).slice(0, 4).map(([d]) => `${d.number} ${who(d.customerId) ?? ""}`.trim()), comment: M.drafts.comment });
  }
  return out;
}
export function extract() {
  const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)], tx = e => e?.textContent.replace(/\s+/g, " ").trim(), main = $$("main");
  const loc = parse(location.hash);
  const out = { nav: $$("nav.top a[aria-current]").map(tx).join(), undo: [!$("#undo").disabled, !$("#redo").disabled, tx($("#steps"))], lang: tx($("#lang")), theme: document.documentElement.dataset.theme };
  if (main.length !== 1) out.mains = main.length;
  const money = e => e && e.textContent;
  const empty = tx($("main p.empty")) ?? null, pages = () => [$$("page-bar a").length, +tx($("page-bar a[aria-current]"))], bulk = () => { const b = $("p.bulk"); return b ? b.firstChild.textContent.trim() : null; }, heads = () => $$("sort-head").map(tx);
  if (loc.page === "customers" && !loc.id) Object.assign(out, { q: $(".q").value, count: tx($(".count")), heads: heads(), all: [$(".all").checked, $(".all").indeterminate], rows: $$("tbody tr").map(r => [r.dataset.id, $(".pick", r).checked, r.className, ...[...r.children].slice(1).map(tx)]), pages: pages(), bulk: bulk(), empty });
  else if (loc.page === "customers") { if (empty) out.empty = empty; else Object.assign(out, { title: tx($("main h1")), f: ["name", "email", "city", "since", "limit"].map(k => $(`[name=${k}]`).value), status: $("[name=status]").value, tags: $$("[name=tags] option").map(o => o.selected), tagNames: $$("[name=tags] option").map(tx), news: $("[name=news]").checked, contact: $$("[name=contact]").map(o => o.checked), note: $("[name=note]").value, file: tx($(".file")), invalid: ["name", "email", "limit"].map(k => $(`[name=${k}]`).getAttribute("aria-invalid") === "true"), errors: $$(".error").map(tx), cancel: $(".cancel").disabled, papers: $(".papers") && $$(".papers li").map(li => `${tx($("a", li))} ${$("money-tag", li).textContent}`) }); }
  else if (loc.page === "products") Object.assign(out, { q: $(".q").value, count: tx($(".count")), heads: heads(), pages: pages(), sum: tx($(".stock-sum")), bulk: bulk(), rows: $$("product-row").map(r => [r.dataset.id, $(".pick", r).checked, $(".name", r).value, $(".price", r).value, $(".tax", r).value, $(".group", r).value, $(".active", r).checked, $(".less", r).disabled, tx($(".stock", r)), money($("money-tag", r))]) });
  else if (loc.page === "docs" && !loc.id) Object.assign(out, { q: $(".q").value, tab: $$("x-tab").map(x => $("a", x.shadowRoot).hasAttribute("data-active")), empty, rows: $$("ul.docs > li").map(r => [r.dataset.id, $(".pick", r).checked, tx($("a", r)), tx($(".who", r)), tx($("status-tag", r)), money($("money-tag", r)), !!$("em", r)]) });
  else if (loc.page === "docs") { if (empty) out.empty = empty; else Object.assign(out, { title: tx($("main h1")), tone: $("header", $("x-card").shadowRoot).className, customer: $(".customer").value, customers: $$(".customer option").map(tx), date: $(".date").value, status: $$("fieldset.status input").map(o => o.checked), tags: $$(".tags option").map(o => o.selected), rush: $(".rush").checked, note: $(".note").value,
    lines: $$("line-row").map(r => [r.dataset.id, tx($(".nr", r)), $(".product", r).value, $$(".product option", r).slice(1).map(o => o.textContent).join("|"), $(".text", r).value, $(".qty", r).value, $(".price", r).value, $(".tax", r).value, $(".discount", r).value, money($(".net", r)), $(".up", r).disabled, $(".down", r).disabled]),
    sums: $$(".sums dt, .sums dd").map(e => e.textContent.trim()).filter((x, i, a) => i > 0 && i !== a.length - 2), toInvoice: !!$(".to-invoice") }); }
  else if (loc.page === "board") out.sections = $$("board-section").map(s => [s.dataset.id, $(".section-name", s).value, tx($("h2 b", s)), $(".cards", s) ? $$("board-card", s).map(c => [c.dataset.id, $(".text", c).value, $(".done", c).checked, tx($(".progress", c)), $(".right", c).disabled, $$(".subs li", c).map(u => [u.dataset.id, $("input", u).checked, tx($("span", u))])]) : tx($("p", s))]);
  else if (loc.page === "desk") { const fr = $("iframe").contentDocument.body; Object.assign(out, { panels: $$("section").map(s => s.dataset.panel), swaps: $$(".swap").length, chart: $$("budget-chart g").map(g => [g.getAttribute("transform"), $(".plan", g).getAttribute("height"), $(".real", g).getAttribute("height"), $(".real", g).getAttribute("fill"), tx($("text", g)) ?? null, ($("text", g) ?? g).namespaceURI]),
    budget: $$(".budget tr").map(r => [r.dataset.month, tx($("th", r)), $("input.plan", r).value, $("input.real", r).value, $("input.hint", r)?.value ?? null]), grid: $$(".grid tr").map(r => [...$$("input", r).map(i => i.value), `=${tx($("th", r))}`]), flags: $$(".flags li").map(tx), notes: $$(".notes > *").map(e => e.localName === "dt" ? tx(e) : `${e.dataset.id}:${$("input", e).value}`), plan: $("ol.plan") && $$("ol.plan li").map(e => e.textContent), print: [tx($("h1", fr)), ...$$("tr", fr).map(r => $$("td", r).map(x => x.textContent).join("|")), $("p", fr)?.textContent] }); }
  else if (loc.page === "settings") { const f = $("form.settings").elements; Object.assign(out, { form: [f.company.value, f.vat.value, f.perPage.value, f.currency.value, f.showNet.checked], themes: $$(".theme input").map(o => o.checked), tags: $$("ul.tags li").map(l => l.firstChild.textContent.trim()), transfer: $(".transfer textarea").value }); }
  else Object.assign(out, { hello: tx($(".hello")), owed: $(".owed").textContent, counts: $$(".counts li").map(tx), latest: $$(".latest li").map(tx), comment: $(".comment").value });
  return out;
}
const sorted = v => Array.isArray(v) ? v.map(sorted) : v && typeof v === "object" ? Object.fromEntries(Object.keys(v).sort().map(k => [k, sorted(v[k])])) : v;
export function diff(a, b, at = "", out = []) {
  if (out.length > 6) return out;
  if (a && b && typeof a === "object" && typeof b === "object") { for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) diff(a[k], b[k], `${at}/${k}`, out); }
  else if (a !== b) out.push(`${at}: model ${JSON.stringify(a)?.slice(0, 120)} page ${JSON.stringify(b)?.slice(0, 120)}`);
  return out;
}
const PARTS = ["customers", "products", "docs", "board", "desk"];
const numeric = s => { const x = Number(s); return s !== "" && typeof s === "string" && !isNaN(x) ? String(x + 0) : s; };
// Everything compared in one place. Gives the differences.
// A page shows several blanks as one, and none at the end. What is in the fields is compared with the store above
const plain = v => typeof v === "string" ? v.replace(/\s+/g, " ").trim() : Array.isArray(v) ? v.map(plain) : v && typeof v === "object" ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, plain(x)])) : v;
export function compare(M, texts) {
  const { shop, settings, drafts, view, json } = window.app, out = [];
  // The order of the keys of an object is no data: with several people, take the one of the page
  if (M.loose) for (const k of ["budget", "notes"]) { const o = M.shop.desk[k], is = Object.keys(shop.desk[k]); if (is.length === Object.keys(o).length && is.every(x => x in o)) M.shop.desk[k] = Object.fromEntries(is.map(x => [x, o[x]])); }
  M.shop = JSON.parse(JSON.stringify(M.shop)); // an empty place in a list is null in JSON
  const js = json(shop);
  diff(M.shop, Object.fromEntries(PARTS.map(p => [p, js[p]])), "json", out);
  diff(Object.fromEntries(M.shop.docs.map(d => [d.id, totals(d)])), js.totals, "totals", out);
  for (const p of PARTS) diff(M.shop[p], JSON.parse(JSON.stringify(shop[p])), `store/${p}`, out);
  if (!M.live) {
    const app = M.nested && localStorage.app && JSON.parse(localStorage.app);
    const saved = M.nested ? app?.shop : localStorage.shop && JSON.parse(localStorage.shop);
    if (saved || M.saved) diff(M.shop, Object.fromEntries(PARTS.map(p => [p, saved?.[p]])), "disk", out);
    if (app || localStorage.settings) diff(M.settings, app ? app.settings : JSON.parse(localStorage.settings), "diskSettings", out);
    diff(M.drafts, JSON.parse(sessionStorage.drafts ?? '{"customers":{},"comment":""}'), "diskDrafts", out);
  }
  diff(M.settings, json(settings), "settings", out); diff(M.drafts, json(drafts), "drafts", out);
  for (const p of ["customers", "products", "docs"]) diff(M.view[p], json(view)[p], `view/${p}`, out);
  diff(M.loc, parse(location.hash), "address", out);
  if (!out.length) { M.locale = M.settings.locale; const e = expected(M, texts), x = extract(); if (x.lines) for (const l of x.lines) { l[5] = numeric(l[5]); l[6] = numeric(l[6]); } if (M.pending) delete e.form, delete x.form; diff(plain(e), plain(x), "page", out); }
  return out;
}
