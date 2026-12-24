// Makes the flat pictures of the homepage header from the 3D scene:
//   node scripts/duck-pictures/make.mjs
// Run it when something in src/components/HomepageHero/scene changes the first pose.
// CHROMIUM=/path/to/chrome uses that browser instead of the one from Playwright.
import { readFile, writeFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "@playwright/test";
import ts from "typescript";

const docs = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const SITE = "http://pictures.test";
const IMPORTS = {
  three: `${SITE}/node_modules/three/build/three.module.js`,
  jods: `${SITE}/node_modules/jods/dist/index.js`,
};

/** Serves the files of docs/. TypeScript becomes JavaScript on the way. */
async function serve(route) {
  const path = new URL(route.request().url()).pathname;
  if (path === "/") {
    const map = JSON.stringify({ imports: IMPORTS });
    return route.fulfill({ contentType: "text/html", body: `<script type="importmap">${map}</script>` });
  }
  const isScript = path.endsWith(".js");
  const source = await readFile(join(docs, isScript ? path : `${path}.ts`), "utf8");
  const options = { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext };
  const body = isScript ? source : ts.transpileModule(source, { compilerOptions: options }).outputText;
  return route.fulfill({ contentType: "text/javascript", body });
}

const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM,
  // Always in software, so every computer makes the same pictures.
  args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"],
});
const page = await browser.newPage();
await page.route(`${SITE}/**`, serve);
await page.goto(SITE);

const { files, places } = await page.evaluate(async (quality) => {
  const { cut, draw, filled, place, VIEW } = await import("/scripts/duck-pictures/draw");
  const first = { mood: "happy", acorns: 2, hood: true, hoodie: "slate" };
  const layers = {
    stump: { stump: first },
    pip: { "pip-full": { ...first, acorns: 6 } },
    duck: {},
  };
  for (const mood of ["happy", "sleepy"]) {
    for (let acorns = 0; acorns < 6; acorns++) layers.pip[`pip-${mood}-${acorns}`] = { ...first, mood, acorns };
  }
  for (const hoodie of ["slate", "teal", "violet"]) {
    for (const hood of [true, false]) layers.duck[`duck-${hoodie}-${hood ? "hood" : "bare"}`] = { ...first, hoodie, hood };
  }
  const files = {};
  const places = { view: VIEW };
  for (const [layer, states] of Object.entries(layers)) {
    const pictures = Object.entries(states).map(([name, state]) => [name, draw(layer, state)]);
    // One box for all pictures of a layer, so they can change places.
    const box = pictures.map(([, picture]) => filled(picture)).reduce((a, b) => ({
      left: Math.min(a.left, b.left),
      top: Math.min(a.top, b.top),
      right: Math.max(a.right, b.right),
      bottom: Math.max(a.bottom, b.bottom),
    }));
    places[layer] = place(box);
    for (const [name, picture] of pictures) files[name] = cut(picture, box, quality);
  }
  return { files, places };
}, 0.6);
await browser.close();

for (const [name, address] of Object.entries(files)) {
  const file = Buffer.from(address.split(",")[1], "base64");
  await writeFile(join(docs, `static/img/duck/${name}.webp`), file);
  console.log(`${name}.webp ${(file.length / 1000).toFixed(1)} kB`);
}
await writeFile(join(docs, "src/components/HomepageHero/places.json"), `${JSON.stringify(places, null, 2)}\n`);
