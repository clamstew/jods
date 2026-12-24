// Runs random programs on a variant and on plain objects, and compares page and data.
const esc = (v) => (v == null || v === false || v === true ? "" : String(v).replace(/&/g, "&amp;").replace(/</g, "&lt;"));
const visible = (s) => s.rows.filter((row) => s.filter === "all" || (s.filter === "done") === row.done);
const draw = (s) => {
  const total = s.rows.reduce((sum, row) => sum + row.n, 0), shown = visible(s);
  return `<h1 class="t ${s.filter}">${esc(s.title)}: ${total}</h1><ul>` + shown.map((row, i) => `<li class="${row.id === s.selected ? "on" : ""}"${row.n > 90 ? ' hidden=""' : ""}><i>${i}</i>` +
    (row.done ? `<s>${esc(row.label)}</s>` : esc(row.label)) + `<em>${i && shown[i - 1].n === row.n ? "same" : ""}</em>` + row.tags.map((t) => `<b>${esc(t.name)}</b>`).join("") + esc(row.note) + `<input value="${esc(row.label)}"></li>`).join("") +
    `</ul><p>${s.rows.length} ${esc(s.meta.info && s.meta.info.text)}</p>`;
};
const text = (root) => {
  const go = (n) => {
    if (n.nodeType === 8) return "";
    if (n.nodeType === 3) return esc(n.data);
    if (n.nodeType === 11) return [...n.childNodes].map(go).join("");
    if (n.localName === "input") return `<input value="${esc(n.value)}">`;
    if (n.localName.includes("-")) return [...n.childNodes].map(go).join("");
    const attrs = [...n.attributes].filter((a) => a.name !== "key").sort((a, b) => (a.name < b.name ? -1 : 1)).map((a) => ` ${a.name}="${esc(a.value)}"`).join("");
    return `<${n.localName}${attrs}>${[...n.childNodes].map(go).join("")}</${n.localName}>`;
  };
  return norm([...root.childNodes].map(go).join(""));
};
const norm = (h) => h.replace(/\s+/g, " ").replace(/ ?([<>]) ?/g, "$1").trim();
let seed = 1;
const rnd = (n) => { seed = (Math.imul(seed, 1103515245) + 12345) >>> 0; return (seed >>> 8) % n; };
let ids = 0;
const row = () => ({ id: ++ids, label: "nut " + rnd(50), n: rnd(100), done: !rnd(3), tags: Array.from({ length: rnd(3) }, () => ({ name: "t" + rnd(9) })) });
// Each op is made once with fixed numbers, then run on both sides with its own copy of new data.
const at = (i, fn) => (s) => { if (s.rows.length) fn(s.rows[i % s.rows.length], s.rows, i % s.rows.length, s); };
const ops = {
  label() { const i = rnd(99), v = rnd(999); return at(i, (r) => { r.label = "x" + v; }); },
  done() { return at(rnd(99), (r) => { r.done = !r.done; }); },
  n() { const i = rnd(99), v = rnd(100); return at(i, (r) => { r.n = v; }); },
  push() { const r = JSON.stringify(row()); return (s) => { s.rows.push(JSON.parse(r)); }; },
  unshift() { const r = JSON.stringify(row()); return (s) => { s.rows.unshift(JSON.parse(r)); }; },
  splice() { const i = rnd(99), n = rnd(3), r = JSON.stringify(row()); return (s) => { s.rows.splice(i % (s.rows.length + 1), n, JSON.parse(r)); }; },
  remove() { return at(rnd(99), (r, rows, i) => { rows.splice(i, 1); }); },
  swap() { const b = rnd(99); return at(rnd(99), (r, rows, x) => { const y = b % rows.length, one = rows[x]; rows[x] = rows[y]; rows[y] = one; }); },
  reverse: () => (s) => { s.rows.reverse(); },
  sort: () => (s) => { s.rows.sort((a, b) => a.n - b.n || a.id - b.id); },
  replaceRow() { const i = rnd(99), n = JSON.stringify(row()); return at(i, (r, rows, k) => { rows[k] = { ...JSON.parse(n), id: r.id }; }); },
  replaceAll() { const r = JSON.stringify([row(), row(), row()]); return (s) => { s.rows = JSON.parse(r); }; },
  filter() { const f = ["all", "done", "open"][rnd(3)]; return (s) => { s.filter = f; }; },
  select() { return at(rnd(99), (r, rows, i, s) => { s.selected = r.id; }); },
  tagPush() { const i = rnd(99), v = rnd(99); return at(i, (r) => { r.tags.push({ name: "p" + v }); }); },
  tagEdit() { const i = rnd(99), v = rnd(99); return at(i, (r) => { if (r.tags.length) r.tags[0].name = "e" + v; }); },
  noteAdd() { const i = rnd(99), v = rnd(99); return at(i, (r) => { r.note = "note" + v; }); },
  noteDelete() { return at(rnd(99), (r) => { delete r.note; }); },
  title() { const v = rnd(99); return (s) => { s.title = "T" + v; }; },
  info() { const v = rnd(99); return (s) => { if (v % 3) s.meta.info = { text: "i" + v }; else delete s.meta.info; }; },
  infoText() { const v = rnd(99); return (s) => { if (s.meta.info) s.meta.info.text = "j" + v; }; },
};
const names = Object.keys(ops);
window.check = async (programs, steps, from = 1) => {
  const tick = () => new Promise((d) => { const m = new MessageChannel(); m.port1.onmessage = d; m.port2.postMessage(0); });
  const errors = []; addEventListener("error", (e) => errors.push(e.message)); console.error = (...a) => errors.push(a.map((x) => x?.stack || x).join(" "));
  let fresh = 0, clicks = 0;
  for (let p = from; p < from + programs; p++) {
    seed = p * 7919; ids = 0;
    const first = { title: "T", filter: "all", selected: 0, meta: {}, rows: Array.from({ length: rnd(7) }, row) };
    const plain = JSON.parse(JSON.stringify(first)), root = document.body.appendChild(document.createElement("div"));
    const it = board.start(root, first), log = []; await tick();
    let nodes = new Map();
    for (let k = 0; k <= steps; k++) {
      if (k) {
        const lis = root.querySelectorAll("li");
        if (!rnd(8) && lis.length) { // a click on a row, as a user does
          const i = rnd(lis.length); log.push("click " + i); clicks++; lis[i].querySelector("i").click(); const r = visible(plain)[i]; r.done = !r.done;
        } else for (let n = 1 + rnd(3); n--; ) { const name = names[rnd(names.length)], op = ops[name](); log.push(name); op(plain); it.run(op); }
        await tick();
      }
      const want = norm(draw(plain)), got = text(root), data = it.json && it.json();
      if (want !== got || errors.length || (data && data !== JSON.stringify(plain)))
        return { ok: false, program: p, step: k, log: log.slice(-6).join(", "), want: want.slice(0, 700), got: got.slice(0, 700), plain: JSON.stringify(plain).slice(0, 400), data: data?.slice(0, 400), errors: errors.slice(0, 2) };
      const now = new Map(), shown = visible(plain); // rows with a key keep their nodes
      root.querySelectorAll("li").forEach((li, i) => { const { id } = shown[i]; now.set(id, li); if (nodes.has(id) && nodes.get(id) !== li) fresh++; });
      nodes = now;
    }
    it.stop?.(); root.remove();
  }
  return { ok: true, fresh, clicks };
};
