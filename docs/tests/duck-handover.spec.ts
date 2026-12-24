import { expect, test, type Page } from "@playwright/test";

// The header starts with pictures, and 3D takes over. Nobody should see that happen.

const stage = (page: Page) => page.locator("[data-scene]");
const objects = (page: Page) => page.getByTestId("duck-objects");

/** Opens the homepage with 3D held back. `start` lets it come, and stops it at its first frame. */
async function openHeld(page: Page, dark = false) {
  let release = () => {};
  const held = new Promise<void>((done) => (release = done));
  await page.route(/duck-scene.*\.js/, async (route) => {
    await held;
    await route.continue();
  });
  await page.addInitScript((theme) => {
    localStorage.setItem("theme", theme);
    const parameter = WebGL2RenderingContext.prototype.getParameter;
    const UNMASKED_RENDERER = 0x9246;
    WebGL2RenderingContext.prototype.getParameter = function (key) {
      return key === UNMASKED_RENDERER ? "Apple GPU" : parameter.call(this, key);
    };
    const next = window.requestAnimationFrame;
    window.requestAnimationFrame = (run) => ("stopped" in window ? 0 : next(run));
  }, dark ? "dark" : "light");
  await page.goto("/");
  await page.locator("html[data-has-hydrated=true]").waitFor();
  // Only the mascots count here, not what is said about them.
  await page.addStyleTag({ content: "[data-scene] p { display: none }" });
  return async () => {
    await page.evaluate(() => Object.assign(window, { stopped: true }));
    release();
    await expect(stage(page)).toHaveAttribute("data-scene", "3d", { timeout: 30_000 });
    // The picture behind it goes away a moment later.
    await expect(stage(page).locator("> div").first()).toHaveCSS("opacity", "0");
    await page.waitForTimeout(300);
  };
}

/** The part of all pixels that is clearly different. */
async function difference(page: Page, one: Buffer, other: Buffer): Promise<number> {
  return page.evaluate(
    async (files) => {
      const [a, b] = await Promise.all(
        files.map(async (file) => {
          const image = new Image();
          image.src = `data:image/png;base64,${file}`;
          await image.decode();
          const canvas = document.createElement("canvas");
          canvas.width = image.width;
          canvas.height = image.height;
          const pen = canvas.getContext("2d")!;
          pen.drawImage(image, 0, 0);
          return pen.getImageData(0, 0, image.width, image.height).data;
        })
      );
      let count = 0;
      for (let i = 0; i < a.length; i += 4) {
        const most = Math.max(...[0, 1, 2].map((channel) => Math.abs(a[i + channel] - b[i + channel])));
        if (most > 60) count++;
      }
      return count / (a.length / 4);
    },
    [one.toString("base64"), other.toString("base64")]
  );
}

/** Edges fall on slightly other pixels. A scene that is 3 pixels off gives far more than this. */
const EDGES = 0.01;

const SIZES = [[402, 874, 3], [393, 852, 3], [390, 844, 3], [768, 1024, 2], [1440, 900, 1]];
for (const [width, height, deviceScaleFactor] of SIZES) {
  test.describe(`${width}x${height}`, () => {
    test.use({ viewport: { width, height }, deviceScaleFactor });
    for (const theme of ["light", "dark"]) {
      test(`the first 3D frame is the picture, ${theme}`, async ({ page }) => {
        test.slow();
        const start = await openHeld(page, theme === "dark");
        // The duck's own first line comes in between. Let it pass.
        await objects(page).scrollIntoViewIfNeeded();
        await expect(objects(page)).toContainText("acorns: 3");
        await page.waitForTimeout(500);
        const picture = await stage(page).screenshot();
        await start();
        expect(await difference(page, picture, await stage(page).screenshot())).toBeLessThan(EDGES);
      });
    }
  });
}

test("3D starts where the visitor already is, without acting it again", async ({ page }) => {
  test.slow();
  await page.setViewportSize({ width: 1440, height: 900 });
  const start = await openHeld(page);
  for (const name of ["Nap time", "New hoodie", "Hood off"]) await page.getByRole("button", { name, exact: true }).click();
  await expect(objects(page)).toContainText('mood: "sleepy"');
  await expect(objects(page)).toContainText('hood: false, hoodie: "teal"');
  await expect(stage(page).locator('image[href$="duck-teal-bare.webp"]')).toHaveCount(1);
  await page.waitForTimeout(500);
  const picture = await stage(page).screenshot();
  await start();
  expect(await difference(page, picture, await stage(page).screenshot())).toBeLessThan(EDGES);
});

test("never two ducks: 3D stands still until the picture is gone", async ({ page }) => {
  test.slow();
  await page.addInitScript(() => {
    const parameter = WebGL2RenderingContext.prototype.getParameter;
    WebGL2RenderingContext.prototype.getParameter = function (key) {
      return key === 0x9246 ? "Apple GPU" : parameter.call(this, key);
    };
    const context = HTMLCanvasElement.prototype.getContext as (type: string, options?: object) => unknown;
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, type: string, options?: object) {
      return context.call(this, type, type === "webgl2" ? { ...options, preserveDrawingBuffer: true } : options);
    } as typeof HTMLCanvasElement.prototype.getContext;
    const seen = { together: 0, moved: 0, gone: false };
    Object.assign(window, { seen });
    const small = Object.assign(document.createElement("canvas"), { width: 148, height: 84 });
    const pen = small.getContext("2d", { willReadFrequently: true })!;
    let first: Uint8ClampedArray | undefined;
    const look = () => {
      const scene = document.querySelector("[data-scene='3d']");
      if (scene) {
        if (getComputedStyle(scene.firstElementChild!).opacity === "0") seen.gone = true;
        else {
          pen.clearRect(0, 0, 148, 84);
          pen.drawImage(scene.querySelector("canvas")!, 0, 0, 148, 84);
          const now = pen.getImageData(0, 0, 148, 84).data;
          first ??= now;
          seen.together++;
          seen.moved = Math.max(seen.moved, now.filter((value, i) => Math.abs(value - first![i]) > 60).length);
        }
      }
      if (!seen.gone) requestAnimationFrame(look);
    };
    look();
  });
  await page.goto("/");
  await expect.poll(() => page.evaluate(() => (window as unknown as { seen: { gone: boolean } }).seen.gone), { timeout: 60_000 }).toBe(true);
  const seen = await page.evaluate(() => (window as unknown as { seen: { together: number; moved: number } }).seen);
  expect(seen.together).toBeGreaterThan(0);
  expect(seen.moved).toBe(0);
});
