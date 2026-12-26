import { defineConfig } from "vitest/config"; import { resolve } from "node:path";
const L = process.env.LIB!, D = "/tmp/claude-0/s/136392346579/scratchpad/dream";
const conf = JSON.parse((await import("node:fs")).readFileSync(`${D}/protos/${L}/yard.json`, "utf8"));
export default defineConfig({ root: D + "/small", resolve: { alias: Object.entries(conf.alias).sort((a, b) => b[0].length - a[0].length).map(([k, v]) => ({ find: new RegExp(`^${k}$`), replacement: resolve(`${D}/protos/${L}`, v as string) })) }, test: { environment: "jsdom", include: ["tests/*.test.ts"], globals: true, poolOptions: { threads: { minThreads: 1, maxThreads: 2 } }, testTimeout: 3000 } });
