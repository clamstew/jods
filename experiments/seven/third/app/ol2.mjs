import { chromium, sleep, server, fresh } from "./lib.mjs";
const b = await chromium.launch(); const p = await b.newPage();
await p.setContent(`<body style="font:16px sans-serif">` + ["none", "reversed twice", "start", "display", "insertBefore", "3 rows first to end", "3 rows first to middle"].map((t, i) => `<div style="float:left;width:150px">${t}<ol id="p${i}"><li>b</li><li>a</li>${i > 4 ? "<li>c</li>" : ""}</ol></div>`).join(""));
await sleep(100);
await p.evaluate(() => { const q = i => document.getElementById("p" + i); for (let i = 0; i < 6; i++) q(i)[i === 4 ? "insertBefore" : "moveBefore"](q(i).firstElementChild, null); q(6).moveBefore(q(6).firstElementChild, q(6).lastElementChild);
  q(1).reversed = true; q(1).reversed = false; q(2).start = 1; q(2).removeAttribute("start"); q(3).style.display = "none"; q(3).offsetTop; q(3).style.display = ""; });
await sleep(100); await p.screenshot({ path: "ol2.png", clip: { x: 0, y: 0, width: 1200, height: 120 } }); await b.close();
