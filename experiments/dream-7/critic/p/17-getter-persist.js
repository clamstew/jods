// A getter in a store that is saved
import { store } from "jods";
import { persist } from "jods/persist/local";
const s = store({ get full() { return this.first + " " + this.last; }, first: "", last: "", notes: [] });
persist(s, "g");
if (!sessionStorage.n) { sessionStorage.n = 1; s.first = "Ann"; s.last = "Lee"; s.notes.push("milk"); setTimeout(() => location.reload(), 250); }
else { console.log("after reload:", JSON.stringify([s.first, s.last, s.notes])); s.notes.push("second visit"); setTimeout(() => console.log("stored:", localStorage.g), 150); }
/*play
await sleep(900);
*/
