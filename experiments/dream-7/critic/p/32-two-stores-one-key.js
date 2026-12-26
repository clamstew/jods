// Two stores with one key on one page
import { store } from "jods";
import { persist } from "jods/persist/local";
const a = store({ x: "" }), b = store({ y: "" });
persist(a, "k"); persist(b, "k");
a.x = "from a"; setTimeout(() => { b.y = "from b"; }, 200);
setTimeout(() => console.log("stored:", localStorage.k), 450);
/*play
await sleep(500);
*/
