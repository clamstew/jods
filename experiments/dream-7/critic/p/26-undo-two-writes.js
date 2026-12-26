// docs/time-travel-debugging.md, the first example, word for word
import { store } from "jods";
import { history } from "jods/history";
const counter = store({ count: 0 });
const counterHistory = history(counter);
counter.count = 1;
counter.count = 2;
counterHistory.undo(); console.log("docs say 1:", counter.count);
counterHistory.undo(); console.log("docs say 0:", counter.count);
counterHistory.redo(); console.log("docs say 1:", counter.count);
for (const k of ["entries", "flush", "travelTo", "currentIndex"]) if (!(k in counterHistory)) console.log("missing:", k);
