// Is `<template for>` in this Chromium really a way for the server to change the page without a script?
import { chromium } from "./browser.mjs"; const b = await chromium.launch(); const p = await b.newPage();
await p.setContent(`<!doctype html><ul><?start name="rows"><li>loading</li><?end></ul><p><?marker name="more"></p><template for="rows"><li>one</li><li>two</li></template><template for="more">text</template>`);
console.log(await p.evaluate(() => document.body.innerHTML));
console.log(await p.evaluate(() => Object.getOwnPropertyNames(Element.prototype).filter((n) => /html|stream|patch/i.test(n)).join() + " | template: " + Object.getOwnPropertyNames(HTMLTemplateElement.prototype).join()));
await b.close();
