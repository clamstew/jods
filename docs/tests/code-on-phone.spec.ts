import { expect, test } from "@playwright/test";

for (const path of ["/intro", "/es/intro", "/fr/intro"]) {
  test(`the first example of ${path} fits on a phone`, async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(path);
    const code = page.locator("article pre").first();
    await expect(code).toBeVisible();
    expect(await code.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);
  });
}
