const { test: base, expect, button, choice, choose, settle } = require("./person.js");
const { readFileSync } = require("node:fs");

const test = base.extend({
  // Turns a picture into pixels, in an empty page of its own.
  colors: async ({ context }, use) => {
    let reader;
    await use(async (png, points) => {
      reader ??= await context.newPage();
      return reader.evaluate(
        async ([data, points]) => {
          const image = new Image();
          image.src = `data:image/png;base64,${data}`;
          await image.decode();
          const canvas = new OffscreenCanvas(image.width, image.height);
          const context = canvas.getContext("2d");
          context.drawImage(image, 0, 0);
          // Each point is a square around it, or only the point itself.
          const colors = points.map(([x, y, around = 2]) => {
            const size = 2 * around + 1;
            const { data } = context.getImageData(x - around, y - around, size, size);
            const found = new Set();
            for (let i = 0; i < data.length; i += 4) {
              const [r, g, b] = data.subarray(i, i + 3);
              if (r > 200 && g > 200 && b > 200) found.add("white");
              else if (r < 100 && g < 100 && b < 100) found.add("black");
              else if (r > 200 && g < 100 && b < 100) found.add("red");
              else if (r < 100 && g < 100 && b > 200) found.add("blue");
            }
            // A line that is thinner than the square also shows the white next to it.
            return ["red", "blue", "black"].filter((name) => found.has(name)).join() || "white";
          });
          return { size: [image.width, image.height], colors };
        },
        [png.toString("base64"), points]
      );
    });
    await reader?.close();
  },
});

const paper = (page) => page.getByRole("img", { name: "Sketch", exact: true });
/** On the paper, these points have these colors: [x, y, color], and around them, see above. */
const expectPaper = (page, colors, ...points) =>
  expect
    .poll(async () => {
      const got = await colors(await paper(page).screenshot(), points.map(([x, y, , around]) => [x, y, around]));
      return got.colors.map((color, i) => `${points[i][0]}, ${points[i][1]}: ${color}`);
    })
    .toEqual(points.map(([x, y, color]) => `${x}, ${y}: ${color}`));

const mouseAt = new WeakMap();
/** Moves the mouse to a place on the paper, by not more than 40 pixels at once. */
async function moveTo(page, [x, y]) {
  const box = await paper(page).boundingBox();
  const [fromX, fromY] = mouseAt.get(page) ?? [0, 0];
  const to = [box.x + x, box.y + y];
  mouseAt.set(page, to);
  const steps = Math.ceil(Math.hypot(to[0] - fromX, to[1] - fromY) / 40);
  await page.mouse.move(...to, { steps: Math.max(1, steps) });
}
/** Presses the button at the first point, and goes through the others. */
async function draw(page, points, { release = true } = {}) {
  await moveTo(page, points[0]);
  await page.mouse.down();
  for (const point of points.slice(1)) await moveTo(page, point);
  if (release) await page.mouse.up();
}
async function pick(page, ...names) {
  for (const name of names) await choose(choice(page, "radio", name));
}

test.use({ viewport: { width: 1000, height: 900 } });
test.describe.configure({ timeout: 45_000 }); // a person needs longer than a script

test.beforeEach(({ page, site }) => page.goto(site));

test("the pen follows the mouse, while it moves [repaint]", async ({ page, colors }) => {
  await expectPaper(page, colors, [100, 100, "white"], [300, 200, "white"]);
  await draw(page, [[100, 100], [300, 100], [300, 250]], { release: false });
  await expectPaper(page, colors, [110, 100, "black"], [215, 100, "black"], [300, 180, "black"], [200, 175, "white"]);
  await page.mouse.up();
  await moveTo(page, [100, 250]);
  await expectPaper(page, colors, [215, 100, "black"], [300, 180, "black"], [200, 250, "white"]);
});

test("the pen leaves a dot", async ({ page, colors }) => {
  await pick(page, "Thick");
  await draw(page, [[150, 120]]);
  await expectPaper(page, colors, [150, 120, "black"], [180, 120, "white"]);
  await expect(button(page, "Undo")).toBeEnabled();
});

test("a line is straight, and changes with the mouse [repaint]", async ({ page, colors }) => {
  await pick(page, "Line");
  await draw(page, [[100, 100], [300, 100]], { release: false });
  await expectPaper(page, colors, [200, 100, "black"]);
  await moveTo(page, [300, 300]);
  await expectPaper(page, colors, [200, 200, "black"], [200, 100, "white"], [300, 200, "white"]);
  await page.mouse.up();
  await expectPaper(page, colors, [150, 150, "black"], [250, 250, "black"], [200, 100, "white"]);
});

test("a rectangle has four sides, in every direction [repaint]", async ({ page, colors }) => {
  await pick(page, "Rectangle");
  await draw(page, [[100, 100], [350, 300], [300, 200]], { release: false });
  const first = [[200, 100, "black"], [200, 200, "black"], [100, 150, "black"], [300, 150, "black"]];
  await expectPaper(page, colors, ...first, [200, 150, "white"], [350, 200, "white"]);
  await page.mouse.up();
  await draw(page, [[500, 350], [400, 250]]);
  await expectPaper(
    page, colors, ...first, [200, 150, "white"],
    [450, 250, "black"], [450, 350, "black"], [400, 300, "black"], [500, 300, "black"], [450, 300, "white"]
  );
});

test("a color is for what is drawn next [repaint]", async ({ page, colors }) => {
  await expect(choice(page, "radio", "Black")).toBeChecked();
  await draw(page, [[50, 50], [250, 50]]);
  await pick(page, "Red");
  await draw(page, [[50, 100], [250, 100]]);
  await pick(page, "Blue", "Line");
  await draw(page, [[50, 150], [250, 150]]);
  await expectPaper(page, colors, [150, 50, "black"], [150, 100, "red"], [150, 150, "blue"]);
});

test("a width is for what is drawn next [repaint]", async ({ page, colors }) => {
  await expect(choice(page, "radio", "Thin")).toBeChecked();
  await draw(page, [[50, 100], [250, 100]]);
  await pick(page, "Thick");
  await draw(page, [[50, 200], [250, 200]]);
  await expectPaper(
    page, colors, [150, 100, "black"], [150, 104, "white", 0], [150, 96, "white", 0],
    [150, 204, "black", 0], [150, 196, "black", 0], [150, 210, "white", 0]
  );
});

test("drawing goes on after the mouse was outside", async ({ page, colors }) => {
  await draw(page, [[550, 100], [650, 100], [650, 200], [500, 200]], { release: false });
  await page.mouse.up();
  await expectPaper(page, colors, [570, 100, "black"], [520, 200, "black"], [550, 150, "white"]);
  await button(page, "Undo").click();
  await expectPaper(page, colors, [570, 100, "white"], [520, 200, "white"]);
});

test("releasing the button outside ends the drawing", async ({ page, colors }) => {
  await draw(page, [[550, 100], [650, 100]]);
  await moveTo(page, [550, 200]);
  await moveTo(page, [350, 200]);
  await expectPaper(page, colors, [570, 100, "black"], [450, 200, "white"]);
  await draw(page, [[100, 300], [200, 300]]);
  await expectPaper(page, colors, [150, 300, "black"], [225, 250, "white"]);
});

test("Escape gives up what is being drawn", async ({ page, colors }) => {
  await draw(page, [[50, 50], [250, 50]]);
  await pick(page, "Rectangle");
  await draw(page, [[100, 100], [300, 200]], { release: false });
  await expectPaper(page, colors, [200, 100, "black"]);
  await page.keyboard.press("Escape");
  await expectPaper(page, colors, [200, 100, "white"], [150, 50, "black"]);
  await moveTo(page, [350, 250]);
  await page.mouse.up();
  await expectPaper(page, colors, [200, 100, "white"], [200, 250, "white"], [150, 50, "black"]);
});

test("undoes and redoes one thing at a time [repaint]", async ({ page, colors }) => {
  const [undo, redo] = [button(page, "Undo"), button(page, "Redo")];
  await expect(undo).toBeDisabled();
  await expect(redo).toBeDisabled();
  await draw(page, [[50, 50], [150, 60], [250, 50]]);
  await pick(page, "Line");
  await draw(page, [[50, 100], [250, 100]]);
  await undo.click();
  await expectPaper(page, colors, [200, 100, "white"], [100, 55, "black", 4]);
  await expect(redo).toBeEnabled();
  await undo.click();
  await expectPaper(page, colors, [200, 100, "white"], [100, 55, "white", 4]);
  await expect(undo).toBeDisabled();
  await redo.click();
  await redo.click();
  await expectPaper(page, colors, [200, 100, "black"], [100, 55, "black", 4]);
  await expect(redo).toBeDisabled();
});

test("something new ends what could be redone", async ({ page, colors }) => {
  await draw(page, [[50, 50], [250, 50]]);
  await button(page, "Undo").click();
  await expect(button(page, "Redo")).toBeEnabled();
  await draw(page, [[50, 100], [250, 100]]);
  await expect(button(page, "Redo")).toBeDisabled();
  await expectPaper(page, colors, [150, 50, "white"], [150, 100, "black"]);
});

test("Clear empties the paper, and is one step [repaint]", async ({ page, colors }) => {
  await draw(page, [[50, 50], [250, 50]]);
  await draw(page, [[50, 100], [250, 100]]);
  await button(page, "Clear").click();
  await expectPaper(page, colors, [150, 50, "white"], [150, 100, "white"]);
  await button(page, "Undo").click();
  await expectPaper(page, colors, [150, 50, "black"], [150, 100, "black"]);
  await button(page, "Undo").click();
  await expectPaper(page, colors, [150, 50, "black"], [150, 100, "white"]);
});

test("Ctrl+Z and Ctrl+Y do the same as the buttons", async ({ page, colors }) => {
  await draw(page, [[50, 50], [250, 50]]);
  await draw(page, [[50, 100], [250, 100]]);
  await page.keyboard.press("Control+z");
  await expectPaper(page, colors, [150, 50, "black"], [150, 100, "white"]);
  await page.keyboard.press("Control+y");
  await expectPaper(page, colors, [150, 50, "black"], [150, 100, "black"]);
  await expect(button(page, "Redo")).toBeDisabled();
});

test("draws at the right place when the page is scrolled", async ({ page, colors }) => {
  await page.setViewportSize({ width: 1000, height: 320 });
  await paper(page).evaluate((el) => el.scrollIntoView({ block: "end" }));
  await settle(page);
  await draw(page, [[400, 250], [550, 250], [550, 350]]);
  await page.setViewportSize({ width: 1000, height: 900 });
  await expectPaper(page, colors, [480, 250, "black"], [550, 300, "black"], [480, 300, "white"]);
});

test("downloads what is on the paper", async ({ page, colors }) => {
  await draw(page, [[50, 50], [250, 50]]);
  await pick(page, "Red", "Rectangle", "Thick");
  await draw(page, [[300, 100], [500, 300]]);
  const [download] = await Promise.all([page.waitForEvent("download"), button(page, "Download").click()]);
  expect(download.suggestedFilename()).toBe("sketch.png");
  const file = readFileSync(await download.path());
  const got = await colors(file, [[150, 50], [400, 100], [500, 200], [400, 200], [5, 5]]);
  expect(got).toEqual({ size: [600, 400], colors: ["black", "red", "red", "white", "white"] });
});

test("plays how the sketch was made [repaint]", async ({ page, colors }) => {
  await pick(page, "Line");
  for (const y of [50, 100, 150]) await draw(page, [[50, y], [250, y]]);
  await button(page, "Undo").click();
  await draw(page, [[50, 200], [250, 200]]);
  await button(page, "Play").click();
  await expectPaper(page, colors, [150, 200, "white"]);
  await expect(button(page, "Undo")).toBeDisabled();
  await expect(button(page, "Clear")).toBeDisabled();
  await expectPaper(page, colors, [150, 50, "black"], [150, 200, "white"]);
  await expectPaper(page, colors, [150, 50, "black"], [150, 100, "black"], [150, 150, "white"], [150, 200, "black"]);
  await expect(button(page, "Undo")).toBeEnabled();
  await button(page, "Undo").click();
  await expectPaper(page, colors, [150, 50, "black"], [150, 100, "black"], [150, 200, "white"]);
});
