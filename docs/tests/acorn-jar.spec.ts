import { expect, test } from "@playwright/test";

for (const path of ["", "/es", "/fr"]) {
  test(`the acorn counter runs in the quickstart ${path}`, async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(`${path}/tutorials/quickstart`);
    const jar = page.getByTestId("acorn-jar");
    const add = jar.getByRole("button", { name: "Add" });
    await expect(add).toBeVisible();
    expect((await jar.boundingBox())!.width).toBeLessThanOrEqual(390);

    for (let i = 0; i < 10; i++) await add.click();
    await expect(add).toBeDisabled();
    await expect(jar.locator(".count")).toHaveText("10 / 10");
    await expect(jar.locator(".status")).toHaveText("Full jar!");
    await expect(jar.locator(".jar")).toHaveText("🌰".repeat(10));

    await jar.getByRole("button", { name: "Remove" }).click();
    await expect(jar.locator(".status")).toHaveText("Keep going");
    await jar.getByRole("button", { name: "Reset" }).click();
    await expect(jar.locator(".count")).toHaveText("0 / 10");
  });
}

test("a link takes its place when the counter cannot load", async ({ page }) => {
  await page.route(/running.*\.js/, (route) => route.abort());
  await page.goto("/tutorials/quickstart");
  await expect(page.getByRole("group", { name: "Acorn counter" }).getByRole("link")).toBeVisible();
});
