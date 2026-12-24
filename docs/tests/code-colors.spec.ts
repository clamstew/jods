import { expect, test } from "@playwright/test";

const PAGES = ["/", "/tutorials/quickstart", "/guides/web-components", "/benchmarks", "/api-reference"];

for (const theme of ["light", "dark"]) {
  test(`all code has a contrast of at least 4.5, ${theme}`, async ({ page }) => {
    await page.addInitScript((value) => localStorage.setItem("theme", value), theme);
    for (const path of PAGES) {
      await page.goto(path);
      const pale = await page.evaluate(() => {
        const pen = Object.assign(document.createElement("canvas"), { width: 1, height: 1 }).getContext("2d", { willReadFrequently: true })!;
        /** How bright the colors are on top of each other. */
        const brightness = (colors: string[]) => {
          for (const color of ["#fff", ...colors]) {
            pen.fillStyle = color;
            pen.fillRect(0, 0, 1, 1);
          }
          const [r, g, b] = [...pen.getImageData(0, 0, 1, 1).data].map((value) => {
            const part = value / 255;
            return part <= 0.04045 ? part / 12.92 : ((part + 0.055) / 1.055) ** 2.4;
          });
          return 0.2126 * r + 0.7152 * g + 0.0722 * b;
        };
        const found = new Set<string>();
        for (const element of Array.from(document.querySelectorAll("pre, pre span, code"))) {
          if (!Array.from(element.childNodes).some((node) => node.nodeType === Node.TEXT_NODE && node.textContent!.trim())) continue;
          const behind: string[] = [];
          for (let box: Element | null = element; box; box = box.parentElement) behind.unshift(getComputedStyle(box).backgroundColor);
          const [low, high] = [brightness(behind), brightness([...behind, getComputedStyle(element).color])].sort((a, b) => a - b);
          const contrast = (high + 0.05) / (low + 0.05);
          if (contrast < 4.5) found.add(`${element.className || element.tagName} "${element.textContent!.slice(0, 20)}" ${contrast.toFixed(2)}`);
        }
        return [...found];
      });
      expect(pale, path).toEqual([]);
    }
  });
}
