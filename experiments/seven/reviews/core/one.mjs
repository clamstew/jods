// node one.mjs <program> [mode...]: one program of fuzz1, made small
process.argv = [process.argv[0], process.argv[1], "0", ...process.argv.slice(2)];
const { program, run, shrink, kindOf } = await import("./fuzz1.mjs");
let p = program(+process.argv[3]); const lines = [];
const m = await run(p); if (m) p = await shrink(p, kindOf(m));
console.log(await run(p, (l) => lines.push(l))); console.log(lines.join("\n"));
console.log(JSON.stringify(p));
