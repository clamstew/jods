// history() on data that contains itself
import { store } from "jods";
import { history } from "jods/history";
const a = { name: "a" }; a.self = a;
try { history(store({ a })); console.log("ok"); } catch (e) { console.log("throws:", e.message.split("\n")[0]); }
