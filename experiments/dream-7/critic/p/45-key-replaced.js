// One key goes, another one comes with undefined. What is saved, and what does json() say?
import { json, store } from "jods";
import { persist } from "jods/persist/local";
const s = store({ form: { draft: "secret draft" } }); persist(s, "k");
s.form.draft = "my draft"; await new Promise((r) => setTimeout(r, 120));
delete s.form.draft; s.form.error = undefined;
await new Promise((r) => setTimeout(r, 120));
console.log("json:", JSON.stringify(json(s)), "stored:", localStorage.k);
/*play
await sleep(400);
*/
