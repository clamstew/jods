const s = store({ user: null, n: 0, rows: [1, 2] }); const r = [];
const view = (html) => html`<main><p>${s.user ? html`<b>${s.user}</b>` : "Loading"}</p><input><i>${s.n}</i><ul>${s.rows.map((x) => html`<li key=${x}>${s.user ? html`<u>${s.user}</u>` : "wait"} ${x}</li>`)}</ul></main>`;
define("t-app", class extends JodsElement { render() { return view(html); } });
a.innerHTML = "<t-app></t-app><div id=l></div>"; await tick(); const l = a.querySelector("#l"); if (window.L) L.render(view(L.html), l);
const tr = () => { const w = document.createTreeWalker(a, 4), all = []; while (w.nextNode()) if (w.currentNode.data.trim()) all.push(w.currentNode); for (const t of all) { const f = document.createElement("font"); f.textContent = t.data.toUpperCase(); t.replaceWith(f); } }; tr();
s.user = "Ann"; s.n = 1; await tick(); if (window.L) L.render(view(L.html), l); const see = () => { r.push("jods " + a.firstChild.innerHTML); r.push("lit  " + l.innerHTML.replace(/<!--.*?-->/g, "")); }; see(); s.user = "Bob"; s.n = 2; s.rows.reverse(); await tick(); if (window.L) L.render(view(L.html), l); see(); return r.join("\n");
