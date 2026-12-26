import { open } from "../browser.mjs";
const csp = "default-src 'none'; script-src 'self'; connect-src 'self'; require-trusted-types-for 'script'; trusted-types 'none'";
const { page, log, close } = await open("demo/takeover", { delay: 1500, csp, dev: true, init: () => {
  addEventListener("DOMContentLoaded", () => {});
  window.changes = [];
  new MutationObserver((all) => { if (window.watching) for (const m of all) window.changes.push(`${m.type} ${m.target.nodeName}${m.attributeName ? " " + m.attributeName : ""} +[${[...m.addedNodes].map((n) => n.nodeName)}] -[${[...m.removedNodes].map((n) => n.nodeName)}]`); }).observe(document, { subtree: true, childList: true, attributes: true, characterData: true });
} });
await page.locator("li").nth(2).waitFor();
console.log("before the script: rows", await page.locator("li").count(), "| text:", (await page.locator("p").innerText()));
await page.evaluate(() => { document.querySelectorAll("li, li *").forEach((el, i) => (el.mark = i)); window.watching = true; });
await page.locator("li").nth(0).locator("input").nth(1).fill("Big tent");
await page.locator("li").nth(2).locator("input").nth(0).check();
await page.locator("#new-item").pressSequentially("Cu");
console.log("script here before typing ended?", await page.evaluate(() => "list" in window));
for (let i = 0; !(await page.evaluate(() => "list" in window)); i++) {
  if (i > 100) throw Error(log.join("\n") + (await page.content()).slice(0, 300));
  await page.waitForTimeout(50);
}
await page.keyboard.type("p");
await page.waitForTimeout(100);
console.log("after: state", JSON.stringify(await page.evaluate(() => [list.items, draft])));
console.log("same nodes:", await page.evaluate(() => [...document.querySelectorAll("li, li *")].every((el, i) => el.mark === i)), "| rows", await page.locator("li").count(), "| focus kept:", await page.evaluate(() => document.activeElement.id), "| left:", await page.locator("p").innerText());
console.log("changes of the DOM:", JSON.stringify(await page.evaluate(() => changes), null, 1));
await page.keyboard.press("Enter");
await page.locator("li").nth(1).getByText("Remove").click();
console.log("add and remove:", await page.evaluate(() => [...document.querySelectorAll("li input:not([type])")].map((el) => el.value)));
await page.evaluate(() => { list.items[0].name = "changed without draw"; });
await page.waitForTimeout(2300);
console.log("console:", log);
await close();
