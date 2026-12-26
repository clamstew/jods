// the smallest story of one seed: node nest-one.mjs <seed> <build...>
import { readFileSync } from "node:fs";
const seed = +process.argv[2]; const src = readFileSync(new URL("./nest-fuzz.mjs", import.meta.url), "utf8");
const body = src.slice(src.indexOf("const run ="), src.indexOf("let most = 0")).replace("40; i++", "40; i++").replace(/\[Symbol\.for\("jods\.n"\)\]\.s\.up/g, '[Symbol.for("jods.n")]?.s.up').replace("subs.push(stop);\n  };", 'subs.push(stop); log.push(`(${me}: own ${outer.includes(own) ? "outer" + outer.indexOf(own) : "inner" + inner.indexOf(own)}, reads outer${outer.indexOf(o)}: ${r1} / ${r2}${nested ? ", stops the last one" : ""}${quits ? ", quits" : ""})`);\n  };');
const run = new Function(body + "; return run")();
const outs = [];
import { execFileSync } from "node:child_process";
if (process.argv[2] === "one") { const d = process.argv[4], lib = { ...(await import(d + "/dist/index.js")), ...(await import(d + "/dist/batch.js")) }; process.stdout.write(run(lib, +process.argv[3]).log); process.exit(); }
for (const d of process.argv.slice(3)) outs.push(execFileSync(process.execPath, [process.argv[1], "one", seed, d], { encoding: "utf8" }).split("\n"));
const i = Math.min(...outs.slice(1).map((o) => { const j = outs[0].findIndex((l, k) => l !== o[k]); return j < 0 ? 1e9 : j; }));
outs.forEach((o, k) => console.log("==", process.argv[3 + k].split("/").slice(-2).join("/"), "\n", (k ? "… " + o.slice(i - 2, i + 4).join(" ") : o.slice(0, i + 4).join(" "))));
