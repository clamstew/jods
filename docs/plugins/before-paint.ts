import type { Plugin } from "@docusaurus/types";

/**
 * Runs in the <head>, before the first paint and long before React. It goes into the page as text,
 * so it can use nothing from outside.
 */
function beforePaint() {
  // Docusaurus does this in the <body>. A slow phone can paint the light page before that.
  try {
    if (localStorage.getItem("theme") === "dark") document.documentElement.setAttribute("data-theme", "dark");
  } catch {
    // This browser saves nothing.
  }

  // A picture that did not load leaves an empty place, not a broken-image icon.
  const show = (visibility: string) => (event: Event) => {
    const picture = event.target as HTMLElement;
    if (picture.matches?.("[data-scene] image, .navbar__logo img")) picture.style.visibility = visibility;
  };
  document.addEventListener("error", show("hidden"), true);
  document.addEventListener("load", show(""), true);

  // Taps on the header before React is there. DuckDemo.tsx takes them over, and removes the list.
  const taps: Element[] = [];
  const page = window as { earlyTaps?: Element[] };
  page.earlyTaps = taps;
  document.addEventListener("click", ({ target }) => {
    const tapped = page.earlyTaps && (target as Element).closest?.("[data-early]");
    if (tapped) taps.push(tapped);
  }, true);
}

export default function beforePaintPlugin(): Plugin {
  return {
    name: "before-paint",
    injectHtmlTags: () => ({ headTags: [{ tagName: "script", innerHTML: `(${beforePaint})()` }] }),
  };
}
