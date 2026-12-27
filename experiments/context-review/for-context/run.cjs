const { chromium } = require("playwright"), esbuild = require("esbuild"), fs = require("fs"), zlib = require("zlib");
exports.build = (code) => esbuild.buildSync({ stdin: { contents: code, resolveDir: __dirname }, bundle: true, write: false, format: "esm", minify: true, define: { "process.env.NODE_ENV": '"production"' } }).outputFiles[0].text;
exports.run = async (cases) => {
  const b = await chromium.launch();
  for (const [name, html, codes, fn] of cases) {
    const p = await b.newPage(), err = []; p.on("pageerror", (e) => err.push(e.message.slice(0, 90)));
    await p.setContent(`<body>${html}${[codes].flat().map((c) => `<script type="module">${exports.build(c)}</script>`).join("")}`);
    await p.waitForTimeout(80);
    let r; try { r = await p.evaluate(fn); } catch (e) { r = "threw " + e.message.split("\n")[0]; }
    console.log(name.padEnd(46), JSON.stringify(r), err.length ? "ERR " + err : "");
    await p.close();
  }
  await b.close();
};
