// The whole app is HTML with one classic <script> at the end.
import { bundle, inPage } from "./run.mjs"; import { gzipSync } from "node:zlib"; import { resolve } from "node:path";
const js = await bundle("api-attrs", { entryPoints: [resolve("v/api-attrs/lib.js")] }, { format: "iife", minify: true }), page = (body, head = "") => `<!doctype html><head>${head}</head><body>${body}<script>${js.replaceAll("</script", "<\\/script")}</script></body>`;
console.log("one <script src>:", gzipSync(js, { level: 9 }).length, "B gzip");
const go = async (name, body, act = "", head) => { const r = await inPage(`${act}; window.result = new Promise((r) => setTimeout(() => r(document.body.innerHTML.replace(/<script>[^]*/, "").replace(/<!--.*?-->/g, "")), 30))`, page(body, head)); console.log(name + ":", r.result, r.errors.map((e) => e.slice(0, 110))); };
const press = 'document.querySelector("button").click()';
await go("counter", `<p x-state="{ n: 0 }"><button @click="n++" x-text="n"></button></p>`, press);
await go("two statements", `<p x-state="{ n: 0, m: 0 }"><button @click="n++; m++" x-text="n + m"></button></p>`, press);
await go("typo in one place", `<p x-state="{ n: 0 }"><button @click="n++" x-text="n"></button><i x-text="cuont"></i><b x-text="n"></b></p>`, press);
await go("a name the window has", `<p x-state="{ nmae: 'Ann' }"><i x-text="name"></i><i x-text="status"></i></p>`);
await go("strict CSP", `<p x-state="{ n: 0 }"><button @click="n++" x-text="n"></button></p>`, press, `<meta http-equiv="Content-Security-Policy" content="script-src 'unsafe-inline'">`);
