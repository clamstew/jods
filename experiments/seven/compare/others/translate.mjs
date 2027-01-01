// A browser that translates the page puts a <font> in the place of each text. Does a row show its new text after that, and does it still go away?
// node translate.mjs [--only "jods 7|Lit"], after `pnpm build` in the root. It does here what Chrome and its extensions do, not the translation itself
import { createServer } from "node:http";
import { apps as all, build, install, tool } from "./build.mjs";
const at = process.argv.indexOf("--only"), apps = at < 0 ? all : all.filter((app) => process.argv[at + 1].split("|").includes(app[0]));
install();
const pages = [];
for (const app of apps) pages.push((await build(app)).script);
const server = createServer(({ url }, answer) => {
  const [, kind, n] = url.split("/"), name = apps[n]?.[0];
  answer.writeHead(200, { "content-type": kind === "page" ? "text/html" : "text/javascript" }).end(kind === "page" ? `<!doctype html><meta charset="utf-8"><${/jods|Lit/.test(name) ? "x-app></x-app" : 'div id="app"></div'}><script type="module" src="/app/${n}"></script>` : pages[n]);
});
await new Promise((done) => server.listen(0, "127.0.0.1", done));
const { chromium } = (await tool("playwright-core")).default, browser = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : { channel: "chrome" });
for (const [n, [name]] of apps.entries()) {
  const page = await browser.newPage(), errors = [];
  page.on("pageerror", (error) => errors.push(error.message.slice(0, 90)));
  await page.goto(`http://127.0.0.1:${server.address().port}/page/${n}`);
  await page.waitForFunction(() => window.app && document.querySelector("tbody, x-body"));
  const out = await page.evaluate(async () => {
    const wait = () => new Promise((done) => setTimeout(done, 60)), rows = () => [...document.querySelector("tbody, x-body").children].map((row) => row.textContent.toLowerCase().replace(/x$/, "")).join(" ");
    const translate = () => {
      const texts = [], walk = document.createTreeWalker(document.body, 4);
      while (walk.nextNode()) if (walk.currentNode.data.trim() && !walk.currentNode.parentElement.closest("font, script")) texts.push(walk.currentNode);
      for (const text of texts) { const font = document.createElement("font"); font.textContent = text.data.toUpperCase(); text.replaceWith(font); }
    };
    app.set([1, 2, 3].map((id) => ({ id, label: "row" })));
    await wait();
    translate();
    await wait();
    app.edit(2);
    await wait();
    const text = rows();
    translate();
    await wait();
    app.edit(2);
    await wait();
    const again = rows();
    app.remove(1);
    await wait();
    return { "new text": text === "1row 2row! 3row", again: again === "1row 2row!! 3row", removed: !/^1/.test(rows()), rows: rows() };
  }).catch((error) => error.message.slice(0, 90));
  console.log(name.padEnd(26), JSON.stringify(out), ...errors);
  await page.close();
}
await browser.close();
server.close();
