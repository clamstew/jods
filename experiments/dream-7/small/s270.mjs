const seed = +process.argv[2], d = process.argv[3], lib = { ...(await import(d + "/dist/index.js")), ...(await import(d + "/dist/batch.js")) };
import { readFileSync } from "node:fs";
let src = readFileSync(new URL("./nest-fuzz.mjs", import.meta.url), "utf8"); src = src.slice(src.indexOf("const run ="), src.indexOf("let most = 0"));
src = src.replace("batch([o, i][rnd(2)], () => {", "const w = rnd(2); log.push('batch on ' + (w ? 'inner' + inner.indexOf(i) : 'outer' + outer.indexOf(o)) + ', writes inner' + inner.indexOf(i) + ' outer' + outer.indexOf(o)); batch([o, i][w], () => {").replace("steps[k]();", "const before = outer.map((o) => JSON.stringify(o)); steps[k](); outer.forEach((o, j) => { if (JSON.stringify(o) !== before[j]) log.push('outer' + j + ' changed'); });").replace(/\[Symbol\.for\("jods\.n"\)\]\.s\.up/g, '[Symbol.for("jods.n")]?.s.up');
console.log(new Function(src + "; return run")()(lib, seed).log.split("\n").slice(+process.argv[4] || -26).join("\n"));
