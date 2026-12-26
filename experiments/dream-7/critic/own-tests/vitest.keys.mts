import { defineConfig } from "vitest/config"; import { resolve } from "node:path"; import { readFileSync } from "node:fs";
const D = "/tmp/claude-0/s/136392346579/scratchpad/dream", P = D + "/critic/full-keys-on";
const conf = JSON.parse(readFileSync(`${P}/yard.json`, "utf8"));
export default defineConfig({ root: D + "/critic/own-tests", cacheDir: D + "/critic/own-tests/.cache", resolve: { alias: Object.entries(conf.alias).sort((a, b) => b[0].length - a[0].length).map(([k, v]) => ({ find: new RegExp(`^${k}$`), replacement: resolve(P, v as string) })) }, test: { environment: "jsdom", include: ["tests/*.test.ts"], globals: true, pool: "forks", poolOptions: { forks: { minForks: 1, maxForks: 2 } }, testTimeout: 3000 } });
