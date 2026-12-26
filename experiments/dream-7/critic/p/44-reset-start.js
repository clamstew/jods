// Saved data without a key that is undefined, and a key inside of an object that got a new default
import { store } from "jods";
import { persist } from "jods/persist/local";
if (!sessionStorage.n) { sessionStorage.n = 1; const s = store({ map: { x: 1 }, picked: null }); persist(s, "p"); s.map.x = 5; s.picked = undefined; setTimeout(() => location.reload(), 250); }
else { const s = store({ map: { x: 1, zoom: 3 }, picked: null }); persist(s, "p"); console.log("map", JSON.stringify(s.map), "picked", String(s.picked), "10 * zoom =", String(10 * s.map.zoom)); }
/*play
await sleep(700);
*/
