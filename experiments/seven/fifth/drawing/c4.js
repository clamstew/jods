const cv = document.createElement("canvas"); cv.getContext("2d").fillRect(0,0,9,9); setInterval(() => cv.getContext("2d").fillRect(0,0,Math.random()*9,9), 20);
const T = Object.assign(["<div class=box>", "</div>"], { raw: [] }); const row = (k) => html`<div key=${k} id=${"v" + k}><video muted .srcObject=${st}></video><dialog>x</dialog><div popover>p</div></div>`; const st = cv.captureStream();
const d = (ks) => render(a, html(T, ks.map(row))); d([1,2,3,4]);
const v = (k) => a.querySelector("#v" + k + " video"); for (const k of [1,2,3,4]) await v(k).play(); a.querySelector("#v2 dialog").show(); a.querySelector("#v3 [popover]").showPopover(); const ev = []; for (const k of [1,2,3,4]) v(k).addEventListener("pause", () => ev.push("pause" + k));
const out = []; const see = (w) => out.push(w + " " + [...a.querySelectorAll("video")].map((x) => x.parentNode.id + (x.paused ? " paused" : " plays") + " " + x.currentTime.toFixed(2)) + " dialog " + a.querySelector("#v2 dialog")?.open + " popover " + a.querySelector("#v3 [popover]")?.matches(":popover-open") + " events " + ev);
await new Promise((r) => setTimeout(r, 200)); see("start"); d([4,3,2,1]); await new Promise((r) => setTimeout(r, 200)); see("reversed"); d([2,4,3]); await new Promise((r) => setTimeout(r, 200)); see("sorted");
return out.join("\n");
