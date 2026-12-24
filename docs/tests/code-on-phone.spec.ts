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

for (const path of ["/", "/tutorials/quickstart", "/guides/web-components", "/benchmarks"]) {
  test(`${path} on a phone: nothing sticks out, and long code can be moved`, async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(path);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
    const problems = await page.locator("#__docusaurus").evaluate((site) => {
      const found: string[] = [];
      for (const pre of Array.from(site.querySelectorAll("pre"))) {
        if (pre.getBoundingClientRect().right > 390) found.push(`too wide: ${pre.innerText.slice(0, 30)}`);
        if (pre.scrollWidth <= pre.clientWidth + 1) continue;
        pre.scrollLeft = 1e6;
        if (pre.scrollLeft + pre.clientWidth < pre.scrollWidth - 1) found.push(`does not move: ${pre.innerText.slice(0, 30)}`);
      }
      for (const block of Array.from(site.querySelectorAll(".markdown > .theme-code-block"))) {
        const next = block.nextElementSibling;
        if (next && next.getBoundingClientRect().top - block.getBoundingClientRect().bottom < 16) found.push(`text sticks to: ${(block as HTMLElement).innerText.slice(0, 30)}`);
      }
      return found;
    });
    expect(problems).toEqual([]);
  });
}
