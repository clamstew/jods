import { expect, test, openShell } from "./helpers";

test("form fields, <details>, <dialog>, a popover, a table, slots and own form elements show what the store has, and tell it what a person does", async ({ page }) => {
  await openShell(page);
  expect(await page.evaluate(async () => (await import("/tests/browser/fixtures/form-controls.js" as string)).run())).toEqual([]);
});
