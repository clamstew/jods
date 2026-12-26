// Is a letter saved when the page reloads in the same moment, before any timer can run? node checks/leave.mjs
import { start } from "./lab.mjs";
const lab = await start(), source = `import { bind, html, keep, show } from "plain"; const d = { items: [{ id: "a", name: "Tent" }] }; keep(d, "leave", { undo: true }); show("#app", () => html\`\${d.items.map((item) => html\`<input key=\${item.id} value=\${bind(item, "name")}>\`)}\`);`;
let lost = 0, late = 0;
for (let i = 0; i < 20; i++) {
  const page = await lab.page(source); await page.evaluate(() => localStorage.clear()); await page.waitForTimeout(i * 7);
  const gone = page.waitForEvent("framenavigated");
  await page.evaluate(() => { const el = document.querySelector("input"); el.focus(); el.value += "Z"; el.dispatchEvent(new InputEvent("input", { bubbles: true })); sessionStorage.atOnce = (localStorage.leave ?? "").includes("TentZ"); location.reload(); });
  await gone; await page.waitForLoadState(); const [atOnce, saved] = await page.evaluate(() => [sessionStorage.atOnce, (localStorage.leave ?? "").includes("TentZ")]);
  if (!saved) lost++; if (atOnce === "false") late++; await page.close();
}
console.log(`not saved yet when the event was over: ${late} of 20, lost after the reload: ${lost} of 20`); await lab.close();
