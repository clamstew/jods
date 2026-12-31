// The HTML arrives in pieces, and the script is there first (<script type="module" async>)
import { createRequire } from "node:module"; import { createServer } from "node:http";
const T = "/tmp/claude-0/s/136392346579/scratchpad/seven/night19/t2", X = "/tmp/claude-0/s/136392346579/scratchpad/seven/night19/x2";
const { build } = createRequire(createRequire(T + "/package.json").resolve("vite"))("esbuild"), wait = (ms) => new Promise((r) => setTimeout(r, ms));
const { chromium } = createRequire("/")("playwright"), b = await chromium.launch();
for (const old of [0, 1]) for (const how of ["async", ""]) for (const shadow of [0, 1]) {
  const src = old ? T + "/old623/dist/" : T + "/dist/", alias = { "jods/html/hydrate": src + (old ? "html-hydrate.js" : "html-hydrate.dev.js"), "jods/html": src + "html.js", "jods/element": src + "element.js", jods: src + "index.js" };
  const r = await build({ stdin: { contents: `import { html } from "jods/html/hydrate"; import { JodsElement } from "jods/element"; import { store } from "jods"; const post = window.post = store({ likes: 3 });
    class LikeButton extends JodsElement { static hydrate = true; static shadow = ${!!shadow}; render() { return html\`<button @click=\${() => post.likes++}>\${post.likes} likes</button>\`; } } LikeButton.define("like-button");`, resolveDir: X }, bundle: true, write: false, format: "esm", target: "es2022", alias, define: { process: '{"env":{}}', "process.env.NODE_ENV": '"development"' } });
  const server = createServer(async (q, res) => {
    if (q.url === "/app.js") return res.writeHead(200, { "content-type": "text/javascript" }).end(r.outputFiles[0].text);
    res.writeHead(200, { "content-type": "text/html" }); res.write(`<!doctype html><head><script type="module" ${how} src="/app.js"></script></head><body><h1>Hi</h1>` + " ".repeat(2000)); await wait(300);
    res.write(shadow ? `<like-button><template shadowrootmode="open">` : `<like-button>`); await wait(150); res.write(`<button>3 likes</button>`); await wait(150); res.end((shadow ? `</template>` : "") + `</like-button><p>end</p></body>`);
  }).listen(0);
  const p = await b.newPage(); p.on("pageerror", (e) => console.log("PAGE", e.message.slice(0, 300)));
  await p.goto(`http://localhost:${server.address().port}/`); await wait(200);
  await p.evaluate(() => { post.likes = 4; }); await wait(50);
  console.log(old ? "6.2.3" : "7.0  ", how || "defer", shadow ? "shadow" : "light ", await p.evaluate(() => { const e = document.querySelector("like-button"); return (e.shadowRoot ? "#shadow " + e.shadowRoot.innerHTML + " | " : "") + e.innerHTML; }));
  await p.close(); server.close(); server.closeAllConnections();
}
await b.close();
