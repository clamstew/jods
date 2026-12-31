import { createRequire } from "node:module";
const { chromium } = createRequire("/")("playwright"); const b = await chromium.launch(); const p = await b.newPage(); await p.setContent("<b>hi</b>"); console.log(await p.textContent("b"), b.version()); await b.close();
