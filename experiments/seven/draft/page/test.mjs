// node make.mjs && node test.mjs: clicks through the page in Chromium. A pretend Claude needs a moment to answer, and somebody goes on typing.
import { createRequire } from "node:module";
import { createServer } from "node:http";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
const { chromium } = createRequire("/")("playwright");
const types = { html: "text/html", css: "text/css", js: "text/javascript" };
const server = createServer((request, answer) => {
  const file = request.url === "/" ? "/index.html" : request.url;
  try {
    const text = readFileSync(fileURLToPath(new URL("." + file, import.meta.url)));
    answer.setHeader("content-type", types[file.split(".").pop()]);
    answer.end(text);
  } catch {
    answer.writeHead(404).end();
  }
}).listen(0);
const browser = await chromium.launch(), page = await browser.newPage();
const errors = [], url = `http://localhost:${server.address().port}/`;
page.on("pageerror", (error) => errors.push(error.message));
let wrong = 0, count = 0;
const is = (what, a, b) => {
  count++;
  if (JSON.stringify(a) === JSON.stringify(b)) return;
  wrong++;
  console.log(`WRONG ${what}\n  is     ${JSON.stringify(a)}\n  not    ${JSON.stringify(b)}`);
};
const typed = () => page.$$eval("evening-plan li .text:not(ins)", (list) => list.map((input) => input.value));
const marks = () => page.$$eval("evening-plan ins", (list) => list.map((mark) => mark.textContent.trim()));
const saved = () => page.evaluate(() => JSON.parse(localStorage.getItem("new-years-eve") ?? "{}").tasks?.map(({ when, text }) => `${when} ${text}`));
const row = async (text) => page.locator("evening-plan li").nth(await page.$$eval("evening-plan li", (list, text) => list.findIndex((li) => li.querySelector("input.text")?.value.startsWith(text)), text));
const first = ["Pick up the cake", "Set the table for four", "Roast beef into the oven", "Dinner", "A film. Ben picks one", "Into the garden, with sparklers"];

// 1. Without Claude: an example waits, and says that it is one
await page.goto(url);
await page.waitForSelector("evening-plan ins");
is("the plan", await typed(), first);
is("the marks", await marks(), ["Set the table for six", "17:30", "+", "19:00", "Mushroom risotto, without meat", "Ben"]);
is("it says so", /not written by Claude/.test(await page.textContent(".note")), true);
is("nothing to undo", await page.isDisabled("[aria-label=Undo]"), true);
is("the button", await page.isDisabled("ask-claude form button"), false);
// yes, no, and undo
await page.locator("evening-plan .yes", { hasText: /^Yes$/ }).first().click();
is("yes", [(await typed())[1], (await marks()).length], ["Set the table for six", 5]);
await page.locator("evening-plan .no", { hasText: /^No$/ }).first().click();
is("no", await marks(), ["+", "19:00", "Mushroom risotto, without meat", "Ben"]);
await page.click("[aria-label=Undo]");
is("undo takes back the yes", (await typed())[1], "Set the table for four");
is("and what waits still waits", (await marks()).length, 4);
// a reload
await page.click("[aria-label=Redo]");
await page.waitForTimeout(50);
await page.reload();
await page.waitForSelector("evening-plan ins");
is("after a reload", [(await typed())[1], await marks()], ["Set the table for six", ["+", "19:00", "Mushroom risotto, without meat", "Ben"]]);
is("and it does not ask again", await page.textContent("evening-plan [role=status]"), "1 proposal waits for you");
// a wish of one's own needs Claude
await page.fill("#wish", "More music");
await page.click("ask-claude form button");
is("only with Claude", /can not reach Claude/.test(await page.textContent(".note")), true);
await page.click("text=No film, we want to play games");
is("what would go", await page.$$eval("evening-plan .text.old", (list) => list.map((input) => input.value)), ["A film. Ben picks one"]);
await page.click("text=All yes");
is("all yes", await typed(), ["Pick up the cake", "Set the table for six", "Roast beef into the oven", "Mushroom risotto, without meat", "Dinner", "Charades, two teams", "Into the garden, with sparklers"]);
is("saved", (await saved())[5], "21:30 Charades, two teams");

// 2. With a pretend Claude
await page.addInitScript(() => {
  window.claude = { use: async (name) => name === "sample" && { json: (prompt) => ((window.prompt = prompt), new Promise((yes, no) => Object.assign(window, { yes, no }))) } };
});
await page.evaluate(() => (localStorage.clear(), sessionStorage.clear()));
await page.reload();
await page.waitForSelector("evening-plan ins");
is("the first example is not from Claude", /not written by Claude/.test(await page.textContent(".note")), true);
await page.click("text=All no");
await page.fill("#wish", "Dinner earlier <b>");
await page.click("ask-claude form button");
await page.waitForFunction(() => window.yes);
is("it is thinking", await page.textContent("ask-claude form button"), "Thinking …");
is("Claude gets the plan and the wish", await page.evaluate(() => /Dinner earlier <b>/.test(window.prompt) && /Pick up the cake/.test(window.prompt)), true);
// Meanwhile somebody goes on
await (await row("Dinner")).locator("input.text").fill("Dinner, with candles");
await (await row("Pick up the cake")).locator(".away").click();
await page.evaluate((list) => {
  const tasks = list.map((text, i) => ({ id: ["cake", "table", "roast", "dinner", "film", "sparks"][i], when: ["16:00", "17:00", "17:15", "19:00", "21:30", "23:50"][i], text, who: "Ann", done: false }));
  window.yes({ tasks: [...tasks, { id: "x", when: "23:59", text: "<img src=x onerror=boom()>", who: "Ben", done: false }] });
}, first);
await page.waitForFunction(() => !document.querySelector("ask-claude form button").disabled);
is("what was typed meanwhile stays", (await typed()).slice(0, 3), ["Set the table for four", "Roast beef into the oven", "Dinner, with candles"]);
is("and is no proposal", (await marks()).filter((text) => /Dinner|cake/.test(text)), []);
is("Claude's time is one", (await marks()).includes("19:00"), true);
is("text is text", [(await marks()).includes("<img src=x onerror=boom()>"), await page.$$eval("evening-plan img", (list) => list.length)], [true, 0]);
// typing where something waits
await (await row("Dinner")).locator("input.when").fill("20:15");
is("the mark stays when somebody types there", (await marks()).includes("19:00"), true);
// something goes wrong
await page.click("text=It will rain all night");
await page.waitForTimeout(50);
await page.evaluate(() => window.no({ code: "rate_limited", message: "too many questions for now" }));
await page.waitForFunction(() => /did not work/.test(document.querySelector(".note").textContent));
is("it says what went wrong", await page.textContent(".note"), "That did not work: too many questions for now");
await page.click("text=It will rain all night");
await page.waitForTimeout(50);
await page.evaluate(() => window.yes({ tasks: "none" }));
await page.waitForFunction(() => /no plan/.test(document.querySelector(".note").textContent));
await page.click("text=Start over");
await page.waitForTimeout(50);
is("start over", [await typed(), (await marks()).length], [first, 0]);
is("no errors", errors, []);
console.log(`${count - wrong} of ${count} right`);
await browser.close();
server.close();
process.exitCode = +!!wrong;
