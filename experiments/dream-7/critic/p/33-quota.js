// The storage is full. How often does the console or the app hear of it, while someone types 20 letters?
import { store } from "jods";
import { persist } from "jods/persist/local";
try { localStorage.x = "x".repeat(5 * 1024 * 1024 - 200); } catch { localStorage.x = "x".repeat(4.9 * 1024 * 1024); }
const s = store({ text: "y".repeat(300000) }); let n = 0;
const old = console.error; console.error = () => n++;
persist(s, "big");
for (let i = 0; i < 20; i++) { s.text += "a"; await new Promise((r) => setTimeout(r, 30)); }
setTimeout(() => console.log("console errors:", n), 200);
/*play
await sleep(1200);
*/
