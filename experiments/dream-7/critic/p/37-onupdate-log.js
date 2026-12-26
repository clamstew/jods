// onUpdate() that keeps a list of what happened
import { onUpdate, store } from "jods";
const s = store({ count: 0, log: [] });
onUpdate(s, () => { s.log.push("count is " + s.count); });
s.count = 1;
setTimeout(() => console.log("log has", s.log.length), 50);
