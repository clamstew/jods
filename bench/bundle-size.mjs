#!/usr/bin/env node
/**
 * The gzipped size of what you import to make a store the usual way in each
 * library. For Redux Toolkit that is configureStore + createSlice.
 * Measured by scripts/sizes/measure.mjs, like the numbers in the docs.
 *
 * Prints a Markdown table to stdout. Pass --json for machine-readable output.
 * To write the numbers into the docs, run `node scripts/sizes/write.mjs`.
 */
import { measureOthers, measureStore, readJson } from "../scripts/sizes/measure.mjs";
import { formatSize } from "../scripts/sizes/text.mjs";

const jods = { version: readJson("package.json").version, size: await measureStore() };
// The benchmark workflow does not install docs/, where Redux Toolkit is.
const libraries = { jods, ...(await measureOthers({ skipMissing: true })) };

if (process.argv.includes("--json")) {
  console.log(JSON.stringify(libraries, null, 2));
} else {
  console.log("## Bundle size (size-limit: esbuild minify + gzip)\n");
  console.log("| Library | Version | Gzipped |\n| --- | --- | ---: |");
  for (const [name, { version, size, alone }] of Object.entries(libraries)) {
    console.log(`| ${name} | ${version} | ${formatSize(size)} |`);
    if (alone) console.log(`| ${name}, only configureStore | ${version} | ${formatSize(alone)} |`);
  }
}
