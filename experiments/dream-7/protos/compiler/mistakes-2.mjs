// A second set, by somebody else and long before the checker: all mistakes that bench/agents/broken.mjs plants in the apps with jods. Most are wrong logic.
import { broken } from "../../main/bench/agents/broken.mjs";
let n = 0;
export const mistakes = Object.entries(broken).filter(([k]) => /^jods\//.test(k)).flatMap(([k, list]) => list.map((m) => ({ n: ++n, name: k.slice(5) + ": " + m.name.slice(0, 44), from: "bench", app: k.split("/")[1], edits: m.edits })));
