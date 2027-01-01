const mk = (k, n) => html`<div key=${k} id=${"r" + k}>${n % 2 ? html`<u>odd</u>` : ""}<section>${html`<input class=in data-k=${k}>`}</section>${n}</div>`;
const out = []; const act = () => document.activeElement.className || document.activeElement.localName;
const go = (ks, n) => render(a, html([" "," "].map(String) && T, ks.map((k) => mk(k, n)))); 
const T = Object.assign(["<div class=box>", "</div>"], { raw: [] });
const d = (ks, n) => render(a, html(T, ks.map((k) => mk(k, n))));
for (const [k1, n1, k2, n2] of [[[3,1],1,[3],1], [[3,1],0,[3],1], [[3,1],1,[3],0], [[3],0,[3],1], [[3],1,[3],0],[[3,1],1,[1,3],1],[[1,3],0,[3],1],[[3],1,[3],3]]) { d([], 0); d(k1, n1); a.querySelector("#r3 input").focus(); const h = act(); const el = document.activeElement; d(k2, n2); out.push(JSON.stringify([k1,n1,k2,n2]) + " " + h + " -> " + act() + " same element: " + (a.querySelector("#r3 input") === el)); }
return out.join("\n");
