// api-reference.md: "key: The name in the storage, if you give only options". Two stores
import { store } from "jods";
import { persist } from "jods/persist/local";
const a = store({ text: "" }), b = store({ text: "" });
persist(a, { key: "a" }); persist(b, { key: "b" });
if (!sessionStorage.n) { sessionStorage.n = 1; a.text = "I am a"; b.text = "I am b"; setTimeout(() => location.reload(), 250); }
else console.log("after reload: a =", JSON.stringify(a.text), " b =", JSON.stringify(b.text), " keys:", Object.keys(localStorage).sort().join());
/*play
await sleep(700);
*/
