#!/usr/bin/env node
/**
 * Post-build guard: the React-based ESM entries must load React with a real
 * `import`. A leftover `require("react")` passes in Vitest and Vite dev, then
 * gives a blank page in Vite 5-7 production builds and throws in Node ESM.
 *
 * 1. No published .js file may call require("react").
 * 2. `useJods` from the built package must render on the server in plain ESM.
 */
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { createElement } from "react";
import { renderToString } from "react-dom/server";

const dist = new URL("../dist/", import.meta.url);

const leaks = readdirSync(dist, { recursive: true })
  .filter((file) => file.endsWith(".js"))
  .filter((file) =>
    /require\(\s*["'`]react["'`]\s*\)/.test(
      readFileSync(new URL(file.split("\\").join("/"), dist), "utf8")
    )
  );
if (leaks.length) {
  console.error(
    `[check-react-esm] require("react") in ESM output: ${leaks.map((f) => join("dist", f)).join(", ")}`
  );
  process.exit(1);
}

const { store } = await import(new URL("index.js", dist).href);
const { useJods } = await import(new URL("react.js", dist).href);
const counter = store({ count: 7 });
const html = renderToString(
  createElement(function Counter() {
    return createElement("b", null, useJods(counter).count);
  })
);
if (html !== "<b>7</b>") {
  console.error(`[check-react-esm] unexpected useJods output: ${html}`);
  process.exit(1);
}
console.log("[check-react-esm] ok - built React entries import React");
