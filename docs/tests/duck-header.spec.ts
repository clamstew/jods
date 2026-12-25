import { expect, test, type Page } from "@playwright/test";

const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });
const line = (page: Page) => page.getByTestId("duck-line");
const objects = (page: Page) => page.getByTestId("duck-objects");
const pause = (page: Page) => page.getByRole("button", { name: /^(Pause|Play) animations$/ });
const status = (page: Page) => page.getByTestId("jods-hero-section").getByRole("status");
const stage = (page: Page) => page.locator("[data-scene]");

/** `webgl` false: no 3D at all. True: 3D, also on a machine without a graphics card. */
async function openHome(page: Page, webgl = false, card = "Apple GPU") {
  await page.addInitScript(([on, card]) => {
    const original = HTMLCanvasElement.prototype.getContext as (type: string, options?: object) => unknown;
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, type: string, options?: object) {
      if (!on && type.startsWith("webgl")) return null;
      return original.call(this, type, options);
    } as typeof HTMLCanvasElement.prototype.getContext;
    // The machine that runs the tests draws in software, which the page refuses by name.
    const parameter = WebGL2RenderingContext.prototype.getParameter;
    const UNMASKED_RENDERER = 0x9246;
    WebGL2RenderingContext.prototype.getParameter = function (key) {
      return on && key === UNMASKED_RENDERER ? card : parameter.call(this, key);
    };
  }, [webgl, card] as const);
  await page.goto("/");
  // The buttons are in the HTML, but a click counts only from here on.
  await page.locator("html[data-has-hydrated=true]").waitFor();
}

test("every quick click runs, in order", async ({ page }) => {
  await openHome(page);
  await expect(objects(page)).toContainText("acorns: 3"); // the duck's own first line
  await button(page, "New hoodie").click();
  await button(page, "New hoodie").click();
  await button(page, "Hood off").click();
  await button(page, "Feed Pip").click();
  await expect(objects(page)).toContainText('mood: "happy", acorns: 4');
  await expect(objects(page)).toContainText('hood: false, hoodie: "violet"');
});

test("too many acorns: the line that empties the cheeks is on screen too", async ({ page }) => {
  await openHome(page);
  await expect(objects(page)).toContainText("acorns: 3");
  for (let i = 0; i < 3; i++) await button(page, "Feed Pip").click();
  await expect(objects(page)).toContainText("acorns: 6");
  await expect(line(page)).toContainText("pip.acorns = 0;");
  await expect(objects(page)).toContainText("acorns: 0");
  await expect(page.getByText('const pip = store({ mood: "happy", acorns: 2 });')).toBeVisible();
});

test("without WebGL the picture follows, and no 3D code loads", async ({ page }) => {
  const scripts: string[] = [];
  page.on("request", (request) => scripts.push(request.url()));
  await openHome(page);
  const picture = stage(page).getByRole("img");
  await expect(objects(page)).toContainText("acorns: 3");
  const before = await picture.innerHTML();
  await button(page, "Nap time").click();
  await expect(button(page, "Wake up")).toBeVisible();
  await expect.poll(() => picture.innerHTML()).not.toBe(before);
  await expect(stage(page)).toHaveAttribute("data-scene", "flat");
  expect(scripts.filter((url) => url.includes("duck-scene"))).toEqual([]);
});

test("the 3D scene takes the place of the picture, and goes away with the page", async ({ page }) => {
  await openHome(page, true);
  const box = await stage(page).boundingBox();
  await expect(stage(page)).toHaveAttribute("data-scene", "3d", { timeout: 20000 });
  expect(await stage(page).boundingBox()).toEqual(box);
  await page.getByRole("link", { name: "Blog", exact: true }).first().click();
  await expect(page).toHaveURL(/\/blog$/);
  await expect(page.locator("canvas")).toHaveCount(0);
  await page.goBack();
  await expect(stage(page)).toHaveAttribute("data-scene", "3d", { timeout: 20000 });
  await expect(page.locator("canvas")).toHaveCount(1);
});

test("reduced motion keeps the picture and runs a line at once", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await openHome(page, true);
  await button(page, "Hood off").click();
  await expect(line(page)).toContainText("duck.hood = false;", { timeout: 300 });
  await expect(stage(page)).toHaveAttribute("data-scene", "flat");
});

for (const setting of ["reduced motion", "a saved pause"]) {
  test(`${setting}: no 3D is loaded, also after navigation in the site`, async ({ page }) => {
    const scripts: string[] = [];
    page.on("request", (request) => scripts.push(request.url()));
    if (setting === "reduced motion") await page.emulateMedia({ reducedMotion: "reduce" });
    else await page.addInitScript(() => localStorage.setItem("jods-animations-paused", "true"));
    await openHome(page, true);
    await page.getByRole("link", { name: "Blog", exact: true }).first().click();
    await expect(page).toHaveURL(/\/blog$/);
    await page.goBack();
    await expect(stage(page)).toBeVisible();
    await page.waitForTimeout(1000);
    await expect(stage(page)).toHaveAttribute("data-scene", "flat");
    expect(scripts.filter((url) => url.includes("duck-scene"))).toEqual([]);
  });
}

test("a browser that draws in software keeps the picture", async ({ page }) => {
  await openHome(page, true, "ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (LLVM 10.0.0)), SwiftShader driver)");
  await page.waitForTimeout(1500);
  await expect(stage(page)).toHaveAttribute("data-scene", "flat");
});

test("a screen reader hears only the lines the visitor asked for", async ({ page }) => {
  await openHome(page);
  await expect(objects(page)).toContainText("acorns: 3");
  await expect(status(page)).toHaveText("");
  await button(page, "Hood off").click();
  await expect(status(page)).toContainText("duck.hood = false;");
});

test("pausing halfway loses no request and leaves no bubble", async ({ page }) => {
  await openHome(page);
  await expect(objects(page)).toContainText("acorns: 3");
  for (let i = 0; i < 3; i++) await button(page, "Feed Pip").click();
  await button(page, "Hood off").click();
  await pause(page).evaluate((element: HTMLElement) => element.click());
  await expect(objects(page)).toContainText("acorns: 0");
  await expect(objects(page)).toContainText("hood: false");
  await expect(stage(page).locator("p")).toHaveCount(0, { timeout: 6000 });
});

test("the pause choice survives a reload, and the button says what it does", async ({ page }) => {
  await openHome(page);
  await expect(pause(page)).toHaveAccessibleName("Pause animations");
  await pause(page).click();
  await expect(pause(page)).toHaveAccessibleName("Play animations");
  await page.reload();
  await expect(pause(page)).toHaveAccessibleName("Play animations");
  await pause(page).click();
  await page.reload();
  await page.locator("html[data-has-hydrated=true]").waitFor();
  await expect(pause(page)).toHaveAccessibleName("Pause animations");
});

test("on a phone the duck waits until its line can be seen", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 664 });
  await openHome(page);
  await page.waitForTimeout(3500);
  await expect(objects(page)).toContainText("acorns: 2");
  await line(page).scrollIntoViewIfNeeded();
  await expect(objects(page)).toContainText("acorns: 3");
});

test("3D: a tap feeds Pip, a drag does not, and a lost graphics card brings the picture back", async ({ page }) => {
  test.slow();
  await openHome(page, true);
  await expect(stage(page)).toHaveAttribute("data-scene", "3d", { timeout: 20000 });
  await expect(objects(page)).toContainText("acorns: 3", { timeout: 20000 });
  const canvas = page.locator("[data-scene] canvas");
  const box = (await canvas.boundingBox())!;
  const pip = { x: box.x + box.width * 0.3, y: box.y + box.height * 0.6 };
  await page.mouse.move(pip.x, box.y + 10);
  await page.mouse.down();
  await page.mouse.move(pip.x, pip.y, { steps: 3 });
  await page.mouse.up();
  await page.waitForTimeout(3000);
  await expect(objects(page)).toContainText("acorns: 3");
  // The hint stays until somebody turns them.
  const hint = page.getByText("Give us a spin");
  await expect(hint).toBeVisible();
  await page.mouse.move(pip.x, pip.y);
  await page.mouse.down();
  await page.mouse.move(pip.x + 90, pip.y);
  await page.mouse.up();
  await expect(hint).toHaveCount(0);
  // He may still be turning. Tap until he is there.
  await expect(async () => {
    await page.mouse.click(pip.x, pip.y);
    await expect(objects(page)).toContainText("acorns: 4", { timeout: 2500 });
  }).toPass({ timeout: 60_000 });
  await canvas.evaluate((element: HTMLCanvasElement) =>
    element.getContext("webgl2")!.getExtension("WEBGL_lose_context")!.loseContext()
  );
  await expect(stage(page)).toHaveAttribute("data-scene", "flat");
  await expect(canvas).toHaveCount(0);
});

test("Play wins over reduced motion: the 3D comes", async ({ page }) => {
  test.slow();
  await page.emulateMedia({ reducedMotion: "reduce" });
  await openHome(page, true);
  await expect(pause(page)).toHaveAccessibleName("Play animations");
  await pause(page).evaluate((element: HTMLElement) => element.click());
  await expect(stage(page)).toHaveAttribute("data-scene", "3d", { timeout: 20000 });
});

test("the page works when the browser refuses to save anything", async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, "localStorage", {
      get() {
        throw new DOMException("refused", "SecurityError");
      },
    });
  });
  await openHome(page);
  await expect(page.getByText("This page crashed")).toHaveCount(0);
  await pause(page).evaluate((element: HTMLElement) => element.click());
  await expect(pause(page)).toHaveAccessibleName("Play animations");
  await button(page, "Hood off").click();
  await expect(line(page)).toContainText("duck.hood = false;");
});

test("the duck of the picture never leaves its place, also not on arrival", async ({ page }) => {
  await page.setViewportSize({ width: 393, height: 852 });
  await page.addInitScript(() => {
    const places = ((window as unknown as { places: number[] }).places = []) as number[];
    const look = () => {
      const duck = Array.from(document.querySelectorAll("[data-scene] svg image")).at(-1);
      if (duck) places.push(Math.round(duck.getBoundingClientRect().left));
      requestAnimationFrame(look);
    };
    look();
  });
  await openHome(page);
  await page.waitForTimeout(500);
  await button(page, "New hoodie").click();
  await expect(objects(page)).toContainText("teal");
  await page.waitForTimeout(600);
  const places = await page.evaluate(() => (window as unknown as { places: number[] }).places);
  expect(places.length).toBeGreaterThan(20);
  // The hop makes it a little wider, but does not move it.
  expect(Math.max(...places) - Math.min(...places)).toBeLessThan(6);
});

test("no line of the hills runs through the text", async ({ page }) => {
  await openHome(page);
  for (const [width, height, path] of [
    [1024, 700],
    [1280, 600],
    [1440, 900],
    [2560, 1440],
    [390, 844],
    // The Spanish text has one more line here.
    [1366, 768, "/es"],
    [1410, 650],
  ] as [number, number, string?][]) {
    await page.setViewportSize({ width, height });
    if (path) await page.goto(path);
    const room = await page
      .getByTestId("jods-hero-section")
      .evaluate((hero) => {
        const [far] =
          hero.querySelectorAll<SVGPathElement>("[data-hills] path");
        const toPage = far.getScreenCTM()!;
        const walk = document.createTreeWalker(
          hero.querySelector(".container")!.firstElementChild!,
          NodeFilter.SHOW_TEXT,
        );
        const lines: DOMRect[] = [];
        while (walk.nextNode()) {
          const range = document.createRange();
          range.selectNodeContents(walk.currentNode);
          lines.push(...range.getClientRects());
        }
        let least = Infinity;
        for (let at = 0; at < far.getTotalLength() / 2; at += 10) {
          const { x, y } = far.getPointAtLength(at).matrixTransform(toPage);
          for (const line of lines)
            if (x >= line.left && x <= line.right)
              least = Math.min(least, y - line.bottom);
        }
        return least;
      });
    expect(room, `${width} x ${height}`).toBeGreaterThan(8);
  }
});
