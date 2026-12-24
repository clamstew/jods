import { chmodSync, copyFileSync } from "node:fs";

const dist = new URL("../dist/", import.meta.url);

chmodSync(new URL("index.js", dist), 0o755);
// The published package has no bench/ folder.
copyFileSync(new URL("../../../bench/sizes.json", import.meta.url), new URL("sizes.json", dist));
