const s = store({ n: 0, go: 0 }); let runs = 0; define("w-r", () => { runs++; const n = s.n; if (n < s.go) s.n++; return html`${n}`; }); a.innerHTML = "<w-r></w-r>"; await tick(); const r = [];
for (const k of [1, 2, 3, 4]) { runs = 0; s.n = 0; s.go = k; await tick(); r.push(`has to write ${k} times: page ${a.textContent}, store ${s.n}, runs ${runs}`); s.go = 0; await tick(); }
runs = 0; s.go = 3; s.n = 0; const e = document.createElement("w-r"); a.replaceChildren(e); await tick(); r.push(`new element, 3: page ${a.textContent}, store ${s.n}, runs ${runs}`);
// many children that register themselves
const reg = store({ tabs: [] }); define("r-tab", class extends JodsElement { onconnect() { reg.tabs.push(this.getAttribute("n")); } render() { return html`tab`; } }); define("r-tabs", () => html`<b>${reg.tabs.length}</b>${[1,2,3,4,5,6].map((n) => html`<r-tab n=${n}></r-tab>`)}`); a.innerHTML = "<r-tabs></r-tabs>"; await tick(); r.push("registered: " + a.querySelector("b").textContent);
// chain: each level registers when it is drawn
const d = store({ open: [] }); define("d-lev", class extends JodsElement { static props = { k: 0 }; onconnect() { d.open.push(this.k); } render({ k }) { return html`<i>${k}:${d.open.length}</i>${k < 6 && d.open.includes(k) ? html`<d-lev .k=${k + 1}></d-lev>` : ""}`; } }); a.innerHTML = "<d-lev></d-lev>"; await tick(); r.push("levels: " + a.textContent);
return r.join("\n");
