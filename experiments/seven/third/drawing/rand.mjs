// node rand.mjs react|preact seconds [from] [only]
import { createRequire } from "node:module"; import { createServer } from "node:http";
const [, , which, sec, from = "1", only] = process.argv, T = "/tmp/claude-0/s/136392346579/scratchpad/seven/night19/t2", X = "/tmp/claude-0/s/136392346579/scratchpad/seven/night19/x2";
const req = createRequire(createRequire(T + "/package.json").resolve("vite")), { build } = req("esbuild");
const alias = { jods: T + "/src/index.ts", "jods/history": T + "/src/history/index.ts", hook: process.env.PLAIN ? X + "/plain.ts" : which === "react" ? T + "/src/frameworks/react/useJods.ts" : T + "/src/frameworks/preact/useJodsPreact.ts" };
const m = T + "/node_modules/";
if (which !== "react") Object.assign(alias, { react: m + "preact/compat", "react-dom/client": m + "preact/compat/client", "react/jsx-runtime": m + "preact/jsx-runtime", preact: m + "preact" }); else Object.assign(alias, { react: m + "react", "react-dom": m + "react-dom" });
const r = await build({ entryPoints: [X + "/rand.jsx"], bundle: true, write: false, format: "iife", target: "es2022", alias, define: { "process": '{"env":{}}',  "process.env.NODE_ENV": '"development"', "globalThis.PREACT": which === "react" ? "0" : "1" }, jsx: "transform", jsxFactory: "R.createElement", jsxFragment: "R.Fragment" });
const { chromium } = createRequire("/")("playwright"), b = await chromium.launch(), p = await b.newPage();
p.on("pageerror", (e) => console.log("PAGE", e.message.slice(0, 300)));
await p.setContent("<!doctype html><body></body>"); await p.evaluate((c) => { window.CONF = c; }, JSON.parse(process.env.CONF ?? "{}")); await p.addScriptTag({ content: r.outputFiles[0].text });
const out = await Promise.race([p.evaluate((o) => window.run(o), { from: +from, ms: sec * 1000, only: +only || 0 }), new Promise((r) => setTimeout(() => r(["HANG"]), sec * 1000 + 25000))]);
console.log(out.join("\n")); await b.close(); process.exit();
