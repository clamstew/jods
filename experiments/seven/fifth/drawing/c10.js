const out = []; const s = store({ n: 0, go: 0 }); let runs = 0; define("w-r", class extends JodsElement { render() { runs++; const n = s.n; if (n < s.go) s.n++; return html`${n}`; } }); a.innerHTML = "<w-r></w-r>"; await tick();
for (const k of [1, 2, 3, 4]) { runs = 0; s.n = 0; s.go = k; await tick(); out.push(`has to write ${k} times: page ${a.textContent}, store ${s.n}, runs ${runs}`); s.go = 0; await tick(); }
// a parent that shows a list; its rows put themselves in order when they come
const t = store({ rows: [], log: [] }); define("o-row", class extends JodsElement { static props = { r: null }; onconnect() { t.rows.sort((x, y) => x.p - y.p); } render({ r }) { return html`${r.p} `; } });
define("o-app", class extends JodsElement { render() { return html`<p>${t.rows.map((r) => html`<o-row key=${r.p} .r=${r}></o-row>`)}</p>`; } onrender() { if (t.rows.length && t.rows.length < 3) t.rows.push({ p: 0 }); } });
a.innerHTML = "<o-app></o-app>"; await tick(); t.rows.push({ p: 5 }, { p: 3 }); await tick(); out.push("rows on the page: " + a.textContent + " in the store: " + t.rows.map((x) => x.p)); return out.join("\n");
